import {
  applyAction,
  getLegalActions,
  nextInt,
  nextUint32,
  seedRng,
  type Action,
  type CardDb,
  type CardDefinition,
  type Entity,
  type GameState,
  type HeroPowerDefinition,
  type PlayerId,
  type PlayerView,
} from '@card-game/engine';
import { buildBotCardDb, buildHeroPowerDb, determinize } from './determinize.ts';
import { scoreState } from './score.ts';
import type { Bot } from './types.ts';
import { WEIGHTS, type Weights } from './weights.ts';

/** Safety net: never take more than this many actions in one turn. */
export const GREEDY_ACTION_CAP = 30;

export interface GreedyOptions {
  weights?: Weights;
  /** Highest cost kept in the opening hand (06-ai-opponent.md §2). */
  mulliganKeepMaxCost: number;
  /** Search for a lethal sequence before scoring single actions. */
  lethalSearch: boolean;
  /** Pick randomly among this many best improving actions (1 = always the best). */
  topK: number;
  /** Chance per decision to end the turn even though an improving action exists. */
  endTurnEarlyChance: number;
  /** Second-ply lookahead: value an action by the best follow-up it enables. */
  lookahead: boolean;
  /** Node budget for the lethal search, in applied actions. */
  lethalBudget: number;
  /** Uses the hero power before anything but a lethal sequence. */
  heroPowerFirst?: boolean;
  /** Cards kept until they kill this many enemy minions (a lethal sequence may use them). */
  hold?: Readonly<Record<string, number>>;
}

export const NORMAL: GreedyOptions = {
  mulliganKeepMaxCost: 3,
  lethalSearch: true,
  topK: 1,
  endTurnEarlyChance: 0,
  lookahead: true,
  lethalBudget: 1500,
};

export const EASY: GreedyOptions = {
  mulliganKeepMaxCost: 4,
  lethalSearch: false,
  topK: 3,
  endTurnEarlyChance: 0.15,
  lookahead: false,
  lethalBudget: 0,
};

const ent = (s: GameState, uid: number) => s.entities[uid] as Entity;

/**
 * Minion position only matters for enemy adjacency effects (Volley, Slash); evaluate only the
 * rightmost slot to keep the branching factor small.
 */
function candidates(s: GameState, legal: readonly Action[]): Action[] {
  return legal.filter((a) => {
    if (a.type === 'EndTurn' || a.type === 'Concede' || a.type === 'Mulligan') return false;
    if (a.type === 'PlayCard' && a.position !== undefined) {
      return a.position === s.players[a.player].board.length;
    }
    return true;
  });
}

function apply(s: GameState, a: Action): GameState | null {
  const r = applyAction(s, a);
  return r.ok ? r.state : null;
}

/** True when the action attacks a character that carries a hidden enemy Trap. */
function attacksTrap(s: GameState, a: Action): boolean {
  if (a.type === 'Attack') return ent(s, a.defender).trapUid !== null;
  if (a.type !== 'HeroPower' || a.target === undefined) return false;
  const power = s.heroPowers[s.players[a.player].heroPowerId];
  return !!power?.strike && ent(s, a.target).trapUid !== null;
}

/** Actions that can bring the enemy hero closer to 0 this turn (for the lethal search). */
function aggressive(s: GameState, me: PlayerId, a: Action): boolean {
  const foe = s.players[1 - me];
  if (!foe) return false;
  const target =
    a.type === 'Attack'
      ? a.defender
      : a.type === 'PlayCard' || a.type === 'HeroPower'
        ? a.target
        : undefined;
  if (a.type === 'PlayCard') {
    const card = s.cards[ent(s, a.uid).cardId ?? ''];
    if (card?.type === 'trap') return false;
  }
  if (target === undefined) return true;
  if (target === foe.heroUid) return true;
  const t = ent(s, target);
  // Clearing a Guard, or buffing an own minion, can open up lethal.
  return t.owner === me || t.keywords.includes('guard');
}

/** Depth-first search for a sequence of actions that wins this turn, within a node budget. */
export function findLethal(s: GameState, me: PlayerId, budget: number): Action[] | null {
  let nodes = 0;
  const search = (state: GameState): Action[] | null => {
    for (const a of candidates(state, getLegalActions(state, me))) {
      if (!aggressive(state, me, a)) continue;
      if (++nodes > budget) return null;
      const next = apply(state, a);
      if (!next) continue;
      if (next.result.status === 'win') return next.result.winner === me ? [a] : null;
      if (next.phase !== 'playing' || next.activePlayer !== me) continue;
      const rest = search(next);
      if (rest) return [a, ...rest];
    }
    return null;
  };
  return budget > 0 ? search(s) : null;
}

/** A held card that would not kill enough enemy minions yet. */
function tooEarly(s: GameState, a: Action, next: GameState, hold: GreedyOptions['hold']): boolean {
  if (a.type !== 'PlayCard') return false;
  const need = hold?.[ent(s, a.uid).cardId ?? ''];
  if (need === undefined || next.phase === 'over') return false;
  const foe = (1 - a.player) as PlayerId;
  const dead = s.players[foe].board.filter((uid) => ent(next, uid).zone === 'graveyard');
  return dead.length < need;
}

const same = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);

export function createGreedyBot(
  cards: readonly CardDefinition[],
  seed: number,
  options: GreedyOptions = NORMAL,
  name = 'normal',
  heroPowers: readonly HeroPowerDefinition[] = [],
): Bot {
  const powers = buildHeroPowerDb(heroPowers);
  const db: CardDb = buildBotCardDb(cards);
  const weights = options.weights ?? WEIGHTS;
  const rng = seedRng(seed);
  let turnKey = -1;
  let actionsThisTurn = 0;
  let plan: Action[] = [];

  const chance = (p: number) => p > 0 && nextUint32(rng) / 2 ** 32 < p;

  return {
    name,
    chooseMulligan(view: PlayerView, legal) {
      const replace = view.hand
        .filter((e) => (db[e.cardId ?? '']?.cost ?? 0) > options.mulliganKeepMaxCost)
        .map((e) => e.uid)
        .sort((a, b) => a - b);
      const mulligans = legal.filter((a) => a.type === 'Mulligan');
      const key = replace.join(',');
      const exact = mulligans.find(
        (a) => a.type === 'Mulligan' && [...a.uids].sort((x, y) => x - y).join(',') === key,
      );
      const fallback = mulligans.find((a) => a.type === 'Mulligan' && a.uids.length === 0);
      const choice = exact ?? fallback ?? mulligans[0];
      if (!choice) throw new Error('greedy bot: no mulligan action');
      return choice;
    },

    chooseAction(view: PlayerView, legal) {
      const me = view.viewer;
      if (view.turn !== turnKey) {
        turnKey = view.turn;
        actionsThisTurn = 0;
        plan = [];
      }
      const endTurn = legal.find((a) => a.type === 'EndTurn');
      const end = (): Action => {
        if (!endTurn) throw new Error('greedy bot: no EndTurn action');
        return endTurn;
      };
      if (actionsThisTurn >= GREEDY_ACTION_CAP) return end();

      // Follow a lethal plan found earlier this turn while it stays legal.
      const planned = plan.shift();
      if (planned) {
        const match = legal.find((a) => same(a, planned));
        if (match) {
          actionsThisTurn += 1;
          return match;
        }
        plan = [];
      }

      const state = determinize(view, db, powers);
      const options_ = candidates(state, legal);
      if (options_.length === 0) return end();

      if (options.lethalSearch) {
        const lethal = findLethal(state, me, options.lethalBudget);
        const first = lethal?.[0];
        const match = first && legal.find((a) => same(a, first));
        if (lethal && match) {
          plan = lethal.slice(1);
          actionsThisTurn += 1;
          return match;
        }
      }

      const base = scoreState(state, me, weights);
      const scored: { action: Action; value: number }[] = [];
      for (const action of options_) {
        const next = apply(state, action);
        if (!next || tooEarly(state, action, next, options.hold)) continue;
        const penalty = attacksTrap(state, action) ? weights.attackIntoTrap : 0;
        let value = scoreState(next, me, weights);
        if (options.lookahead && next.phase === 'playing' && next.activePlayer === me) {
          for (const follow of candidates(next, getLegalActions(next, me))) {
            const after = apply(next, follow);
            if (!after || tooEarly(next, follow, after, options.hold)) continue;
            const risk = attacksTrap(next, follow) ? weights.attackIntoTrap : 0;
            value = Math.max(value, scoreState(after, me, weights) + risk);
          }
        }
        scored.push({ action, value: value + penalty });
      }
      if (options.heroPowerFirst) {
        const best = scored
          .filter((x) => x.action.type === 'HeroPower')
          .sort((a, b) => b.value - a.value)[0];
        if (best) {
          actionsThisTurn += 1;
          return best.action;
        }
      }
      const improving = scored.filter((x) => x.value > base).sort((a, b) => b.value - a.value);
      if (improving.length === 0) return end();
      if (actionsThisTurn > 0 && chance(options.endTurnEarlyChance)) return end();
      const top = improving.slice(0, Math.max(1, options.topK));
      const choice = top[top.length > 1 ? nextInt(rng, top.length) : 0] ?? improving[0];
      if (!choice) return end();
      actionsThisTurn += 1;
      return choice.action;
    },
  };
}

export const createNormalBot = (
  cards: readonly CardDefinition[],
  seed: number,
  heroPowers: readonly HeroPowerDefinition[] = [],
): Bot => createGreedyBot(cards, seed, NORMAL, 'normal', heroPowers);

export const createEasyBot = (
  cards: readonly CardDefinition[],
  seed: number,
  heroPowers: readonly HeroPowerDefinition[] = [],
): Bot => createGreedyBot(cards, seed, EASY, 'easy', heroPowers);

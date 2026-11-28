import {
  attackerProblem,
  defenderProblem,
  heroPowerOf,
  heroPowerProblem,
  heroPowerTargetProblem,
} from './apply-action.ts';
import { MAX_BOARD_SIZE, MAX_TRAPS } from './constants.ts';
import { charactersInPlay, def, ent, validTargets } from './mechanics.ts';
import { otherPlayer } from './state.ts';
import type { Action, GameState, PlayerId } from './types.ts';

function subsets(uids: readonly number[]): number[][] {
  const out: number[][] = [];
  for (let mask = 0; mask < 1 << uids.length; mask++) {
    out.push(uids.filter((_, i) => mask & (1 << i)));
  }
  return out;
}

/**
 * Every action `player` may take now. Each one is guaranteed to succeed in `applyAction`.
 * `Concede` is always included while the game is running; bots should ignore it.
 */
export function getLegalActions(state: GameState, player: PlayerId): Action[] {
  if (state.phase === 'over') return [];
  const concede: Action = { type: 'Concede', player };
  const p = state.players[player];

  if (state.phase === 'mulligan') {
    if (p.mulliganDone) return [concede];
    return [
      ...subsets(p.hand).map((uids): Action => ({ type: 'Mulligan', player, uids })),
      concede,
    ];
  }
  if (state.activePlayer !== player) return [concede];

  const actions: Action[] = [];

  for (const uid of p.hand) {
    const card = def(state, ent(state, uid).cardId ?? '');
    if (card.cost > p.energy) continue;
    let targets: (number | undefined)[] = [undefined];
    if (card.type === 'trap' && p.traps.length >= MAX_TRAPS) continue;
    if (card.targeting !== 'none' && card.validTargets) {
      let options = validTargets(state, player, card.validTargets);
      if (card.type === 'trap') options = options.filter((t) => ent(state, t).trapUid === null);
      if (card.targeting === 'optional') targets = [undefined, ...options];
      else if (options.length > 0) targets = options;
      else if (card.targeting === 'required') continue;
    }
    if (card.type === 'minion') {
      if (p.board.length >= MAX_BOARD_SIZE) continue;
      for (let position = 0; position <= p.board.length; position++) {
        for (const target of targets) {
          const a: Action = { type: 'PlayCard', player, uid, position };
          if (target !== undefined) a.target = target;
          actions.push(a);
        }
      }
    } else {
      const seconds: (number | undefined)[] = card.secondTargets
        ? validTargets(state, player, card.secondTargets)
        : [undefined];
      for (const target of targets) {
        for (const target2 of seconds) {
          const a: Action = { type: 'PlayCard', player, uid };
          if (target !== undefined) a.target = target;
          if (target2 !== undefined) a.target2 = target2;
          actions.push(a);
        }
      }
    }
  }

  const enemies = charactersInPlay(state, otherPlayer(player)).filter((e) => e.owner !== player);
  for (const attacker of charactersInPlay(state, player)) {
    if (attacker.owner !== player || attackerProblem(state, player, attacker.uid)) continue;
    for (const d of enemies) {
      if (!defenderProblem(state, player, attacker.uid, d.uid)) {
        actions.push({ type: 'Attack', player, attacker: attacker.uid, defender: d.uid });
      }
    }
  }

  if (!heroPowerProblem(state, player)) {
    const power = heroPowerOf(state, player);
    if (power.targeting === 'none') actions.push({ type: 'HeroPower', player });
    else if (power.validTargets) {
      for (const target of validTargets(state, player, power.validTargets)) {
        if (!heroPowerTargetProblem(state, player, target)) {
          actions.push({ type: 'HeroPower', player, target });
        }
      }
    }
  }

  actions.push({ type: 'EndTurn', player }, concede);
  return actions;
}

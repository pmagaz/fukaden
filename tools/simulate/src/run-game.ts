import type { Bot } from '@card-game/ai';
import {
  applyAction,
  checkInvariants,
  checkTransition,
  createGame,
  getLegalActions,
  getPlayerView,
  hashState,
  type Action,
  type BossDefinition,
  type CardDefinition,
  type ClassDefinition,
  type ClassId,
  type GameResult,
  type GameState,
  type HeroPowerDefinition,
  type PlayerId,
} from '@card-game/engine';

/** Everything needed to replay a game exactly (03-architecture.md §3.5). */
export interface GameLog {
  seed: number;
  decks: [string[], string[]];
  /** Omitted = classless. */
  classes?: [ClassId | null, ClassId | null];
  actions: Action[];
  finalHash: string;
}

export interface GameOutcome {
  seed: number;
  result: GameResult;
  firstPlayer: PlayerId;
  turns: number;
  actions: number;
  /** Set when the engine threw or rejected an action it listed as legal. */
  crash: string | null;
  invariantFailures: string[];
  log: GameLog;
}

export interface RunGameOptions {
  seed: number;
  cards: CardDefinition[];
  decks: [string[], string[]];
  bots: [Bot, Bot];
  classes?: [ClassId | null, ClassId | null];
  classDefinitions?: ClassDefinition[];
  heroPowers?: HeroPowerDefinition[];
  /** The boss of seat 1, which then plays second. */
  boss?: BossDefinition;
  /** Safety net against engine loops; a real game ends at turn 90. */
  maxActions?: number;
}

export function runGame(options: RunGameOptions): GameOutcome {
  const { seed, bots } = options;
  const actions: Action[] = [];
  const invariantFailures: string[] = [];
  let crash: string | null = null;

  const created = createGame({
    seed,
    decks: options.decks,
    cards: options.cards,
    ...(options.classes ? { classes: options.classes } : {}),
    ...(options.classDefinitions ? { classDefinitions: options.classDefinitions } : {}),
    ...(options.heroPowers ? { heroPowers: options.heroPowers } : {}),
    ...(options.boss ? { bosses: [null, options.boss] as const, firstPlayer: 0 as const } : {}),
  });
  if (!created.ok) throw new Error(created.errors.join('\n'));
  let state: GameState = created.state;

  const step = (player: PlayerId, choose: (legal: Action[]) => Action): boolean => {
    const legal = getLegalActions(state, player);
    const action = choose(legal);
    const r = applyAction(state, action);
    if (!r.ok) {
      crash = `legal action rejected: ${JSON.stringify(action)} → ${r.error.code}`;
      return false;
    }
    const entitiesBefore = state.entities.length;
    for (const p of checkTransition(state, action, r.events)) invariantFailures.push(p);
    state = r.state;
    actions.push(action);
    if (state.entities.length < entitiesBefore) invariantFailures.push('entities disappeared');
    for (const p of checkInvariants(state)) {
      invariantFailures.push(`after action ${actions.length}: ${p}`);
    }
    return true;
  };

  try {
    for (const p of [0, 1] as const) {
      const bot = bots[p];
      step(p, (legal) => bot.chooseMulligan(getPlayerView(state, p), legal));
    }
    const cap = options.maxActions ?? 5000;
    while (state.phase === 'playing' && !crash && actions.length < cap) {
      const p = state.activePlayer;
      const bot = bots[p];
      if (!step(p, (legal) => bot.chooseAction(getPlayerView(state, p), legal))) break;
    }
    if (!crash && state.phase !== 'over') crash = `game did not end after ${cap} actions`;
    if (state.phase === 'over') {
      if (getLegalActions(state, 0).length > 0 || getLegalActions(state, 1).length > 0) {
        invariantFailures.push('legal actions listed after game over');
      }
      if (applyAction(state, { type: 'Concede', player: 0 }).ok) {
        invariantFailures.push('action accepted after game over');
      }
    }
  } catch (error) {
    crash = error instanceof Error ? (error.stack ?? error.message) : String(error);
  }

  return {
    seed,
    result: state.result,
    firstPlayer: state.firstPlayer,
    turns: state.turn,
    actions: actions.length,
    crash,
    invariantFailures,
    log: {
      seed,
      decks: [[...options.decks[0]], [...options.decks[1]]],
      ...(options.classes ? { classes: options.classes } : {}),
      actions,
      finalHash: hashState(state),
    },
  };
}

/** Replays a log and returns the final state hash, or an error message. */
export function replay(
  log: GameLog,
  cards: CardDefinition[],
  classData: { classDefinitions?: ClassDefinition[]; heroPowers?: HeroPowerDefinition[] } = {},
): { ok: true; hash: string } | { ok: false; error: string } {
  const created = createGame({
    seed: log.seed,
    decks: log.decks,
    cards,
    ...(log.classes ? { classes: log.classes } : {}),
    ...classData,
  });
  if (!created.ok) return { ok: false, error: created.errors.join('\n') };
  let state = created.state;
  for (const [i, action] of log.actions.entries()) {
    const r = applyAction(state, action);
    if (!r.ok) return { ok: false, error: `action ${i} rejected: ${r.error.code}` };
    state = r.state;
  }
  return { ok: true, hash: hashState(state) };
}

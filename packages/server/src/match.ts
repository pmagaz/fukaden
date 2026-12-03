import {
  applyAction,
  createGame,
  ENGINE_VERSION,
  filterEventsFor,
  getLegalActions,
  getPlayerView,
  getResult,
  type Action,
  type ClassId,
  type EngineError,
  type GameEvent,
  type GameState,
  type PlayerId,
  type PlayerView,
} from '@card-game/engine';
import type { ServerGameData } from './game-data.ts';
import type { MatchSnapshot } from './match-store.ts';

export type ApplyOutcome = { ok: true; events: GameEvent[] } | { ok: false; error: EngineError };

export interface MatchSetup {
  matchId: string;
  seed: number;
  classes: [ClassId | null, ClassId | null];
  startedAt: number;
}

/**
 * One match's rules state, with no networking or timers, so it can be tested on its own. The full
 * state never leaves this object: callers only get per-seat views and filtered events.
 */
export class Match {
  readonly matchId: string;
  readonly seed: number;
  readonly classes: [ClassId | null, ClassId | null];
  readonly decks: [string[], string[]];
  readonly startedAt: number;
  #state: GameState;
  #actions: Action[] = [];

  constructor(data: ServerGameData, setup: MatchSetup) {
    this.matchId = setup.matchId;
    this.seed = setup.seed;
    this.classes = setup.classes;
    this.startedAt = setup.startedAt;
    this.decks = [data.deckFor(setup.classes[0]), data.deckFor(setup.classes[1])];
    const created = createGame({
      seed: setup.seed,
      decks: this.decks,
      cards: data.cards,
      classes: setup.classes,
      classDefinitions: data.classes,
      heroPowers: data.heroPowers,
    });
    if (!created.ok) throw new Error(`createGame failed: ${created.errors.join('; ')}`);
    this.#state = created.state;
  }

  get phase(): GameState['phase'] {
    return this.#state.phase;
  }
  get turn(): number {
    return this.#state.turn;
  }
  get activePlayer(): PlayerId {
    return this.#state.activePlayer;
  }
  get isOver(): boolean {
    return this.#state.phase === 'over';
  }
  get actionCount(): number {
    return this.#actions.length;
  }

  /** Applies an action sent by `seat`. The seat in the action must be the sender's own. */
  apply(seat: PlayerId, action: Action): ApplyOutcome {
    if (action.player !== seat) {
      return {
        ok: false,
        error: { code: 'NOT_YOUR_TURN', message: 'You can only act for yourself.' },
      };
    }
    const r = applyAction(this.#state, action);
    if (!r.ok) return r;
    this.#state = r.state;
    this.#actions.push(action);
    return { ok: true, events: r.events };
  }

  /** Only the seat's own options; computed on the full state, which the client never has. */
  legalFor(seat: PlayerId): Action[] {
    return getLegalActions(this.#state, seat);
  }

  viewFor(seat: PlayerId): PlayerView {
    return getPlayerView(this.#state, seat);
  }

  eventsFor(events: GameEvent[], seat: PlayerId): GameEvent[] {
    return filterEventsFor(events, seat);
  }

  /** What the server plays for whoever ran out of time: keep the mulligan hand, or end the turn. */
  timeoutActions(): Action[] {
    const s = this.#state;
    if (s.phase === 'mulligan') {
      return ([0, 1] as const)
        .filter((p) => !s.players[p].mulliganDone)
        .map((p) => ({ type: 'Mulligan', player: p, uids: [] }));
    }
    if (s.phase === 'playing') return [{ type: 'EndTurn', player: s.activePlayer }];
    return [];
  }

  /** Identifies the current timed period; it changes when a new turn (or the game) starts. */
  timerKey(): string | null {
    const s = this.#state;
    if (s.phase === 'over') return null;
    return s.phase === 'mulligan' ? 'mulligan' : `turn:${s.turn}:${s.activePlayer}`;
  }

  snapshot(now: number): MatchSnapshot {
    return {
      matchId: this.matchId,
      engineVersion: ENGINE_VERSION,
      seed: this.seed,
      decks: [[...this.decks[0]], [...this.decks[1]]],
      classes: [...this.classes],
      actions: this.#actions.map((a) => structuredClone(a)),
      result: getResult(this.#state),
      startedAt: this.startedAt,
      updatedAt: now,
    };
  }

  /** For tests: the full state. Never send this anywhere. */
  get stateForTests(): GameState {
    return this.#state;
  }
}

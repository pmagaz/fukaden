import type {
  Action,
  BossId,
  ClassId,
  EngineError,
  GameEvent,
  PlayerId,
  PlayerView,
} from '@card-game/engine';

export interface GameLogExport {
  seed: number;
  decks: [string[], string[]];
  classes: [ClassId | null, ClassId | null];
  /** The opponent's, in a boss fight. */
  boss?: BossId;
  actions: Action[];
}

export interface StartOptions {
  /** Omit for a random seed. */
  seed?: number;
}

/**
 * The client's only door to a game (03-architecture.md §6). Local and online games implement the
 * same interface, so the board never knows where the rules run.
 */
export interface GameConnection {
  readonly localPlayer: PlayerId;
  start(options?: StartOptions): void;
  /** Submits an action for the local player. Resolves with an error if the engine rejected it. */
  send(action: Action): Promise<EngineError | null>;
  /** Filtered events, in order. Returns an unsubscribe function. */
  onEvents(callback: (events: GameEvent[]) => void): () => void;
  /** The latest player view, after every change. Returns an unsubscribe function. */
  onView(callback: (view: PlayerView) => void): () => void;
  legalActions(): Action[];
  dispose(): void;
}

import type { Action, GameEvent, PlayerView } from '@card-game/engine';
import type { ChatLine } from '@card-game/protocol';
import { createStore } from 'zustand/vanilla';
import type { OnlineInfo } from '../connection/server-connection.ts';
import type { Selection } from '../input/selection.ts';

/**
 * UI-side game state. It holds the local player's view and legal actions only, never the full
 * game state (03-architecture.md §3.4).
 */
export interface GameStoreState {
  /** Latest view from the connection (rules state). */
  view: PlayerView | null;
  /** The view the board currently shows; lags `view` while animations play. */
  shownView: PlayerView | null;
  /** The animation queue is playing; the player can only attack (usable-actions.ts). */
  animating: boolean;
  legal: Action[];
  selection: Selection;
  /** Every filtered event received so far, oldest first (dev log, animations). */
  events: GameEvent[];
  /** Number of the last event the board has shown; those after it still wait to be animated. */
  shownSeq: number;
  /** Seconds left in the running turn; null outside of turns or without a time limit. */
  secondsLeft: number | null;
  lastError: string | null;
  seed: number | null;
  /** Bot decision times in ms (worker round trip included). */
  botTiming: { count: number; averageMs: number; maxMs: number };
  /** Names and connection state of an online match; null in a local game. */
  online: OnlineInfo | null;
  /** The room's chat in an online match, oldest first. */
  chat: readonly ChatLine[];
}

export const initialGameState: GameStoreState = {
  view: null,
  shownView: null,
  animating: false,
  legal: [],
  selection: null,
  events: [],
  shownSeq: -1,
  secondsLeft: null,
  lastError: null,
  seed: null,
  botTiming: { count: 0, averageMs: 0, maxMs: 0 },
  online: null,
  chat: [],
};

export type GameStore = ReturnType<typeof createGameStore>;

export function createGameStore() {
  return createStore<GameStoreState>()(() => ({ ...initialGameState }));
}

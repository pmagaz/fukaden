import type { Action, GameEvent, PlayerView } from '@card-game/engine';
import { createStore } from 'zustand/vanilla';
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
  /** The animation queue is playing; player input is locked. */
  animating: boolean;
  legal: Action[];
  selection: Selection;
  /** Every filtered event received so far, oldest first (dev log, animations). */
  events: GameEvent[];
  lastError: string | null;
  seed: number | null;
}

export const initialGameState: GameStoreState = {
  view: null,
  shownView: null,
  animating: false,
  legal: [],
  selection: null,
  events: [],
  lastError: null,
  seed: null,
};

export type GameStore = ReturnType<typeof createGameStore>;

export function createGameStore() {
  return createStore<GameStoreState>()(() => ({ ...initialGameState }));
}

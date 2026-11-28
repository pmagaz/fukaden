import type { Action, PlayerView } from '@card-game/engine';

/**
 * A computer player. It only ever sees its own player view and the legal actions for it, so it
 * cannot cheat (06-ai-opponent.md).
 */
export interface Bot {
  readonly name: string;
  /** Picks one of the legal `Mulligan` actions. */
  chooseMulligan(view: PlayerView, legal: readonly Action[]): Action;
  /** Picks one legal action during the bot's turn. */
  chooseAction(view: PlayerView, legal: readonly Action[]): Action;
}

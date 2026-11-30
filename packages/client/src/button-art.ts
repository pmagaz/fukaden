import nextTurnUrl from '../../../assets/webp/table/next-turn.webp?url';

// Must not import PixiJS: kept next to the other pictures of the game.

/** Background of the End Turn button, the turn banner and the start button of the mulligan. Made by `pnpm images table`. */
export const BUTTON_ART = {
  url: nextTurnUrl,
  /** Width of the picture for a height of 1. */
  ratio: 2400 / 1792,
  /** The panel without the white around it, as fractions of the picture's width and height. */
  panel: { x: 0.003, y: 0.004, w: 0.994, h: 0.958 },
  /** Side of the corners with their gold, which are never stretched, as a fraction of the width. */
  corner: 0.09,
} as const;

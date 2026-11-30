import { CENTER_X, Y } from './board-layout.ts';

/** The size of every table picture. */
export const PICTURE = { w: 2752, h: 1536 } as const;

/**
 * Where the picture goes in the design area: its row of stones (`line`) on the divider, no gap at
 * the top.
 */
export function tablePlace(line: number): { x: number; y: number; scale: number } {
  const scale = Y.divider / line;
  return { x: CENTER_X - (PICTURE.w * scale) / 2, y: 0, scale };
}

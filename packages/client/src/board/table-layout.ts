import { CENTER_X, Y } from './board-layout.ts';

/** The table picture's size, and the middle of the row of stones drawn across it, in its pixels. */
export const PICTURE = { w: 2752, h: 1536, line: 747 } as const;

/** Where the picture goes in the design area: its row of stones on the divider, no gap at the top. */
export function tablePlace(): { x: number; y: number; scale: number } {
  const scale = Y.divider / PICTURE.line;
  return { x: CENTER_X - (PICTURE.w * scale) / 2, y: 0, scale };
}

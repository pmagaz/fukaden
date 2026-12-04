import { CENTER_X, Y } from './board-layout.ts';
import { DESIGN_HEIGHT, DESIGN_WIDTH } from './layout.ts';

/** The size of every table picture. */
export const PICTURE = { w: 2752, h: 1536 } as const;

/** A rectangle in design units. */
export interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

const DESIGN_AREA: Area = { x: 0, y: 0, w: DESIGN_WIDTH, h: DESIGN_HEIGHT };

/**
 * Where the picture goes: its row of stones (`line`) on the divider and its middle in the middle,
 * as small as it can be while it still covers `area` (the whole screen, in design units). On a
 * screen that is not 16:9 it is enlarged instead of repeated.
 */
export function tablePlace(
  line: number,
  area: Area = DESIGN_AREA,
): { x: number; y: number; scale: number } {
  const halfW = PICTURE.w / 2;
  const scale = Math.max(
    (CENTER_X - area.x) / halfW,
    (area.x + area.w - CENTER_X) / halfW,
    (Y.divider - area.y) / line,
    (area.y + area.h - Y.divider) / (PICTURE.h - line),
  );
  return { x: CENTER_X - halfW * scale, y: Y.divider - line * scale, scale };
}

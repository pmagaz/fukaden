import { describe, expect, it } from 'vitest';
import { BOARD_IDS, BOARDS } from '../boards.ts';
import { CENTER_X, Y } from './board-layout.ts';
import { DESIGN_HEIGHT, DESIGN_WIDTH } from './layout.ts';
import { PICTURE, tablePlace } from './table-layout.ts';

describe.each(BOARD_IDS)('table picture %s', (id) => {
  const { line } = BOARDS[id];

  it('has its row of stones on the divider and its middle in the middle', () => {
    const { x, y, scale } = tablePlace(line);
    expect(y + line * scale).toBeCloseTo(Y.divider);
    expect(x + (PICTURE.w * scale) / 2).toBeCloseTo(CENTER_X);
  });

  it('covers the design area', () => {
    const { x, y, scale } = tablePlace(line);
    expect(x).toBeLessThanOrEqual(0);
    expect(y).toBeLessThanOrEqual(0);
    expect(x + PICTURE.w * scale).toBeGreaterThanOrEqual(DESIGN_WIDTH);
    expect(y + PICTURE.h * scale).toBeGreaterThanOrEqual(DESIGN_HEIGHT);
  });
});

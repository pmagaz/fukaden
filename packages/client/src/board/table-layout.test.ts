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

describe.each(BOARD_IDS)('table picture %s on a screen that is not 16:9', (id) => {
  const { line } = BOARDS[id];
  // A phone held upright and one held sideways, in design units.
  const areas = [
    { x: 0, y: -1540, w: 1920, h: 4160 },
    { x: -210, y: 0, w: 2340, h: 1080 },
  ];

  it.each(areas)('covers the whole screen %o, stones still on the divider', (area) => {
    const { x, y, scale } = tablePlace(line, area);
    expect(x).toBeLessThanOrEqual(area.x + 1e-6);
    expect(y).toBeLessThanOrEqual(area.y + 1e-6);
    expect(x + PICTURE.w * scale).toBeGreaterThanOrEqual(area.x + area.w - 1e-6);
    expect(y + PICTURE.h * scale).toBeGreaterThanOrEqual(area.y + area.h - 1e-6);
    expect(y + line * scale).toBeCloseTo(Y.divider);
    expect(x + (PICTURE.w * scale) / 2).toBeCloseTo(CENTER_X);
  });
});

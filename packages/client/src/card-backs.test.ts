import { describe, expect, it } from 'vitest';
import { CARD_BACK_IDS, CARD_BACKS, cropHeight, rivalCardBack } from './card-backs.ts';

describe('card backs', () => {
  it.each(CARD_BACK_IDS)('shows a part that lies inside the picture: %s', (id) => {
    const { x, y, w } = CARD_BACKS[id].crop;
    const h = cropHeight(w);
    for (const [centre, size] of [
      [x, w],
      [y, h],
    ] as const) {
      expect(centre - size / 2).toBeGreaterThanOrEqual(0);
      expect(centre + size / 2).toBeLessThanOrEqual(1);
    }
  });

  it('never gives both sides the same back', () => {
    for (const mine of CARD_BACK_IDS) {
      for (const n of [0, 0.4, 0.999]) expect(rivalCardBack(mine, () => n)).not.toBe(mine);
    }
  });
});

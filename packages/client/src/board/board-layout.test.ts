import { describe, expect, it } from 'vitest';
import {
  CENTER_X,
  handArc,
  handSpacing,
  handX,
  minionX,
  MINION_SPACING,
  slotX,
} from './board-layout.ts';

describe('board layout', () => {
  it('centres minions and puts slots between them', () => {
    expect(minionX(0, 1)).toBe(CENTER_X);
    expect(minionX(1, 3)).toBe(CENTER_X);
    expect(slotX(0, 0)).toBe(CENTER_X);
    expect(slotX(1, 2)).toBe(CENTER_X);
    expect(slotX(0, 2)).toBe(minionX(0, 2) - MINION_SPACING / 2);
  });

  it('keeps a 10-card hand within 900 units', () => {
    expect(handX(9, 10) - handX(0, 10)).toBeLessThanOrEqual(900);
    expect(handSpacing(1)).toBe(0);
    expect(handX(0, 1)).toBe(CENTER_X);
  });

  it('arcs the hand symmetrically', () => {
    expect(handArc(0, 5).rotation).toBeCloseTo(-handArc(4, 5).rotation);
    expect(handArc(2, 5)).toEqual({ dy: 0, rotation: 0 });
    expect(handArc(0, 1)).toEqual({ dy: 0, rotation: 0 });
  });
});

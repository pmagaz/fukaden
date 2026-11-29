import { describe, expect, it } from 'vitest';
import { fallingPetals, outline } from './petals.ts';

describe('falling petals', () => {
  const petals = fallingPetals(24);

  it('are the same every time, and no two alike', () => {
    expect(fallingPetals(24)).toEqual(petals);
    expect(new Set(petals.map((f) => JSON.stringify(f.petal))).size).toBe(petals.length);
  });

  it('start spread over the width, already falling', () => {
    const thirds = petals.map((f) => Math.floor(Math.max(0, f.left) / 34));
    expect(new Set(thirds)).toEqual(new Set([0, 1, 2]));
    for (const f of petals) {
      expect(f.delay).toBeLessThanOrEqual(0);
      expect(f.seconds).toBeGreaterThan(8);
    }
  });

  it('fit their drawing', () => {
    for (const { petal } of petals) {
      for (const v of outline(petal)) expect(Math.abs(v)).toBeLessThanOrEqual(petal.size * 0.75);
    }
  });
});

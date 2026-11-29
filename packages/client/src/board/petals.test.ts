import { describe, expect, it } from 'vitest';
import { drift, outline } from './petals.ts';

describe('petal drift', () => {
  const petals = drift(200, 1600, 480);

  it('is the same every time', () => {
    expect(drift(200, 1600, 480)).toEqual(petals);
  });

  it('has petals of every size, and no two alike', () => {
    const sizes = petals.map((p) => p.size);
    expect(Math.min(...sizes)).toBeLessThan(6);
    expect(Math.max(...sizes)).toBeGreaterThan(14);
    expect(new Set(petals.map((p) => `${p.size}/${p.turn}/${p.open}`)).size).toBe(petals.length);
  });

  it('stays on a level line, and draws far petals first', () => {
    for (const p of petals) expect(Math.abs(p.y - 480)).toBeLessThan(16);
    expect(petals.map((p) => p.depth)).toEqual(petals.map((p) => p.depth).sort((a, b) => a - b));
    for (const p of petals) expect(outline(p).every(Number.isFinite)).toBe(true);
  });
});

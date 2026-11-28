import { describe, expect, it } from 'vitest';
import { nextInt, nextUint32, pick, seedRng, shuffle } from './rng.ts';

const sequence = (seed: number, n: number) => {
  const s = seedRng(seed);
  return Array.from({ length: n }, () => nextUint32(s));
};

describe('rng', () => {
  it('produces the same sequence for the same seed', () => {
    expect(sequence(42, 20)).toEqual(sequence(42, 20));
  });

  it('produces different sequences for different seeds', () => {
    expect(sequence(1, 20)).not.toEqual(sequence(2, 20));
  });

  it('returns uint32 values', () => {
    for (const v of sequence(7, 1000)) {
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(2 ** 32);
    }
  });

  it('nextInt stays in range and covers every value', () => {
    const s = seedRng(3);
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) {
      const v = nextInt(s, 6);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(6);
      seen.add(v);
    }
    expect(seen.size).toBe(6);
  });

  it('nextInt rejects a non-positive bound', () => {
    expect(() => nextInt(seedRng(1), 0)).toThrow(RangeError);
  });

  it('shuffle keeps every element', () => {
    const items = Array.from({ length: 30 }, (_, i) => i);
    const copy = [...items];
    shuffle(seedRng(9), copy);
    expect(copy).not.toEqual(items);
    expect([...copy].sort((a, b) => a - b)).toEqual(items);
  });

  it('shuffle is deterministic per seed', () => {
    const a = [1, 2, 3, 4, 5, 6, 7, 8];
    const b = [...a];
    shuffle(seedRng(5), a);
    shuffle(seedRng(5), b);
    expect(a).toEqual(b);
  });

  it('pick returns undefined for an empty list', () => {
    expect(pick(seedRng(1), [])).toBeUndefined();
    expect([1, 2, 3]).toContain(pick(seedRng(1), [1, 2, 3]));
  });
});

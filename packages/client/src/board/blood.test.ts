import { describe, expect, it } from 'vitest';
import { bloodLevel, bloodSide, dropOutline, makeSpray, sprayAt } from './blood.ts';
import { generator } from './petals.ts';

const LEVELS = ['light', 'medium', 'heavy'] as const;
const TIMES = Array.from({ length: 21 }, (_, i) => i / 20);

describe('blood', () => {
  it('bleeds more the harder the hit, and fully on a kill', () => {
    expect([1, 2, 3, 6].map((n) => bloodLevel(n, false))).toEqual([
      'light',
      'medium',
      'heavy',
      'heavy',
    ]);
    expect(bloodLevel(1, true)).toBe('heavy');
    const drops = LEVELS.map((l) => makeSpray(l, 1, generator(1)).drops.length);
    expect(drops).toEqual([...drops].sort((a, b) => a - b));
  });

  it('follows the hit, and goes either way from straight ahead', () => {
    const rnd = generator(5);
    const sides = (dx: number) => new Set(Array.from({ length: 40 }, () => bloodSide(dx, rnd)));
    expect(sides(300)).toEqual(new Set([1]));
    expect(sides(-300)).toEqual(new Set([-1]));
    expect(sides(0)).toEqual(new Set([1, -1]));
  });

  it('is different every time', () => {
    const rnd = generator(9);
    for (const level of LEVELS) {
      expect(makeSpray(level, 1, rnd)).not.toEqual(makeSpray(level, 1, rnd));
    }
  });

  it('flies sideways, stays small and is gone at the end', () => {
    const rnd = generator(3);
    for (const level of LEVELS) {
      for (const side of [1, -1] as const) {
        for (let i = 0; i < 20; i++) {
          const spray = makeSpray(level, side, rnd);
          const mid = sprayAt(spray, 0.5);
          const mean = mid.reduce((sum, s) => sum + s.x * side, 0) / mid.length;
          expect(mean).toBeGreaterThan(10);
          for (const s of TIMES.flatMap((t) => sprayAt(spray, t))) {
            expect(Math.hypot(s.x, s.y)).toBeLessThan(180);
            expect(s.radius).toBeLessThan(4);
            expect(dropOutline(s).every(Number.isFinite)).toBe(true);
          }
          expect(sprayAt(spray, 1)).toEqual([]);
        }
      }
    }
  });
});

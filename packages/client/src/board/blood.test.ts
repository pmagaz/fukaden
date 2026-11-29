import { describe, expect, it } from 'vitest';
import { BLOOD_FRAMES, bloodFrames, bloodLevel, bloodPose } from './blood.ts';
import { generator } from './petals.ts';

const LEVELS = ['light', 'medium', 'heavy'] as const;
const sizes = (level: (typeof LEVELS)[number]) => bloodFrames(level).map((f) => f.length);
const peak = (level: (typeof LEVELS)[number]) => Math.max(...sizes(level));

describe('blood', () => {
  it('bleeds more the harder the hit, and fully on a kill', () => {
    expect([1, 2, 3, 6].map((n) => bloodLevel(n, false))).toEqual([
      'light',
      'medium',
      'heavy',
      'heavy',
    ]);
    expect(bloodLevel(1, true)).toBe('heavy');
    expect(peak('light')).toBeLessThan(peak('medium'));
    expect(peak('medium')).toBeLessThan(peak('heavy'));
  });

  it('sprays sideways with variations', () => {
    const rnd = generator(5);
    const poses = (dx: number) => Array.from({ length: 60 }, () => bloodPose(dx, rnd));
    expect(new Set(poses(0).map((p) => p.side))).toEqual(new Set([1, -1]));
    expect(new Set(poses(300).map((p) => p.side))).toEqual(new Set([1]));
    expect(new Set(poses(-300).map((p) => p.side))).toEqual(new Set([-1]));
    for (const p of poses(0)) expect(Math.abs(p.tilt)).toBeLessThan(Math.PI / 6);
    expect(new Set(poses(0).map((p) => p.tilt)).size).toBeGreaterThan(50);
    expect(new Set(poses(0).map((p) => p.flip)).size).toBe(2);
  });

  it('flows away from the impact and thins out at the end', () => {
    for (const level of LEVELS) {
      const frames = bloodFrames(level);
      expect(frames).toHaveLength(BLOOD_FRAMES[level]);
      expect(frames).toEqual(bloodFrames(level));
      const last = frames.at(-1) ?? [];
      expect(last.length).toBeGreaterThan(0);
      expect(last.length).toBeLessThan(peak(level) * 0.25);
      const mean = last.reduce((sum, c) => sum + c.x, 0) / last.length;
      expect(mean).toBeGreaterThan(8);
    }
  });
});

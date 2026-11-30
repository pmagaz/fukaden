import { describe, expect, it } from 'vitest';
import { bendPoint, Paper } from './paper.ts';

const at = (x: number, y: number, bend: { x: number; y: number }) =>
  bendPoint(x, y, bend, { x: 0, y: 0, light: 0 });

const carry = (paper: Paper, seconds: number, speed: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) paper.step(1 / 60, speed, 0);
};

describe('Paper', () => {
  it('trails behind the hand and comes to rest flat', () => {
    const paper = new Paper();
    expect(paper.resting).toBe(true);
    carry(paper, 0.4, 2000);
    expect(paper.x).toBeLessThan(0);
    expect(paper.y).toBe(0);
    expect(paper.resting).toBe(false);
    carry(paper, 2, 0);
    expect(paper.resting).toBe(true);
  });

  it('swings past flat when the hand stops', () => {
    const paper = new Paper();
    carry(paper, 0.6, 2000);
    let most = 0;
    for (let i = 0; i < 60; i++) {
      paper.step(1 / 60, 0, 0);
      most = Math.max(most, paper.x);
    }
    expect(most).toBeGreaterThan(0);
  });

  it('stays soft at any speed and after a long frame', () => {
    const paper = new Paper();
    for (let i = 0; i < 200; i++) {
      paper.step(3, 1e6 * (i % 2 ? 1 : -1), 1e6);
      expect(Math.hypot(paper.x, paper.y)).toBeLessThan(0.04);
    }
  });
});

describe('bendPoint', () => {
  it('leaves a flat sheet as it is', () => {
    expect(at(40, -70, { x: 0, y: 0 })).toEqual({ x: 40, y: -70, light: 0 });
  });

  it('holds the middle and turns both sides away, the trailing one more', () => {
    const bend = { x: -0.009, y: 0 };
    expect(at(0, 0, bend)).toMatchObject({ x: 0, y: 0 });
    const trailing = -at(-75, 0, bend).x;
    const leading = at(75, 0, bend).x;
    expect(trailing).toBeLessThan(leading);
    expect(leading).toBeLessThan(75);
    expect(trailing).toBeGreaterThan(50);
  });

  it('has no crease in the middle', () => {
    const bend = { x: -0.009, y: 0.004 };
    const [a, b] = [at(-0.01, 0, bend), at(0.01, 0, bend)];
    expect(Math.abs(a.x - b.x)).toBeCloseTo(0.02, 3);
    expect(a.light).toBeCloseTo(b.light, 3);
  });
});

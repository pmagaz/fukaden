import { describe, expect, it } from 'vitest';
import {
  arrowControl,
  CARD_H,
  CARD_W,
  CENTER_X,
  HAND_SCALE,
  HERO_R,
  MINION_H,
  RIVAL_HAND_SCALE,
  Y,
  handArc,
  handSpacing,
  handX,
  minionX,
  MINION_GLOW_REACH,
  MINION_SPACING,
  MINION_W,
  X,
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

  it('never lets neighbouring minions or their glows overlap, and 7 fit beside End Turn', () => {
    const half = MINION_W / 2 + MINION_GLOW_REACH;
    expect(minionX(0, 7) + half).toBeLessThan(minionX(1, 7) - half);
    expect(minionX(6, 7) + half).toBeLessThan(X.endTurn - 100);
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

describe('the two sides', () => {
  it('mirror each other, with the hands fully on screen', () => {
    expect(Y.opponentBoard + Y.playerBoard).toBe(Y.divider * 2);
    const { dy, rotation } = handArc(9, 10);
    const rivalHalf = ((CARD_H + CARD_W * Math.sin(rotation)) / 2) * RIVAL_HAND_SCALE;
    expect(Y.opponentHand - dy - rivalHalf).toBeGreaterThanOrEqual(0);
    expect(Y.opponentHand + rivalHalf).toBeLessThan(Y.opponentHero - HERO_R);
    const half = ((CARD_H + CARD_W * Math.sin(rotation)) / 2) * HAND_SCALE;
    expect(Y.playerHand + dy + half).toBeLessThanOrEqual(1082);
  });

  it('keep the heroes clear of the cards around them', () => {
    const minion = MINION_H / 2;
    const hero = HERO_R + 2; // with its outline
    expect(Y.opponentHero + hero).toBeLessThan(Y.opponentBoard - minion - MINION_GLOW_REACH);
    expect(Y.playerHero - hero).toBeGreaterThan(Y.playerBoard + minion + MINION_GLOW_REACH);
    expect(Y.playerHero + hero).toBeLessThan(Y.playerHand - (CARD_H / 2) * HAND_SCALE);
  });
});

describe('arrowControl', () => {
  const from = { x: 960, y: 600 };
  /** How far the control point is from the straight line between source and pointer. */
  const bend = (dx: number) => {
    const to = { x: from.x + dx, y: 150 };
    const c = arrowControl(from, to);
    const len = Math.hypot(dx, to.y - from.y);
    return Math.abs(dx * (c.y - from.y) - (to.y - from.y) * (c.x - from.x)) / len;
  };

  it('is straight when aiming straight ahead and barely bends nearby', () => {
    expect(bend(0)).toBe(0);
    expect(bend(60)).toBeLessThan(2);
  });

  it('bends more and more towards the sides, the same on both', () => {
    const bends = [0, 100, 200, 300, 400, 500, 600, 700].map(bend);
    for (let i = 1; i < bends.length; i++) expect(bends[i]).toBeGreaterThan(bends[i - 1] ?? 0);
    expect(bend(-400)).toBeCloseTo(bend(400));
  });
});

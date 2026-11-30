import { describe, expect, it } from 'vitest';
import { TurnTimer, warnsOfEnd } from './turn-timer.ts';

describe('TurnTimer', () => {
  it('counts a turn down and runs out once', () => {
    const t = new TurnTimer(30);
    expect(t.secondsLeft).toBeNull();
    expect(t.tick(60)).toBe(false);
    t.setTurn(1);
    expect(t.secondsLeft).toBe(30);
    expect(t.tick(29.5)).toBe(false);
    expect(t.secondsLeft).toBe(1);
    expect(t.tick(1)).toBe(true);
    expect(t.secondsLeft).toBe(0);
    expect(t.tick(1)).toBe(false);
  });

  it('starts afresh on a new turn only', () => {
    const t = new TurnTimer(30);
    t.setTurn(1);
    t.tick(10);
    t.setTurn(1);
    expect(t.secondsLeft).toBe(20);
    t.setTurn(2);
    expect(t.secondsLeft).toBe(30);
    t.setTurn(null);
    expect(t.secondsLeft).toBeNull();
  });
});

describe('warnsOfEnd', () => {
  it('announces the end on each of the last 5 seconds', () => {
    const timer = new TurnTimer(30);
    timer.setTurn(1);
    let before = timer.secondsLeft;
    const heard: (number | null)[] = [];
    for (let i = 0; i < 150; i++) {
      timer.tick(0.2);
      const now = timer.secondsLeft;
      if (warnsOfEnd(before, now)) heard.push(now);
      before = now;
    }
    expect(heard).toEqual([5, 4, 3, 2, 1]);
    expect(warnsOfEnd(1, null)).toBe(false);
  });
});

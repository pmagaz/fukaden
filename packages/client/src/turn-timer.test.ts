import { describe, expect, it } from 'vitest';
import { TurnTimer } from './turn-timer.ts';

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

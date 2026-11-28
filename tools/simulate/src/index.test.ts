import { createRandomBot } from '@card-game/ai';
import { describe, expect, it } from 'vitest';
import { loadGameData, replay, runGame, simulate } from './index.ts';

describe('simulate', () => {
  it('runs random-bot games with no crash or broken invariant', () => {
    const report = simulate({
      games: 50,
      startSeed: 1,
      bots: [createRandomBot, createRandomBot],
    });
    expect(report.crashes.map((c) => c.crash)).toEqual([]);
    expect(report.invariantFailures.map((f) => f.invariantFailures)).toEqual([]);
    expect(report.wins[0] + report.wins[1] + report.draws).toBe(50);
  });

  it('replays a game log to the same hash', () => {
    const { cards, starter } = loadGameData();
    const outcome = runGame({
      seed: 99,
      cards,
      decks: [starter, starter],
      bots: [createRandomBot(1), createRandomBot(2)],
    });
    const r = replay(outcome.log, cards);
    expect(r).toEqual({ ok: true, hash: outcome.log.finalHash });
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { loadBossRecords, saveBossResult, totalRecord } from './boss-records.ts';

describe('boss records', () => {
  beforeEach(() => localStorage.clear());

  it('counts wins and losses per boss and class', () => {
    saveBossResult('witch', 'ninja', true);
    saveBossResult('witch', 'ninja', false);
    saveBossResult('witch', 'ronin', false);
    expect(loadBossRecords()).toEqual({
      witch: { ninja: { wins: 1, losses: 1 }, ronin: { wins: 0, losses: 1 } },
    });
    expect(totalRecord(loadBossRecords(), 'witch')).toEqual({ wins: 1, losses: 2 });
    expect(totalRecord(loadBossRecords(), 'old_fox')).toEqual({ wins: 0, losses: 0 });
  });

  it('survives damaged or missing storage', () => {
    expect(loadBossRecords(null)).toEqual({});
    localStorage.setItem('card-game.boss-records.v1', '{"witch":{"ninja":{"wins":"x"}}');
    expect(loadBossRecords()).toEqual({});
    localStorage.setItem('card-game.boss-records.v1', '{"witch":{"ninja":{"wins":"x"}}}');
    expect(loadBossRecords().witch?.ninja).toEqual({ wins: 0, losses: 0 });
  });
});

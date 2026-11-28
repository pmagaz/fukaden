import { describe, expect, it } from 'vitest';
import { checkInvariants } from '../src/invariants.ts';
import { blank, get, hero, put, started } from './helpers.ts';

describe('checkInvariants', () => {
  it('accepts a sound state', () => {
    expect(checkInvariants(started())).toEqual([]);
  });

  it.each([
    [
      'too many cards in hand',
      (s: ReturnType<typeof blank>) => {
        for (let i = 0; i < 11; i++) put(s, 0, 'recruit');
      },
      'cards in hand',
    ],
    [
      'too many minions',
      (s: ReturnType<typeof blank>) => {
        for (let i = 0; i < 8; i++) put(s, 0, 'recruit', 'board');
      },
      'minions',
    ],
    [
      'bad energy',
      (s: ReturnType<typeof blank>) => {
        s.players[0].energy = 11;
        s.players[1].maxEnergy = -1;
      },
      'energy',
    ],
    [
      'dead minion on board',
      (s: ReturnType<typeof blank>) => {
        put(s, 0, 'recruit', 'board').health = 0;
      },
      'dead minion',
    ],
    [
      'hero overhealed',
      (s: ReturnType<typeof blank>) => {
        hero(s, 0).health = 31;
      },
      'hero health above max',
    ],
    [
      'entity in two zones',
      (s: ReturnType<typeof blank>) => {
        const e = put(s, 0, 'recruit');
        s.players[0].deck.push(e.uid);
      },
      'is in deck and hand',
    ],
    [
      'wrong zone tag',
      (s: ReturnType<typeof blank>) => {
        put(s, 0, 'recruit').zone = 'board';
      },
      'tagged board',
    ],
    [
      'unknown uid',
      (s: ReturnType<typeof blank>) => {
        s.players[0].hand.push(9999);
      },
      'unknown uid',
    ],
    [
      'entity in no zone',
      (s: ReturnType<typeof blank>) => {
        const e = put(s, 0, 'recruit');
        s.players[0].hand.pop();
        void e;
      },
      'is in no zone',
    ],
    [
      'wrong owner',
      (s: ReturnType<typeof blank>) => {
        const e = put(s, 0, 'recruit');
        s.players[0].hand.pop();
        s.players[1].hand.push(e.uid);
      },
      'another owner',
    ],
    [
      'hero moved',
      (s: ReturnType<typeof blank>) => {
        hero(s, 1).zone = 'board';
      },
      'left the hero zone',
    ],
    [
      'over without result',
      (s: ReturnType<typeof blank>) => {
        s.phase = 'over';
      },
      'without a result',
    ],
    [
      'result while running',
      (s: ReturnType<typeof blank>) => {
        s.result = { status: 'draw' };
      },
      'while the game is running',
    ],
  ])('detects %s', (_name, breakIt, message) => {
    const s = blank();
    breakIt(s);
    expect(checkInvariants(s).join('\n')).toContain(message);
  });

  it('detects a missing hero', () => {
    const s = blank();
    get(s, 0).kind = 'card';
    expect(checkInvariants(s).join()).toContain('hero missing');
  });
});

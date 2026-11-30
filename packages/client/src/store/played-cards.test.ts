import type { GameEvent } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { playedCards } from './played-cards.ts';

const ev = (seq: number, body: Record<string, unknown>) => ({ seq, ...body }) as GameEvent;

const EVENTS = [
  ev(0, { type: 'TurnStarted', player: 0, turn: 1 }),
  ev(1, { type: 'CardPlayed', player: 0, uid: 5, cardId: 'raider' }),
  ev(2, { type: 'CardPlayed', player: 1, uid: 9, cardId: null, faceDown: true }),
  ev(3, { type: 'TrapTriggered', player: 1, trapUid: 9, cardId: 'caltrops' }),
  ev(4, { type: 'CardPlayed', player: 0, uid: 5, cardId: 'raider' }),
];

describe('playedCards', () => {
  it('lists the cards of both sides, newest first, also one that is played again', () => {
    expect(playedCards(EVENTS, 4).map((c) => [c.seq, c.player])).toEqual([
      [4, 0],
      [2, 1],
      [1, 0],
    ]);
  });

  it('leaves out what the board has not shown yet', () => {
    expect(playedCards(EVENTS, 0)).toEqual([]);
    expect(playedCards(EVENTS, 1).map((c) => c.seq)).toEqual([1]);
  });

  it('names a hidden Trap only once it has triggered', () => {
    expect(playedCards(EVENTS, 2)[0]?.cardId).toBeNull();
    expect(playedCards(EVENTS, 3)[0]?.cardId).toBe('caltrops');
  });
});

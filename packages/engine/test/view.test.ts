import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/apply-action.ts';
import { filterEventsFor, getPlayerView, getResult } from '../src/view.ts';
import { act, newGame, started } from './helpers.ts';

describe('player view (rules §13)', () => {
  it('shows only the viewer hand and counts for the rest', () => {
    const s = started(3);
    const view = getPlayerView(s, 0);
    expect(view.hand.map((e) => e.uid)).toEqual(s.players[0].hand);
    expect(view.players[1].handCount).toBe(s.players[1].hand.length);
    expect(view.players[0].deckCount).toBe(s.players[0].deck.length);
  });

  it('never contains opponent hand card ids, deck order or the generator state', () => {
    const s = started(3);
    const view = getPlayerView(s, 0);
    const text = JSON.stringify(view);
    for (const uid of [...s.players[1].hand, ...s.players[1].deck, ...s.players[0].deck]) {
      expect(text).not.toContain(`"uid":${uid},`);
    }
    expect(view).not.toHaveProperty('rng');
    expect(view).not.toHaveProperty('seed');
    expect(view).not.toHaveProperty('cards');
  });

  it('getResult reports the game result', () => {
    expect(getResult(started())).toEqual({ status: 'ongoing' });
    const r = applyAction(started(), { type: 'Concede', player: 0 });
    if (r.ok) expect(getResult(r.state)).toEqual({ status: 'win', winner: 1 });
  });
});

describe('filterEventsFor', () => {
  it('hides the card id of opponent draws and their mulligan choices', () => {
    const s = newGame(4, 0);
    const r = act(s, { type: 'Mulligan', player: 0, uids: s.players[0].hand.slice(0, 2) });
    const forOpponent = filterEventsFor(r.events, 1);
    for (const e of forOpponent) {
      if (e.type === 'CardDrawn') expect(e.cardId).toBeNull();
      if (e.type === 'MulliganDone') {
        expect(e.replacedUids).toEqual([]);
        expect(e.count).toBe(2);
      }
    }
    const forOwner = filterEventsFor(r.events, 0);
    expect(
      forOwner
        .filter((e) => e.type === 'CardDrawn')
        .every((e) => e.type === 'CardDrawn' && e.cardId),
    ).toBe(true);
  });

  it('hides the seed from both players (it would reveal both deck orders)', () => {
    let s = newGame(1234, 0);
    s = act(s, { type: 'Mulligan', player: 0, uids: [] }).state;
    const r = act(s, { type: 'Mulligan', player: 1, uids: [] });
    expect(r.events.find((e) => e.type === 'GameStarted')).toMatchObject({ seed: 1234 });
    for (const viewer of [0, 1] as const) {
      const started = filterEventsFor(r.events, viewer).find((e) => e.type === 'GameStarted');
      expect(started).toMatchObject({ seed: null, firstPlayer: 0 });
    }
  });

  it('keeps burned cards visible to both players', () => {
    const events = [
      { seq: 1, type: 'CardBurned' as const, player: 0 as const, uid: 5, cardId: 'bolt' },
    ];
    expect(filterEventsFor(events, 1)).toEqual(events);
  });
});

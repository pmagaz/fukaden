import type { CardDefinition } from '../src/types.ts';
import { describe, expect, it } from 'vitest';
import { createGame } from '../src/create-game.ts';
import { deserialize, hashState, serialize } from '../src/state.ts';
import { act, CARDS, get, hero, newGame, STARTER, started, types } from './helpers.ts';

describe('createGame (rules §3 steps 1–4)', () => {
  it('creates 30-health heroes and 30-card decks', () => {
    const s = newGame(1, 0);
    for (const p of [0, 1] as const) {
      expect(hero(s, p).health).toBe(30);
      expect(hero(s, p).maxHealth).toBe(30);
      expect(s.players[p].deck.length + s.players[p].hand.length).toBe(30);
    }
    expect(s.phase).toBe('mulligan');
  });

  it('deals 3 cards to the first player and 4 to the second', () => {
    expect(newGame(1, 0).players.map((p) => p.hand.length)).toEqual([3, 4]);
    expect(newGame(1, 1).players.map((p) => p.hand.length)).toEqual([4, 3]);
  });

  it('assigns uids: heroes, then seat 0 deck, then seat 1 deck', () => {
    const s = newGame(1, 0);
    expect(s.players[0].heroUid).toBe(0);
    expect(s.players[1].heroUid).toBe(1);
    const seat0 = s.entities.filter((e) => e.kind === 'card' && e.owner === 0).map((e) => e.uid);
    const seat1 = s.entities.filter((e) => e.kind === 'card' && e.owner === 1).map((e) => e.uid);
    expect(seat0).toEqual(Array.from({ length: 30 }, (_, i) => i + 2));
    expect(seat1).toEqual(Array.from({ length: 30 }, (_, i) => i + 32));
  });

  it('shuffles decks by seed', () => {
    const order = (seed: number) => newGame(seed, 0).entities.map((e) => e.cardId);
    expect(order(1)).toEqual(order(1));
    expect(order(1)).not.toEqual(order(2));
  });

  it('picks the first player from the seed when not forced', () => {
    const firsts = new Set<number>();
    for (let seed = 0; seed < 20; seed++) {
      const r = createGame({ seed, decks: [STARTER, STARTER], cards: CARDS });
      if (r.ok) firsts.add(r.state.firstPlayer);
    }
    expect(firsts).toEqual(new Set([0, 1]));
  });

  it('rejects invalid decks and seeds with errors, without throwing', () => {
    const r = createGame({ seed: 1.5, decks: [['recruit'], STARTER], cards: CARDS });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.join()).toContain('deck 0');
      expect(r.errors.join()).toContain('seed must be an integer');
    }
  });

  it('rejects card data without The Coin', () => {
    const r = createGame({
      seed: 1,
      decks: [STARTER, STARTER],
      cards: CARDS.filter((c) => c.id !== 'the_coin'),
    });
    expect(r.ok).toBe(false);
  });
});

describe('mulligan and The Coin (rules §3 steps 5–8)', () => {
  it('replaced cards never come straight back', () => {
    for (let seed = 0; seed < 50; seed++) {
      const s = newGame(seed, 0);
      const hand = [...s.players[1].hand];
      const r = act(s, { type: 'Mulligan', player: 1, uids: hand });
      const after = r.state.players[1].hand;
      expect(after).toHaveLength(4);
      for (const uid of hand) expect(after).not.toContain(uid);
      expect(r.state.players[1].deck).toHaveLength(26);
      for (const uid of hand) expect(r.state.players[1].deck).toContain(uid);
    }
  });

  it('keeps unreplaced cards and their slots', () => {
    const s = newGame(3, 0);
    const [a, b, c] = s.players[0].hand;
    const r = act(s, { type: 'Mulligan', player: 0, uids: [b as number] });
    const hand = r.state.players[0].hand;
    expect(hand[0]).toBe(a);
    expect(hand[2]).toBe(c);
    expect(hand[1]).not.toBe(b);
  });

  it('waits for both players, then gives The Coin to the second player and starts turn 1', () => {
    let s = newGame(1, 0);
    s = act(s, { type: 'Mulligan', player: 1, uids: [] }).state;
    expect(s.phase).toBe('mulligan');
    const r = act(s, { type: 'Mulligan', player: 0, uids: [] });
    expect(r.state.phase).toBe('playing');
    expect(types(r.events)).toEqual([
      'MulliganDone',
      'GameStarted',
      'CardGenerated',
      'TurnStarted',
      'SpiritChanged',
      'CardDrawn',
    ]);
    const coin = r.state.players[1].hand.at(-1) as number;
    expect(get(r.state, coin).cardId).toBe('the_coin');
    expect(r.state.players[1].hand).toHaveLength(5);
    expect(r.state.players[0].hand).toHaveLength(4);
    expect(r.state.turn).toBe(1);
    expect(r.state.activePlayer).toBe(0);
    expect(r.state.players[0].maxSpirit).toBe(1);
  });

  it('reports the replaced count', () => {
    const s = newGame(1, 0);
    const r = act(s, { type: 'Mulligan', player: 0, uids: s.players[0].hand.slice(0, 2) });
    expect(r.events[r.events.length - 1]).toMatchObject({ type: 'MulliganDone', count: 2 });
  });
});

describe('serialization', () => {
  it('serialize → deserialize keeps the same hash', () => {
    const s = started(7);
    const back = deserialize(serialize(s));
    expect(back.ok).toBe(true);
    if (back.ok) expect(hashState(back.state)).toBe(hashState(s));
  });

  it('hash changes when the state changes', () => {
    const s = started(7);
    const r = act(s, { type: 'EndTurn', player: 0 });
    expect(hashState(r.state)).not.toBe(hashState(s));
  });

  it('hash ignores card definitions, so adding a card keeps replays valid', () => {
    const s = started(7);
    const extra = {
      ...s.cards,
      extra_card: { ...(s.cards['raider'] as CardDefinition), id: 'extra_card' },
    };
    expect(hashState({ ...s, cards: extra })).toBe(hashState(s));
  });

  it('rejects garbage without throwing', () => {
    expect(deserialize('{').ok).toBe(false);
    expect(deserialize('42').ok).toBe(false);
  });
});

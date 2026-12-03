import { createGame, applyAction, hashState } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { loadGameData } from './game-data.ts';
import { Match } from './match.ts';

const data = loadGameData();
const setup = {
  matchId: 'm1',
  seed: 42,
  classes: ['ninja', 'ronin'] as ['ninja', 'ronin'],
  startedAt: 1,
};

describe('Match', () => {
  it('starts in the mulligan with each class deck', () => {
    const m = new Match(data, setup);
    expect(m.phase).toBe('mulligan');
    expect(m.decks[0]).toEqual(data.deckFor('ninja'));
    expect(m.decks[1]).toEqual(data.deckFor('ronin'));
    expect(m.timerKey()).toBe('mulligan');
  });

  it('only lets a seat act for itself', () => {
    const m = new Match(data, setup);
    const r = m.apply(0, { type: 'Mulligan', player: 1, uids: [] });
    expect(r).toMatchObject({ ok: false, error: { code: 'NOT_YOUR_TURN' } });
    expect(m.actionCount).toBe(0);
  });

  it('returns engine errors without changing anything', () => {
    const m = new Match(data, setup);
    const r = m.apply(0, { type: 'EndTurn', player: 0 });
    expect(r.ok).toBe(false);
    expect(m.actionCount).toBe(0);
  });

  it('times out the mulligan for whoever has not chosen, then the active turn', () => {
    const m = new Match(data, setup);
    expect(m.apply(0, { type: 'Mulligan', player: 0, uids: [] }).ok).toBe(true);
    expect(m.timeoutActions()).toEqual([{ type: 'Mulligan', player: 1, uids: [] }]);
    expect(m.apply(1, { type: 'Mulligan', player: 1, uids: [] }).ok).toBe(true);
    expect(m.phase).toBe('playing');
    expect(m.timeoutActions()).toEqual([{ type: 'EndTurn', player: m.activePlayer }]);
    const key = m.timerKey();
    expect(m.apply(m.activePlayer, { type: 'EndTurn', player: m.activePlayer }).ok).toBe(true);
    expect(m.timerKey()).not.toBe(key);
  });

  it('gives each seat only its own view and legal actions', () => {
    const m = new Match(data, setup);
    expect(m.viewFor(0).viewer).toBe(0);
    expect(m.viewFor(1).hand.every((e) => e.owner === 1)).toBe(true);
    expect(m.legalFor(1).every((a) => a.player === 1)).toBe(true);
  });

  it('snapshots replay to the same state', () => {
    const m = new Match(data, setup);
    m.apply(0, { type: 'Mulligan', player: 0, uids: [] });
    m.apply(1, { type: 'Mulligan', player: 1, uids: [] });
    m.apply(m.activePlayer, { type: 'Concede', player: m.activePlayer });
    expect(m.isOver).toBe(true);
    const snap = m.snapshot(5);
    expect(snap).toMatchObject({
      matchId: 'm1',
      seed: 42,
      updatedAt: 5,
      result: { status: 'win' },
    });
    const created = createGame({
      seed: snap.seed,
      decks: snap.decks,
      cards: data.cards,
      classes: snap.classes,
      classDefinitions: data.classes,
      heroPowers: data.heroPowers,
    });
    if (!created.ok) throw new Error('createGame failed');
    let state = created.state;
    for (const a of snap.actions) {
      const r = applyAction(state, a);
      if (!r.ok) throw new Error(r.error.code);
      state = r.state;
    }
    expect(hashState(state)).toBe(hashState(m.stateForTests));
  });
});

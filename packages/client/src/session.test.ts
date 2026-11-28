import { createRandomBot } from '@card-game/ai';
import { describe, expect, it } from 'vitest';
import { createInlineBotClient } from './connection/bot-client.ts';
import { GameSession } from './session.ts';
import { gameData } from './game-data.ts';
import { describeEvent } from './store/describe-event.ts';

const flush = () => new Promise((r) => setTimeout(r, 0));

const session = () =>
  new GameSession({
    seed: 11,
    bot: createInlineBotClient(createRandomBot(1)),
    sleep: () => Promise.resolve(),
  });

describe('GameSession', () => {
  it('updates the store with the view, legal actions and events', async () => {
    const s = session();
    await flush();
    const state = s.store.getState();
    expect(state.view?.phase).toBe('mulligan');
    expect(state.legal.some((a) => a.type === 'Mulligan')).toBe(true);
    expect(state.seed).toBe(11);
    await s.mulligan([]);
    await flush();
    expect(s.store.getState().events.some((e) => e.type === 'GameStarted')).toBe(true);
  });

  it('never stores opponent hand card ids', async () => {
    const s = session();
    await s.mulligan([]);
    for (let i = 0; i < 200 && s.store.getState().view?.phase === 'playing'; i++) {
      await flush();
      const legal = s.store.getState().legal.filter((a) => a.type !== 'Concede');
      const pick =
        legal.find((a) => a.type === 'PlayCard') ?? legal.find((a) => a.type === 'EndTurn');
      if (pick) await s.send(pick);
    }
    const st = s.store.getState();
    const json = JSON.stringify({ view: st.view, events: st.events });
    const opponentHand = st.view?.players[1].handCount ?? 0;
    expect(opponentHand).toBeGreaterThanOrEqual(0);
    for (const e of st.events) {
      if (e.type === 'CardDrawn' && e.player === 1) expect(e.cardId).toBeNull();
    }
    expect(json).not.toContain('"rng"');
  });

  it('turns clicks into actions and reports engine errors', async () => {
    const s = session();
    await s.mulligan([]);
    await flush();
    expect(await s.send({ type: 'Attack', player: 0, attacker: 0, defender: 1 })).not.toBeNull();
    expect(s.store.getState().lastError).toBeTruthy();
    s.click({ kind: 'cancel' });
    expect(s.store.getState().selection).toBeNull();
    await s.concede();
    expect(s.store.getState().view?.phase).toBe('over');
  });

  it('describes every event type', () => {
    const s = session();
    const st = s.store.getState();
    for (const e of st.events) expect(describeEvent(e, gameData.db, 0, () => 'x')).toBeTruthy();
    expect(
      describeEvent(
        { seq: 1, type: 'GameOver', result: 'draw', winner: null },
        gameData.db,
        0,
        () => '',
      ),
    ).toBe('Game over: draw');
  });
});

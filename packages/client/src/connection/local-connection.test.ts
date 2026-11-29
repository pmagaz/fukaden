import { createRandomBot } from '@card-game/ai';
import type { Action, GameEvent, PlayerView } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { gameData } from '../game-data.ts';
import { createInlineBotClient } from './bot-client.ts';
import { LocalConnection } from './local-connection.ts';

function connection(seed = 1) {
  const conn = new LocalConnection({
    cards: gameData.cards,
    decks: [gameData.starter, gameData.starter],
    bot: createInlineBotClient(createRandomBot(seed)),
    sleep: () => Promise.resolve(),
  });
  const views: PlayerView[] = [];
  const events: GameEvent[] = [];
  conn.onView((v) => views.push(v));
  conn.onEvents((e) => events.push(...e));
  return { conn, views, events };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

/** Plays the human side with the first non-concede legal action until the game ends. */
async function playOut(conn: LocalConnection, views: PlayerView[]) {
  for (let i = 0; i < 2000; i++) {
    await flush();
    const view = views.at(-1);
    if (!view || view.phase === 'over') return view;
    const legal = conn.legalActions().filter((a) => a.type !== 'Concede');
    const choice =
      legal.find((a) => a.type === 'Attack') ??
      legal.find((a) => a.type === 'Mulligan') ??
      legal.at(-1);
    if (choice) expect(await conn.send(choice)).toBeNull();
  }
  return views.at(-1);
}

describe('LocalConnection', () => {
  it('starts a game and lets the bot mulligan', async () => {
    const { conn, views } = connection();
    conn.start({ seed: 42 });
    await flush();
    const view = views.at(-1);
    expect(view?.phase).toBe('mulligan');
    expect(view?.players[1].mulliganDone).toBe(true);
    expect(conn.legalActions().some((a) => a.type === 'Mulligan')).toBe(true);
  });

  it('ends the turn of a bot that takes too long', async () => {
    const random = createRandomBot(1);
    const conn = new LocalConnection({
      cards: gameData.cards,
      decks: [gameData.starter, gameData.starter],
      bot: createInlineBotClient({
        ...random,
        chooseMulligan: (v, l) => random.chooseMulligan(v, l),
        // Would never end its turn by itself: it only looks at the clock.
        chooseAction: (_v, l) => {
          const until = performance.now() + 5;
          while (performance.now() < until);
          return l.find((a) => a.type !== 'Concede' && a.type !== 'EndTurn') ?? (l[0] as Action);
        },
      }),
      turnMs: 1,
      sleep: () => Promise.resolve(),
    });
    const ended: number[] = [];
    conn.onEvents((events) => {
      for (const e of events) if (e.type === 'TurnEnded') ended.push(e.player);
    });
    conn.start({ seed: 7 });
    await flush();
    await conn.send({ type: 'Mulligan', player: 0, uids: [] });
    for (let i = 0; i < 6; i++) {
      await flush();
      await conn.send({ type: 'EndTurn', player: 0 });
    }
    expect(ended.filter((p) => p === 1).length).toBeGreaterThan(0);
    conn.dispose();
  });

  it('plays a whole game against the bot', async () => {
    const { conn, views, events } = connection(3);
    conn.start({ seed: 7 });
    const last = await playOut(conn, views);
    expect(last?.phase).toBe('over');
    expect(events.at(-1)?.type).toBe('GameOver');
    expect(conn.exportLog().actions.length).toBeGreaterThan(10);
  });

  it('never exposes the full state or the opponent hand', async () => {
    const { conn, views, events } = connection(5);
    conn.start({ seed: 9 });
    await playOut(conn, views);
    for (const v of views) {
      expect(v).not.toHaveProperty('rng');
      expect(v).not.toHaveProperty('entities');
      expect(v.hand.every((e) => e.owner === 0)).toBe(true);
    }
    for (const e of events) {
      if (e.type === 'CardDrawn' && e.player === 1) expect(e.cardId).toBeNull();
    }
    expect(Object.keys(conn)).not.toContain('state');
  });

  it('rejects actions for the other seat and illegal actions', async () => {
    const { conn } = connection();
    conn.start({ seed: 1 });
    await flush();
    expect(await conn.send({ type: 'EndTurn', player: 1 })).toMatchObject({
      code: 'NOT_YOUR_TURN',
    });
    expect(await conn.send({ type: 'EndTurn', player: 0 })).toMatchObject({ code: 'WRONG_PHASE' });
  });

  it('stops after dispose', async () => {
    const { conn } = connection();
    conn.start({ seed: 1 });
    conn.dispose();
    expect(await conn.send({ type: 'Concede', player: 0 })).toMatchObject({ code: 'GAME_OVER' });
  });
});

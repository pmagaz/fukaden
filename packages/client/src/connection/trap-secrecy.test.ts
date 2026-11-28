import { createNormalBot, createRandomBot } from '@card-game/ai';
import type { ClassId, GameEvent, PlayerId, PlayerView } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { gameData } from '../game-data.ts';
import type { BotClient } from './bot-client.ts';
import { createInlineBotClient } from './bot-client.ts';
import { LocalConnection } from './local-connection.ts';

const flush = () => new Promise((r) => setTimeout(r, 0));
const TRAPS = gameData.cards.filter((c) => c.type === 'trap').map((c) => c.id);

/** Plays one game; returns everything each seat was sent (the bot's part is the worker input). */
async function record(seed: number, classes: [ClassId, ClassId]) {
  const inner = createInlineBotClient(createNormalBot(gameData.cards, seed, gameData.heroPowers));
  const botViews: PlayerView[] = [];
  const bot: BotClient = {
    ...inner,
    chooseMulligan: (view, legal) => {
      botViews.push(view);
      return inner.chooseMulligan(view, legal);
    },
    chooseAction: (view, legal) => {
      botViews.push(view);
      return inner.chooseAction(view, legal);
    },
  };
  const conn = new LocalConnection({
    cards: gameData.cards,
    decks: [gameData.classDecks[classes[0]], gameData.classDecks[classes[1]]],
    classes,
    classDefinitions: gameData.classes,
    heroPowers: gameData.heroPowers,
    bot,
    sleep: () => Promise.resolve(),
  });
  const views: PlayerView[] = [];
  const events: GameEvent[] = [];
  conn.onView((v) => views.push(v));
  conn.onEvents((e) => events.push(...e));
  conn.start({ seed });
  const human = createRandomBot(seed);
  for (let i = 0; i < 3000; i++) {
    await flush();
    const view = views.at(-1);
    if (!view || view.phase === 'over') break;
    const legal = conn.legalActions().filter((a) => a.type !== 'Concede');
    if (!legal.length) continue;
    const pick =
      view.phase === 'mulligan'
        ? legal.find((a) => a.type === 'Mulligan')
        : human.chooseAction(view, legal);
    if (pick) expect(await conn.send(pick)).toBeNull();
  }
  return { views, botViews, events };
}

/** Every hidden Trap of `owner` in these views must be nameless. */
function checkHidden(views: PlayerView[], owner: PlayerId): number {
  let seen = 0;
  for (const v of views) {
    for (const t of v.players[owner].traps) {
      seen += 1;
      expect(t.cardId).toBeNull();
    }
    // Nothing else in the view may name a Trap card that has not been revealed.
    const revealed = new Set(
      v.players[owner].graveyard.filter((e) => !e.faceDown).map((e) => e.cardId),
    );
    const { players } = v;
    const json = JSON.stringify(players[owner]);
    for (const id of TRAPS) if (!revealed.has(id)) expect(json).not.toContain(`"${id}"`);
  }
  return seen;
}

describe('Trap secrecy', () => {
  it('never reaches the opponent in views, events or the bot worker input', async () => {
    let seenByHuman = 0;
    let seenByBot = 0;
    let attached = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const a = await record(seed, ['archer', 'ninja']);
      seenByHuman += checkHidden(a.views, 1);
      for (const e of a.events) {
        if (e.type === 'TrapAttached' && e.player === 1) {
          attached += 1;
          expect(e.cardId).toBeNull();
        }
        if (e.type === 'CardPlayed' && e.player === 1 && e.faceDown) expect(e.cardId).toBeNull();
      }
      const b = await record(seed, ['ninja', 'ronin']);
      seenByBot += checkHidden(b.botViews, 0);
    }
    // The games really contained hidden Traps, so the checks above mean something.
    expect(attached).toBeGreaterThan(3);
    expect(seenByHuman).toBeGreaterThan(10);
    expect(seenByBot).toBeGreaterThan(10);
  });
});

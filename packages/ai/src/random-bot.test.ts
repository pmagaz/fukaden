import { rawCards, rawStarterDeck } from '@card-game/cards';
import {
  applyAction,
  createGame,
  getLegalActions,
  getPlayerView,
  parseCardDefinitions,
  parseDeck,
  buildCardDb,
  type GameState,
} from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { createRandomBot, RANDOM_BOT_ACTION_CAP } from './random-bot.ts';

function game(seed: number): GameState {
  const cards = parseCardDefinitions(rawCards);
  if (!cards.ok) throw new Error('cards');
  const deck = parseDeck(rawStarterDeck, buildCardDb(cards.value));
  if (!deck.ok) throw new Error('deck');
  const r = createGame({ seed, decks: [deck.value.cards, deck.value.cards], cards: cards.value });
  if (!r.ok) throw new Error('game');
  return r.state;
}

describe('random bot', () => {
  it('picks a legal mulligan', () => {
    const s = game(1);
    const legal = getLegalActions(s, 0);
    const choice = createRandomBot(1).chooseMulligan(getPlayerView(s, 0), legal);
    expect(choice.type).toBe('Mulligan');
    expect(legal).toContainEqual(choice);
  });

  it('only ever picks legal actions and never concedes', () => {
    let s = game(2);
    const bots = [createRandomBot(1), createRandomBot(2)];
    for (const p of [0, 1] as const) {
      const r = applyAction(s, bots[p]?.chooseMulligan(getPlayerView(s, p), getLegalActions(s, p)));
      if (r.ok) s = r.state;
    }
    for (let i = 0; i < 300 && s.phase === 'playing'; i++) {
      const p = s.activePlayer;
      const legal = getLegalActions(s, p);
      const choice = bots[p]?.chooseAction(getPlayerView(s, p), legal);
      expect(choice?.type).not.toBe('Concede');
      const r = applyAction(s, choice);
      expect(r.ok).toBe(true);
      if (r.ok) s = r.state;
    }
  });

  it('ends the turn after the action cap', () => {
    const s = game(3);
    const bot = createRandomBot(1);
    const view = getPlayerView(s, 0);
    const legal = [
      { type: 'HeroPower' as const, player: 0 as const, target: 1 },
      { type: 'EndTurn' as const, player: 0 as const },
    ];
    const picks = Array.from({ length: RANDOM_BOT_ACTION_CAP + 1 }, () =>
      bot.chooseAction(view, legal),
    );
    expect(picks.slice(0, RANDOM_BOT_ACTION_CAP).every((a) => a.type === 'HeroPower')).toBe(true);
    expect(picks.at(-1)?.type).toBe('EndTurn');
  });
});

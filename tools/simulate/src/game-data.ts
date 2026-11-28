import { rawCards, rawStarterDeck, rawWave2TestDeck } from '@card-game/cards';
import {
  buildCardDb,
  parseCardDefinitions,
  parseDeck,
  type CardDefinition,
} from '@card-game/engine';

export interface GameData {
  cards: CardDefinition[];
  starter: string[];
}

export const DECKS: Record<string, unknown> = {
  starter: rawStarterDeck,
  wave2: rawWave2TestDeck,
};

export function loadGameData(deckName = 'starter'): GameData {
  const cards = parseCardDefinitions(rawCards);
  if (!cards.ok) throw new Error(`invalid card data:\n${cards.errors.join('\n')}`);
  const deck = parseDeck(DECKS[deckName], buildCardDb(cards.value));
  if (!deck.ok) throw new Error(`invalid deck "${deckName}":\n${deck.errors.join('\n')}`);
  return { cards: cards.value, starter: deck.value.cards };
}

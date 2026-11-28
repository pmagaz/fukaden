import { rawCards, rawStarterDeck } from '@card-game/cards';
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

export function loadGameData(): GameData {
  const cards = parseCardDefinitions(rawCards);
  if (!cards.ok) throw new Error(`invalid card data:\n${cards.errors.join('\n')}`);
  const deck = parseDeck(rawStarterDeck, buildCardDb(cards.value));
  if (!deck.ok) throw new Error(`invalid starter deck:\n${deck.errors.join('\n')}`);
  return { cards: cards.value, starter: deck.value.cards };
}

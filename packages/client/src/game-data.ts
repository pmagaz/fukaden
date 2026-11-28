import { rawCards, rawStarterDeck } from '@card-game/cards';
import {
  buildCardDb,
  parseCardDefinitions,
  parseDeck,
  type CardDb,
  type CardDefinition,
} from '@card-game/engine';

export interface GameData {
  cards: CardDefinition[];
  db: CardDb;
  starter: string[];
}

function load(): GameData {
  const cards = parseCardDefinitions(rawCards);
  if (!cards.ok) throw new Error(`Invalid card data:\n${cards.errors.join('\n')}`);
  const db = buildCardDb(cards.value);
  const deck = parseDeck(rawStarterDeck, db);
  if (!deck.ok) throw new Error(`Invalid starter deck:\n${deck.errors.join('\n')}`);
  return { cards: cards.value, db, starter: deck.value.cards };
}

/** Card definitions are public data (they are printed on the cards), unlike deck contents. */
export const gameData: GameData = load();

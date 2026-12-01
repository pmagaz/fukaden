import {
  rawBosses,
  rawCards,
  rawClassDecks,
  rawClasses,
  rawHeroPowers,
  rawStarterDeck,
  rawWave2TestDeck,
} from '@card-game/cards';
import {
  buildCardDb,
  CLASS_IDS,
  parseBossDefinitions,
  parseCardDefinitions,
  parseClassDefinitions,
  parseDeck,
  parseHeroPowers,
  type BossDefinition,
  type CardDefinition,
  type ClassDefinition,
  type ClassId,
  type HeroPowerDefinition,
} from '@card-game/engine';

export interface GameData {
  cards: CardDefinition[];
  starter: string[];
  heroPowers: HeroPowerDefinition[];
  classDefinitions: ClassDefinition[];
  classDecks: Record<ClassId, string[]>;
  bosses: BossDefinition[];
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
  const powers = parseHeroPowers(rawHeroPowers);
  if (!powers.ok) throw new Error(`invalid hero powers:\n${powers.errors.join('\n')}`);
  const classes = parseClassDefinitions(rawClasses, powers.value);
  if (!classes.ok) throw new Error(`invalid classes:\n${classes.errors.join('\n')}`);
  const db = buildCardDb(cards.value);
  const classDecks = {} as Record<ClassId, string[]>;
  for (const id of CLASS_IDS) {
    const d = parseDeck(rawClassDecks[id], db);
    if (!d.ok) throw new Error(`invalid ${id} deck:\n${d.errors.join('\n')}`);
    classDecks[id] = d.value.cards;
  }
  const bosses = parseBossDefinitions(rawBosses, powers.value, db);
  if (!bosses.ok) throw new Error(`invalid bosses:\n${bosses.errors.join('\n')}`);
  return {
    cards: cards.value,
    starter: deck.value.cards,
    heroPowers: powers.value,
    classDefinitions: classes.value,
    classDecks,
    bosses: bosses.value,
  };
}

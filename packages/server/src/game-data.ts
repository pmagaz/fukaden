import {
  rawCards,
  rawClassDecks,
  rawClasses,
  rawHeroPowers,
  rawStarterDeck,
} from '@card-game/cards';
import {
  buildCardDb,
  CLASS_IDS,
  parseCardDefinitions,
  parseClassDefinitions,
  parseDeck,
  parseHeroPowers,
  type CardDefinition,
  type ClassDefinition,
  type ClassId,
  type HeroPowerDefinition,
} from '@card-game/engine';

/** Validated card data the server builds games from. */
export interface ServerGameData {
  cards: CardDefinition[];
  heroPowers: HeroPowerDefinition[];
  classes: ClassDefinition[];
  /** Deck for a seat: its class's starter deck, or the classless one. */
  deckFor(classId: ClassId | null): string[];
}

/** Loads and validates the card package. Throws on bad data, so the server never starts with it. */
export function loadGameData(): ServerGameData {
  const cards = parseCardDefinitions(rawCards);
  if (!cards.ok) throw new Error(`Invalid card data:\n${cards.errors.join('\n')}`);
  const db = buildCardDb(cards.value);
  const starter = parseDeck(rawStarterDeck, db);
  if (!starter.ok) throw new Error(`Invalid starter deck:\n${starter.errors.join('\n')}`);
  const powers = parseHeroPowers(rawHeroPowers);
  if (!powers.ok) throw new Error(`Invalid hero powers:\n${powers.errors.join('\n')}`);
  const classes = parseClassDefinitions(rawClasses, powers.value);
  if (!classes.ok) throw new Error(`Invalid classes:\n${classes.errors.join('\n')}`);
  const classDecks = {} as Record<ClassId, string[]>;
  for (const id of CLASS_IDS) {
    const d = parseDeck(rawClassDecks[id], db);
    if (!d.ok) throw new Error(`Invalid ${id} deck:\n${d.errors.join('\n')}`);
    classDecks[id] = d.value.cards;
  }
  const starterCards = starter.value.cards;
  return {
    cards: cards.value,
    heroPowers: powers.value,
    classes: classes.value,
    deckFor: (classId) => [...(classId ? classDecks[classId] : starterCards)],
  };
}

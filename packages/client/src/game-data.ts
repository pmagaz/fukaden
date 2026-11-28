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
  JAB,
  parseCardDefinitions,
  parseClassDefinitions,
  parseDeck,
  parseHeroPowers,
  type CardDb,
  type CardDefinition,
  type ClassDefinition,
  type ClassId,
  type HeroPowerDefinition,
} from '@card-game/engine';

export interface GameData {
  cards: CardDefinition[];
  db: CardDb;
  /** Classless starter deck. */
  starter: string[];
  heroPowers: HeroPowerDefinition[];
  /** Hero powers by id, Jab included. */
  powerDb: Readonly<Record<string, HeroPowerDefinition>>;
  classes: ClassDefinition[];
  classDecks: Record<ClassId, string[]>;
}

function load(): GameData {
  const cards = parseCardDefinitions(rawCards);
  if (!cards.ok) throw new Error(`Invalid card data:\n${cards.errors.join('\n')}`);
  const db = buildCardDb(cards.value);
  const deck = parseDeck(rawStarterDeck, db);
  if (!deck.ok) throw new Error(`Invalid starter deck:\n${deck.errors.join('\n')}`);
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
  return {
    cards: cards.value,
    db,
    starter: deck.value.cards,
    heroPowers: powers.value,
    powerDb: Object.fromEntries([JAB, ...powers.value].map((p) => [p.id, p])),
    classes: classes.value,
    classDecks,
  };
}

/** Card definitions are public data (they are printed on the cards), unlike deck contents. */
export const gameData: GameData = load();

export const className = (id: ClassId | null): string | null =>
  gameData.classes.find((c) => c.id === id)?.name ?? null;

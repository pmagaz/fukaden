import {
  rawBosses,
  rawCards,
  rawClassDecks,
  rawClasses,
  rawHeroPowers,
  rawStarterDeck,
} from '@card-game/cards';
import {
  BOSS_IDS,
  buildCardDb,
  CLASS_IDS,
  JAB,
  parseBossDefinitions,
  parseCardDefinitions,
  parseClassDefinitions,
  parseDeck,
  parseHeroPowers,
  type BossDefinition,
  type BossId,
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
  bosses: BossDefinition[];
}

/** Whoever has a portrait and a hero power of their own. */
export type HeroId = ClassId | BossId;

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
  const bosses = parseBossDefinitions(rawBosses, powers.value, db);
  if (!bosses.ok) throw new Error(`Invalid bosses:\n${bosses.errors.join('\n')}`);
  return {
    cards: cards.value,
    db,
    starter: deck.value.cards,
    heroPowers: powers.value,
    powerDb: Object.fromEntries([JAB, ...powers.value].map((p) => [p.id, p])),
    classes: classes.value,
    classDecks,
    bosses: bosses.value,
  };
}

/** Card definitions are public data (they are printed on the cards), unlike deck contents. */
export const gameData: GameData = load();

export const className = (id: ClassId | null): string | null =>
  gameData.classes.find((c) => c.id === id)?.name ?? null;

export const bossOf = (id: BossId | null): BossDefinition | null =>
  gameData.bosses.find((b) => b.id === id) ?? null;

/** "Hakuro, the Old Fox" */
export const bossFullName = (boss: BossDefinition): string => `${boss.name}, ${boss.title}`;

/** The folder with a boss's pictures has its name. */
export const bossFolder = (id: BossId): string => bossOf(id)?.name.toLowerCase() ?? id;

export const isBoss = (id: HeroId): id is BossId => BOSS_IDS.some((b) => b === id);

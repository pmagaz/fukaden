import { buildCardDb, validateDeck } from './card-data.ts';
import {
  COIN_CARD_ID,
  HERO_HEALTH,
  JAB,
  STARTING_HAND_FIRST,
  STARTING_HAND_SECOND,
} from './constants.ts';
import { moveTo, newCardEntity } from './mechanics.ts';
import { nextInt, seedRng, shuffle } from './rng.ts';
import { otherPlayer } from './state.ts';
import type {
  CardDefinition,
  ClassDefinition,
  ClassId,
  Entity,
  GameState,
  HeroPowerDefinition,
  PlayerId,
  PlayerState,
} from './types.ts';

export interface CreateGameOptions {
  seed: number;
  /** Deck lists (card ids) for seat 0 and seat 1. */
  decks: readonly [readonly string[], readonly string[]];
  /** Card definitions; every deck card, The Coin and every summoned card must be present. */
  cards: readonly CardDefinition[];
  /** Overrides the seeded choice of first player (tests, tutorials). */
  firstPlayer?: PlayerId;
  /** Class per seat; `null` (the default) is the classless hero with Jab. */
  classes?: readonly [ClassId | null, ClassId | null];
  /** Needed when a seat has a class. */
  classDefinitions?: readonly ClassDefinition[];
  heroPowers?: readonly HeroPowerDefinition[];
}

export type CreateGameResult = { ok: true; state: GameState } | { ok: false; errors: string[] };

function newHero(uid: number, owner: PlayerId): Entity {
  return {
    uid,
    kind: 'hero',
    cardId: null,
    owner,
    zone: 'hero',
    attack: 0,
    health: HERO_HEALTH,
    maxHealth: HERO_HEALTH,
    keywords: [],
    spellDamage: 0,
    enchantments: [],
    attacksThisTurn: 0,
    summoningSick: false,
    enteredThisTurn: false,
    frozen: false,
    frozenAtTurnStart: false,
    silenced: false,
    playOrder: null,
    markedToDie: false,
    tempKeywords: [],
    trapUid: null,
    challengedBy: null,
    faceDown: false,
    reloading: false,
    reloadingAtTurnStart: false,
    noDamageWhileAttacking: false,
  };
}

function newPlayer(id: PlayerId, cls: ClassId | null, heroPowerId: string): PlayerState {
  return {
    id,
    heroUid: id,
    class: cls,
    heroPowerId,
    lastHeroVanishTurn: null,
    energy: 0,
    maxEnergy: 0,
    fatigue: 0,
    heroPowerUsed: false,
    mulliganDone: false,
    deck: [],
    hand: [],
    board: [],
    graveyard: [],
    traps: [],
  };
}

/**
 * Game setup up to the mulligan (rules §3 steps 1–4).
 *
 * uid order: the two heroes (0 and 1), then seat 0's deck, then seat 1's deck, then generated
 * cards. Each deck list is shuffled *before* its uids are assigned, so a uid never reveals which
 * card it is (rules §13).
 */
export function createGame(options: CreateGameOptions): CreateGameResult {
  const cards = buildCardDb(options.cards);
  const errors: string[] = [];
  const classes = options.classes ?? [null, null];
  const heroPowers: Record<string, HeroPowerDefinition> = { [JAB.id]: JAB };
  for (const power of options.heroPowers ?? []) heroPowers[power.id] = power;
  const powerOf = (cls: ClassId | null): string => {
    if (cls === null) return JAB.id;
    const power = options.classDefinitions?.find((c) => c.id === cls)?.heroPower;
    if (power === undefined) errors.push(`unknown class "${cls}"`);
    else if (!heroPowers[power]) errors.push(`class "${cls}": unknown hero power "${power}"`);
    return power ?? JAB.id;
  };
  const powers = [powerOf(classes[0]), powerOf(classes[1])] as const;
  options.decks.forEach((deck, i) => {
    for (const e of validateDeck(deck, cards, classes[i] ?? null)) errors.push(`deck ${i}: ${e}`);
  });
  if (!cards[COIN_CARD_ID]) errors.push(`card data is missing "${COIN_CARD_ID}"`);
  if (!Number.isInteger(options.seed)) errors.push('seed must be an integer');
  if (errors.length) return { ok: false, errors };

  const seed = options.seed >>> 0;
  const state: GameState = {
    seed,
    rng: seedRng(seed),
    phase: 'mulligan',
    turn: 0,
    activePlayer: 0,
    firstPlayer: 0,
    players: [newPlayer(0, classes[0], powers[0]), newPlayer(1, classes[1], powers[1])],
    entities: [newHero(0, 0), newHero(1, 1)],
    nextPlayOrder: 1,
    eventSeq: 0,
    result: { status: 'ongoing' },
    cards,
    heroPowers,
  };

  for (const seat of [0, 1] as const) {
    const list = [...options.decks[seat]];
    shuffle(state.rng, list);
    for (const cardId of list) {
      const e = newCardEntity(state, cardId, seat, 'deck');
      state.players[seat].deck.push(e.uid);
    }
  }

  const first = options.firstPlayer ?? (nextInt(state.rng, 2) as PlayerId);
  state.firstPlayer = first;
  state.activePlayer = first;

  const draw = (p: PlayerId, n: number) => {
    for (let i = 0; i < n; i++) {
      const uid = state.players[p].deck[0];
      if (uid === undefined) return;
      moveTo(state, state.entities[uid] as Entity, 'hand');
    }
  };
  draw(first, STARTING_HAND_FIRST);
  draw(otherPlayer(first), STARTING_HAND_SECOND);

  return { ok: true, state };
}

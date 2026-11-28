import { rawCards, rawClasses, rawHeroPowers, rawStarterDeck } from '@card-game/cards';
import { expect } from 'vitest';
import { applyAction } from '../src/apply-action.ts';
import {
  buildCardDb,
  parseCardDefinitions,
  parseClassDefinitions,
  parseDeck,
  parseHeroPowers,
} from '../src/card-data.ts';
import { createGame } from '../src/create-game.ts';
import { enterBoard, newCardEntity } from '../src/mechanics.ts';
import type {
  Action,
  CardDefinition,
  ClassId,
  Entity,
  EventType,
  GameEvent,
  GameState,
  PlayerId,
} from '../src/types.ts';

function load(): CardDefinition[] {
  const parsed = parseCardDefinitions(rawCards);
  if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
  return parsed.value;
}

/** Test-only cards for triggers and keywords that no MVP card uses yet. */
export const TEST_CARDS: CardDefinition[] = [
  {
    id: 'test_dawn_healer',
    name: 'Dawn Healer',
    type: 'minion',
    cost: 1,
    attack: 1,
    health: 3,
    keywords: [],
    text: 'At the start of your turn, restore 2 Health to your hero.',
    effects: [
      { trigger: 'start_of_turn', action: { type: 'heal', amount: 2 }, target: 'friendly_hero' },
    ],
    collectible: false,
    targeting: 'none',
  },
  {
    id: 'test_dusk_burner',
    name: 'Dusk Burner',
    type: 'minion',
    cost: 1,
    attack: 1,
    health: 3,
    keywords: [],
    text: 'At the end of your turn, deal 1 damage to all enemies.',
    effects: [
      { trigger: 'end_of_turn', action: { type: 'damage', amount: 1 }, target: 'all_enemies' },
    ],
    collectible: false,
    targeting: 'none',
  },
  {
    id: 'test_cataclysm',
    name: 'Cataclysm',
    type: 'spell',
    cost: 0,
    keywords: [],
    text: 'Deal 5 damage to both heroes.',
    effects: [
      { trigger: 'on_cast', action: { type: 'damage', amount: 5 }, target: 'friendly_hero' },
      { trigger: 'on_cast', action: { type: 'damage', amount: 5 }, target: 'enemy_hero' },
    ],
    collectible: false,
    targeting: 'none',
  },
];

export const CARDS: CardDefinition[] = [...load(), ...TEST_CARDS];
export const DB = buildCardDb(CARDS);

export const HERO_POWERS = (() => {
  const parsed = parseHeroPowers(rawHeroPowers);
  if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
  return parsed.value;
})();

export const CLASSES = (() => {
  const parsed = parseClassDefinitions(rawClasses, HERO_POWERS);
  if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
  return parsed.value;
})();

export const STARTER: string[] = (() => {
  const parsed = parseDeck(rawStarterDeck, DB);
  if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
  return parsed.value.cards;
})();

export function newGame(seed = 1, firstPlayer: PlayerId = 0): GameState {
  const r = createGame({ seed, decks: [STARTER, STARTER], cards: CARDS, firstPlayer });
  if (!r.ok) throw new Error(r.errors.join('\n'));
  return r.state;
}

export interface Step {
  state: GameState;
  events: GameEvent[];
}

export function act(state: GameState, action: Action): Step {
  const r = applyAction(state, action);
  if (!r.ok) throw new Error(`${action.type} failed: ${r.error.code} ${r.error.message}`);
  return { state: r.state, events: r.events };
}

/** A game after both players kept their hands: turn 1 of player 0, with player 0 going first. */
export function started(seed = 1): GameState {
  let s = newGame(seed, 0);
  s = act(s, { type: 'Mulligan', player: 0, uids: [] }).state;
  s = act(s, { type: 'Mulligan', player: 1, uids: [] }).state;
  return s;
}

/**
 * A blank playing state for focused rule tests: empty hands, empty boards, given energy, player 0
 * active. Decks keep their cards so draws work.
 */
export function blank(opts: { energy?: number; seed?: number } = {}): GameState {
  const s = started(opts.seed ?? 1);
  for (const p of s.players) {
    for (const uid of [...p.hand]) {
      const e = s.entities[uid] as Entity;
      e.zone = 'deck';
      p.deck.push(uid);
    }
    p.hand = [];
    p.energy = opts.energy ?? 10;
    p.maxEnergy = opts.energy ?? 10;
  }
  s.activePlayer = 0;
  return s;
}

/** `blank` with a class (and its hero power) per seat. */
export function classBlank(
  p0: ClassId | null,
  p1: ClassId | null,
  opts: { energy?: number; seed?: number } = {},
): GameState {
  const s = blank(opts);
  s.heroPowers = { ...s.heroPowers, ...Object.fromEntries(HERO_POWERS.map((x) => [x.id, x])) };
  ([p0, p1] as const).forEach((cls, seat) => {
    const p = s.players[seat as PlayerId];
    const def = CLASSES.find((c) => c.id === cls);
    p.class = cls;
    if (def) p.heroPowerId = def.heroPower;
  });
  return s;
}

/** Adds a card straight to a zone (mutates `s`; only for building test positions). */
export function put(
  s: GameState,
  player: PlayerId,
  cardId: string,
  zone: 'hand' | 'board' | 'deck' = 'hand',
  opts: { ready?: boolean } = {},
): Entity {
  const e = newCardEntity(s, cardId, player, zone);
  if (zone === 'board') {
    enterBoard(s, e, s.players[player].board.length);
    if (opts.ready ?? true) {
      e.summoningSick = false;
      e.enteredThisTurn = false;
    }
  } else if (zone === 'deck') {
    s.players[player].deck.unshift(e.uid);
  } else {
    s.players[player].hand.push(e.uid);
  }
  return e;
}

export function emptyDeck(s: GameState, player: PlayerId): void {
  for (const uid of s.players[player].deck) (s.entities[uid] as Entity).zone = 'graveyard';
  s.players[player].graveyard.push(...s.players[player].deck);
  s.players[player].deck = [];
}

export const types = (events: GameEvent[]): EventType[] => events.map((e) => e.type);

export function hero(s: GameState, p: PlayerId): Entity {
  return s.entities[s.players[p].heroUid] as Entity;
}

export function get(s: GameState, uid: number): Entity {
  return s.entities[uid] as Entity;
}

export function expectError(state: GameState, action: unknown, code: string): void {
  const r = applyAction(state, action);
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error.code).toBe(code);
}

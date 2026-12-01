import { JAB } from './constants.ts';
import type { RngState } from './rng.ts';
import type { Entity, GameResult, GameState, PlayerId, PlayerState } from './types.ts';

export function otherPlayer(p: PlayerId): PlayerId {
  return p === 0 ? 1 : 0;
}

export function cloneEntity(e: Entity): Entity {
  return {
    ...e,
    keywords: [...e.keywords],
    enchantments: e.enchantments.map((x) => ({ ...x })),
    tempKeywords: e.tempKeywords.map((x) => ({ ...x })),
  };
}

function clonePlayer(p: PlayerState): PlayerState {
  return {
    ...p,
    deck: [...p.deck],
    hand: [...p.hand],
    board: [...p.board],
    graveyard: [...p.graveyard],
    traps: [...p.traps],
  };
}

/**
 * Deep copy of everything that can change. Card definitions are shared because the engine never
 * mutates them. The AI copies states constantly, so this stays hand-written rather than generic.
 */
export function cloneState(s: GameState): GameState {
  return {
    ...s,
    rng: [...s.rng] as RngState,
    players: [clonePlayer(s.players[0]), clonePlayer(s.players[1])],
    entities: s.entities.map(cloneEntity),
    result: { ...s.result } as GameResult,
  };
}

export function serialize(state: GameState): string {
  return JSON.stringify(state);
}

export type Deserialized = { ok: true; state: GameState } | { ok: false; error: string };

export function deserialize(text: string): Deserialized {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'not valid JSON' };
  }
  if (
    typeof raw !== 'object' ||
    raw === null ||
    !Array.isArray((raw as GameState).players) ||
    !Array.isArray((raw as GameState).entities) ||
    !Array.isArray((raw as GameState).rng) ||
    typeof (raw as GameState).cards !== 'object'
  ) {
    return { ok: false, error: 'not a game state' };
  }
  return { ok: true, state: raw as GameState };
}

/** JSON with object keys sorted, so equal states always produce equal text. */
function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(obj[k])}`).join(',')}}`;
}

/** cyrb53: fast, well-distributed 53-bit string hash. Not cryptographic; used to compare states. */
function cyrb53(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const n = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return n.toString(16).padStart(14, '0');
}

/** Class fields (phase 6b) left out of the hash while unused, so classless replays keep theirs. */
const PLAYER_DEFAULTS: Partial<PlayerState> = {
  class: null,
  boss: null,
  heroPowerId: JAB.id,
  heroPowerCost: null,
  lastHeroVanishTurn: null,
  traps: [],
};
const ENTITY_DEFAULTS: Partial<Entity> = {
  tempKeywords: [],
  trapUid: null,
  challengedBy: null,
  faceDown: false,
  reloading: false,
  reloadingAtTurnStart: false,
  noDamageWhileAttacking: false,
};

function withoutDefaults<T extends object>(value: T, defaults: Partial<T>): Partial<T> {
  const unused = ([key, v]: [string, unknown]) =>
    key in defaults && (v === defaults[key as keyof T] || (Array.isArray(v) && v.length === 0));
  return Object.fromEntries(Object.entries(value).filter((e) => !unused(e))) as Partial<T>;
}

/**
 * Stable hash of the game state (replays, desync checks). Card definitions are left out: they are
 * fixed input supplied by the caller, and adding an unrelated card must not change every hash.
 */
export function hashState(state: GameState): string {
  const { cards: _cards, heroPowers: _heroPowers, ...rest } = state;
  return cyrb53(
    canonical({
      ...rest,
      players: state.players.map((p) => withoutDefaults(p, PLAYER_DEFAULTS)),
      entities: state.entities.map((e) => withoutDefaults(e, ENTITY_DEFAULTS)),
    }),
  );
}

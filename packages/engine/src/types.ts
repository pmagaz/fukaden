import type { RngState } from './rng.ts';

export type PlayerId = 0 | 1;

// ---------------------------------------------------------------------------
// Card definitions (04-cards.md §1, §3)
// ---------------------------------------------------------------------------

export const KEYWORDS = [
  'guard',
  'charge',
  'rush',
  'divine_shield',
  'windfury',
  'stealth',
  'lifesteal',
  'poisonous',
  'spell_damage',
] as const;
export type Keyword = (typeof KEYWORDS)[number];

export const TRIGGERS = [
  'battlecry',
  'deathrattle',
  'on_cast',
  'start_of_turn',
  'end_of_turn',
] as const;
export type Trigger = (typeof TRIGGERS)[number];

export const TARGET_SELECTORS = [
  'chosen',
  'self',
  'friendly_hero',
  'enemy_hero',
  'all_enemy_minions',
  'all_friendly_minions',
  'all_minions',
  'all_enemies',
  'random_enemy_minion',
  'random_enemy_character',
  'adjacent_minions',
] as const;
export type TargetSelector = (typeof TARGET_SELECTORS)[number];

export const TARGET_FILTERS = [
  'any_character',
  'any_minion',
  'enemy_minion',
  'friendly_minion',
  'enemy_character',
  'friendly_character',
] as const;
export type TargetFilter = (typeof TARGET_FILTERS)[number];

export const TARGETING_MODES = ['none', 'required', 'optional_if_any'] as const;
export type TargetingMode = (typeof TARGETING_MODES)[number];

export type EffectAction =
  | { type: 'damage'; amount: number }
  | { type: 'heal'; amount: number }
  | { type: 'draw'; amount: number }
  | { type: 'summon'; cardId: string }
  | { type: 'buff'; attack: number; health: number }
  | { type: 'give_keyword'; keyword: Keyword }
  | { type: 'destroy' }
  | { type: 'gain_mana_this_turn'; amount: number }
  | { type: 'freeze' }
  | { type: 'silence' };

export type EffectActionType = EffectAction['type'];

export interface Effect {
  trigger: Trigger;
  action: EffectAction;
  /** Omitted for actions that act on the card's owner (draw, summon, gain mana). */
  target?: TargetSelector;
}

export interface CardDefinition {
  id: string;
  name: string;
  type: 'minion' | 'spell';
  cost: number;
  attack?: number;
  health?: number;
  keywords: Keyword[];
  /** Amount for the `spell_damage` keyword. */
  spellDamage?: number;
  text: string;
  effects: Effect[];
  collectible: boolean;
  targeting: TargetingMode;
  validTargets?: TargetFilter;
}

export type CardDb = Readonly<Record<string, CardDefinition>>;

export interface DeckDefinition {
  id: string;
  name: string;
  cards: string[];
}

// ---------------------------------------------------------------------------
// State (01-game-rules.md §2, 04-cards.md §2)
// ---------------------------------------------------------------------------

export type Zone = 'hero' | 'deck' | 'hand' | 'board' | 'graveyard';

export interface Enchantment {
  attack: number;
  health: number;
  /** Card that applied it (for display and debugging). */
  sourceCardId: string | null;
}

export interface Entity {
  uid: number;
  kind: 'hero' | 'card';
  /** `null` for heroes, which have no card definition in iteration 1. */
  cardId: string | null;
  owner: PlayerId;
  zone: Zone;
  attack: number;
  health: number;
  maxHealth: number;
  keywords: Keyword[];
  spellDamage: number;
  enchantments: Enchantment[];
  attacksThisTurn: number;
  summoningSick: boolean;
  /** Entered the board during the current turn (drives the Rush "minions only" limit). */
  enteredThisTurn: boolean;
  frozen: boolean;
  frozenAtTurnStart: boolean;
  silenced: boolean;
  /** Set when entering the board; `null` otherwise. */
  playOrder: number | null;
  markedToDie: boolean;
}

export interface PlayerState {
  id: PlayerId;
  heroUid: number;
  mana: number;
  maxMana: number;
  fatigue: number;
  heroPowerUsed: boolean;
  mulliganDone: boolean;
  /** Index 0 is the top of the deck. */
  deck: number[];
  hand: number[];
  /** Index 0 is the leftmost minion. */
  board: number[];
  graveyard: number[];
}

export type GamePhase = 'mulligan' | 'playing' | 'over';

export type GameResult =
  { status: 'ongoing' } | { status: 'win'; winner: PlayerId } | { status: 'draw' };

export interface GameState {
  seed: number;
  rng: RngState;
  phase: GamePhase;
  turn: number;
  activePlayer: PlayerId;
  firstPlayer: PlayerId;
  players: [PlayerState, PlayerState];
  /** Indexed by uid. */
  entities: Entity[];
  nextPlayOrder: number;
  eventSeq: number;
  result: GameResult;
  /** Definitions of every card that can appear in this game; treated as immutable. */
  cards: CardDb;
}

// ---------------------------------------------------------------------------
// Actions (03-architecture.md §4.2)
// ---------------------------------------------------------------------------

export type Action =
  | { type: 'Mulligan'; player: PlayerId; uids: number[] }
  | { type: 'PlayCard'; player: PlayerId; uid: number; position?: number; target?: number }
  | { type: 'Attack'; player: PlayerId; attacker: number; defender: number }
  | { type: 'HeroPower'; player: PlayerId; target?: number }
  | { type: 'EndTurn'; player: PlayerId }
  | { type: 'Concede'; player: PlayerId };

export type ActionType = Action['type'];

// ---------------------------------------------------------------------------
// Errors (03-architecture.md §4.3)
// ---------------------------------------------------------------------------

export const ERROR_CODES = [
  'INVALID_ACTION',
  'NOT_YOUR_TURN',
  'GAME_OVER',
  'WRONG_PHASE',
  'CARD_NOT_IN_HAND',
  'NOT_ENOUGH_MANA',
  'BOARD_FULL',
  'INVALID_POSITION',
  'TARGET_REQUIRED',
  'INVALID_TARGET',
  'CANNOT_ATTACK',
  'MUST_ATTACK_GUARD',
  'HERO_POWER_USED',
  'UNKNOWN_ENTITY',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface EngineError {
  code: ErrorCode;
  message: string;
}

// ---------------------------------------------------------------------------
// Events (03-architecture.md §4.4)
// ---------------------------------------------------------------------------

export type EventBody =
  | { type: 'GameStarted'; firstPlayer: PlayerId; seed: number }
  | { type: 'MulliganDone'; player: PlayerId; count: number; replacedUids: number[] }
  | { type: 'TurnStarted'; player: PlayerId; turn: number }
  | { type: 'ManaChanged'; player: PlayerId; current: number; max: number }
  | { type: 'CardDrawn'; player: PlayerId; uid: number; cardId: string | null }
  | { type: 'CardBurned'; player: PlayerId; uid: number; cardId: string }
  | { type: 'CardGenerated'; player: PlayerId; uid: number; cardId: string }
  | { type: 'FatigueDamage'; player: PlayerId; amount: number }
  | {
      type: 'CardPlayed';
      player: PlayerId;
      uid: number;
      cardId: string;
      position: number | null;
      target: number | null;
    }
  | {
      type: 'MinionSummoned';
      player: PlayerId;
      uid: number;
      cardId: string;
      position: number;
      source: 'played' | 'effect';
    }
  | { type: 'SpellCast'; player: PlayerId; uid: number; cardId: string; target: number | null }
  | { type: 'BattlecryTriggered'; uid: number; target: number | null }
  | { type: 'DeathrattleTriggered'; uid: number }
  | { type: 'HeroPowerUsed'; player: PlayerId; target: number }
  | { type: 'AttackDeclared'; attacker: number; defender: number }
  | {
      type: 'DamageDealt';
      source: number | null;
      target: number;
      amount: number;
      healthAfter: number;
    }
  | { type: 'DivineShieldLost'; uid: number }
  | { type: 'Healed'; source: number | null; target: number; amount: number; healthAfter: number }
  | { type: 'StatsChanged'; uid: number; attack: number; health: number; maxHealth: number }
  | { type: 'KeywordChanged'; uid: number; keyword: Keyword; gained: boolean }
  | { type: 'Frozen'; uid: number }
  | { type: 'Thawed'; uid: number }
  | { type: 'Silenced'; uid: number }
  | { type: 'MinionDied'; uid: number; position: number }
  | { type: 'TurnEnded'; player: PlayerId }
  | { type: 'GameOver'; result: 'win' | 'draw'; winner: PlayerId | null };

export type GameEvent = EventBody & { seq: number };
export type EventType = GameEvent['type'];

export const EVENT_TYPES = [
  'GameStarted',
  'MulliganDone',
  'TurnStarted',
  'ManaChanged',
  'CardDrawn',
  'CardBurned',
  'CardGenerated',
  'FatigueDamage',
  'CardPlayed',
  'MinionSummoned',
  'SpellCast',
  'BattlecryTriggered',
  'DeathrattleTriggered',
  'HeroPowerUsed',
  'AttackDeclared',
  'DamageDealt',
  'DivineShieldLost',
  'Healed',
  'StatsChanged',
  'KeywordChanged',
  'Frozen',
  'Thawed',
  'Silenced',
  'MinionDied',
  'TurnEnded',
  'GameOver',
] as const satisfies readonly EventType[];

export type ApplyResult =
  { ok: true; state: GameState; events: GameEvent[] } | { ok: false; error: EngineError };

// ---------------------------------------------------------------------------
// Player view (01-game-rules.md §13)
// ---------------------------------------------------------------------------

export interface PlayerPublicView {
  id: PlayerId;
  hero: Entity;
  mana: number;
  maxMana: number;
  fatigue: number;
  heroPowerUsed: boolean;
  mulliganDone: boolean;
  deckCount: number;
  handCount: number;
  board: Entity[];
  graveyard: Entity[];
}

export interface PlayerView {
  viewer: PlayerId;
  phase: GamePhase;
  turn: number;
  activePlayer: PlayerId;
  firstPlayer: PlayerId;
  result: GameResult;
  players: [PlayerPublicView, PlayerPublicView];
  /** The viewer's own hand, in order. */
  hand: Entity[];
}

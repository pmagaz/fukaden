import type { RngState } from './rng.ts';

export type PlayerId = 0 | 1;

// ---------------------------------------------------------------------------
// Card definitions (04-cards.md §1, §3)
// ---------------------------------------------------------------------------

export const KEYWORDS = [
  'guard',
  'charge',
  'rush',
  'omamori',
  'twin_strike',
  'stealth',
  'lifesteal',
  'poisonous',
  'spell_damage',
  'duel',
  'ranged',
  'volley',
] as const;
export type Keyword = (typeof KEYWORDS)[number];

export const CLASS_IDS = ['ninja', 'ronin', 'archer'] as const;
export type ClassId = (typeof CLASS_IDS)[number];
export const CARD_CLASSES = ['neutral', ...CLASS_IDS] as const;
export type CardClass = (typeof CARD_CLASSES)[number];

/** Opponents of the boss fights (17-bosses.md). */
export const BOSS_IDS = ['old_fox', 'mountain', 'witch'] as const;
export type BossId = (typeof BOSS_IDS)[number];

export const CARD_TYPES = ['minion', 'spell', 'trap'] as const;
export type CardType = (typeof CARD_TYPES)[number];

/** Hit-effect style: how the client draws a card's or hero power's hits (13-classes.md §11.6). */
export const FX_STYLES = [
  'slash_horizontal',
  'slash_vertical',
  'slash_diagonal',
  'double_cut',
  'thrust',
  'clash',
  'thrown_star',
  'arrow',
  'arrow_volley',
  'arrow_rain',
  'arrow_pierce',
  'arrow_pin',
  'poison',
  'trap_caltrops',
  'trap_feint',
  'trap_throw',
  'smoke',
  'blunt',
  'magic',
  'sand',
  'devour',
  'quake',
  'fox_fire',
  'curse',
  'heal',
  'trap_paralyze',
] as const;
export type FxStyle = (typeof FX_STYLES)[number];

export const TRIGGERS = [
  'kiai',
  'last_breath',
  'on_cast',
  'start_of_turn',
  'end_of_turn',
  /** Traps: an enemy attacks the host (13-classes.md §5.2). */
  'on_enemy_attack',
  /** After a won Duel (13-classes.md §6.2). */
  'victory',
  'hero_power',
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
  'adjacent_to_chosen',
  'other_friendly_minions',
  'random_friendly_minion',
  'friendly_ranged_minions',
  'two_random_enemy_characters',
  'two_random_enemy_minions',
  /** All minions but the source. */
  'all_other_minions',
  /** Traps only: the attacker that triggered the Trap. */
  'attacker',
] as const;
export type TargetSelector = (typeof TARGET_SELECTORS)[number];

export const TARGET_FILTERS = [
  'any_character',
  'any_minion',
  'enemy_minion',
  'friendly_minion',
  'enemy_character',
  'friendly_character',
  'friendly_hero',
] as const;
export type TargetFilter = (typeof TARGET_FILTERS)[number];

/**
 * `optional_if_any`: a target must be chosen when one exists (Kiai).
 * `optional`: a target may be chosen (Duel).
 */
export const TARGETING_MODES = ['none', 'required', 'optional_if_any', 'optional'] as const;
export type TargetingMode = (typeof TARGETING_MODES)[number];

export type EffectAction =
  | { type: 'damage'; amount: number }
  | { type: 'heal'; amount: number }
  | { type: 'draw'; amount: number }
  | { type: 'summon'; cardId: string }
  | { type: 'buff'; attack: number; health: number }
  /** Lost at the start of the effect owner's next turn; not twice on the same minion. */
  | { type: 'buff_until_next_turn'; attack: number }
  | { type: 'give_keyword'; keyword: Keyword }
  | { type: 'destroy' }
  | { type: 'gain_spirit_this_turn'; amount: number }
  /** Called Paralyze in the game. */
  | { type: 'freeze' }
  | { type: 'silence' }
  /** The second chosen minion can only attack the chosen one (13-classes.md §6.3). */
  | { type: 'challenge' }
  | { type: 'return_to_hand' }
  | { type: 'remove_keyword'; keyword: Keyword }
  | { type: 'give_keyword_until_next_turn'; keyword: Keyword }
  /** Each hit picks a random living enemy minion; Spell Damage adds hits, not damage. */
  | { type: 'multi_hit'; hits: number; damage: number }
  | { type: 'redirect_attack' }
  /** Finish reloading. */
  | { type: 'ready' }
  | { type: 'add_card'; cardId: string }
  /** `boss`: one of that boss's cards; without it never a boss card. */
  | { type: 'add_random_card'; cardType: CardType; class: CardClass; boss?: BossId }
  /** Becomes another minion, which keeps its place. */
  | { type: 'transform'; cardId: string }
  /** Fails when the own board is full. */
  | { type: 'take_control' }
  | { type: 'copy_random_enemy_hand_card' }
  | { type: 'hero_power_cost_this_turn'; cost: number }
  /** Traps only. */
  | { type: 'cancel_attack' };

export type EffectActionType = EffectAction['type'];

export interface Effect {
  trigger: Trigger;
  action: EffectAction;
  /** Omitted for actions that act on the card's owner (draw, summon, gain spirit). */
  target?: TargetSelector;
  /** Only runs if the chosen target was killed by an earlier effect of the same card. */
  condition?: 'chosen_died';
}

export interface CardDefinition {
  id: string;
  name: string;
  type: CardType;
  /** Omitted = neutral. */
  class?: CardClass;
  /** Boss-only card: never in a player's deck or a random pick. */
  boss?: BossId;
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
  /** Spells that choose two targets (Challenge): filter for the second one. */
  secondTargets?: TargetFilter;
  /** Traps: which attacks trigger it. */
  trapTrigger?: 'any_attack' | 'minion_attack';
  fx?: FxStyle;
}

export type CardDb = Readonly<Record<string, CardDefinition>>;

export interface HeroPowerDefinition {
  id: string;
  name: string;
  text: string;
  cost: number;
  targeting: 'none' | 'required';
  validTargets?: TargetFilter;
  /** Effects with the `hero_power` trigger; empty for strikes. */
  effects: Effect[];
  /** The hero attacks with this damage (Katana Strike); attack rules apply. */
  strike?: { minion: number; hero: number };
  /** Cannot be used while the enemy hero has Stealth (Long Shot). */
  needsVisibleEnemyHero?: boolean;
  /** The own hero can't be chosen on two own turns in a row (Vanish). */
  heroNotTwiceInARow?: boolean;
  /** Only targets with this much Health or less (Devour). */
  maxTargetHealth?: number;
  fx?: FxStyle;
}

export interface ClassDefinition {
  id: ClassId;
  name: string;
  heroPower: string;
  description: string;
  style: string;
}

export interface BossDefinition {
  id: BossId;
  /** "Hakuro"; with the title "Hakuro, the Old Fox". */
  name: string;
  title: string;
  /** 1–3 stars. */
  difficulty: number;
  health: number;
  heroPower: string;
  description: string;
  style: string;
  lines: { opening: string; halfHealth: string };
  deck: string[];
}

export interface DeckDefinition {
  id: string;
  /** `null` = classless (neutral cards only). */
  class: ClassId | null;
  name: string;
  cards: string[];
}

// ---------------------------------------------------------------------------
// State (01-game-rules.md §2, 04-cards.md §2)
// ---------------------------------------------------------------------------

export type Zone = 'hero' | 'deck' | 'hand' | 'board' | 'graveyard' | 'trap';

export interface Enchantment {
  attack: number;
  health: number;
  /** Card that applied it (for display and debugging). */
  sourceCardId: string | null;
  /** "This turn" buffs expire at the end of the current turn. */
  untilEndOfTurn?: boolean;
  /** Expires at the start of this player's next turn. */
  untilTurnStartOf?: PlayerId;
}

/** A keyword that is lost at the start of a player's turn (13-classes.md §4.2). */
export interface TempKeyword {
  keyword: Keyword;
  untilTurnStartOf: PlayerId;
}

export interface Entity {
  uid: number;
  kind: 'hero' | 'card';
  /** `null` for heroes, and in player views for cards whose identity is hidden. */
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
  tempKeywords: TempKeyword[];
  /** The Trap attached to this character. */
  trapUid: number | null;
  /** Challenge: until the challenger's owner's next turn this minion can only attack it. */
  challengedBy: number | null;
  /** Traps: not revealed, so the opponent must not learn its card id. */
  faceDown: boolean;
  /** Ranged minions that attacked (13-classes.md §7.2). */
  reloading: boolean;
  reloadingAtTurnStart: boolean;
  /** This turn (Reversal). */
  noDamageWhileAttacking: boolean;
}

export interface PlayerState {
  id: PlayerId;
  heroUid: number;
  /** `null` = classless mode. */
  class: ClassId | null;
  boss: BossId | null;
  heroPowerId: string;
  /** Cost of the hero power for this turn; `null` = the printed one. */
  heroPowerCost: number | null;
  /** Turn on which Vanish last chose the hero. */
  lastHeroVanishTurn: number | null;
  spirit: number;
  maxSpirit: number;
  fatigue: number;
  heroPowerUsed: boolean;
  mulliganDone: boolean;
  /** Index 0 is the top of the deck. */
  deck: number[];
  hand: number[];
  /** Index 0 is the leftmost minion. */
  board: number[];
  graveyard: number[];
  /** Attached Traps, oldest first. */
  traps: number[];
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
  /** Hero power definitions by id; immutable like `cards`. */
  heroPowers: Readonly<Record<string, HeroPowerDefinition>>;
}

// ---------------------------------------------------------------------------
// Actions (03-architecture.md §4.2)
// ---------------------------------------------------------------------------

export type Action =
  | { type: 'Mulligan'; player: PlayerId; uids: number[] }
  | {
      type: 'PlayCard';
      player: PlayerId;
      uid: number;
      position?: number;
      target?: number;
      /** Only for cards with `secondTargets`. */
      target2?: number;
    }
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
  'NOT_ENOUGH_SPIRIT',
  'BOARD_FULL',
  'INVALID_POSITION',
  'TARGET_REQUIRED',
  'INVALID_TARGET',
  'CANNOT_ATTACK',
  'MUST_ATTACK_GUARD',
  'HERO_POWER_USED',
  'UNKNOWN_ENTITY',
  'TRAP_LIMIT',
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
  | {
      type: 'GameStarted';
      firstPlayer: PlayerId;
      /** `null` after `filterEventsFor`: with the seed and the deck lists, both deck orders follow. */
      seed: number | null;
      classes: [ClassId | null, ClassId | null];
    }
  | { type: 'MulliganDone'; player: PlayerId; count: number; replacedUids: number[] }
  | { type: 'TurnStarted'; player: PlayerId; turn: number }
  | { type: 'SpiritChanged'; player: PlayerId; current: number; max: number }
  | { type: 'CardDrawn'; player: PlayerId; uid: number; cardId: string | null }
  | { type: 'CardBurned'; player: PlayerId; uid: number; cardId: string }
  | {
      type: 'CardGenerated';
      player: PlayerId;
      uid: number;
      cardId: string | null;
      /** The opponent must not learn the card (a random Trap). */
      hidden?: boolean;
    }
  | { type: 'FatigueDamage'; player: PlayerId; amount: number }
  | {
      type: 'CardPlayed';
      player: PlayerId;
      uid: number;
      /** `null` for the opponent of a player who plays a Trap. */
      cardId: string | null;
      position: number | null;
      target: number | null;
      target2: number | null;
      faceDown: boolean;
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
  | { type: 'KiaiTriggered'; uid: number; target: number | null }
  | { type: 'LastBreathTriggered'; uid: number }
  | { type: 'HeroPowerUsed'; player: PlayerId; powerId: string; target: number | null }
  | { type: 'AttackDeclared'; attacker: number; defender: number }
  | {
      type: 'DamageDealt';
      source: number | null;
      target: number;
      amount: number;
      healthAfter: number;
    }
  | { type: 'OmamoriBroken'; uid: number }
  | { type: 'Healed'; source: number | null; target: number; amount: number; healthAfter: number }
  | { type: 'StatsChanged'; uid: number; attack: number; health: number; maxHealth: number }
  | { type: 'KeywordChanged'; uid: number; keyword: Keyword; gained: boolean }
  | { type: 'Frozen'; uid: number }
  | { type: 'Thawed'; uid: number }
  | { type: 'Silenced'; uid: number }
  | { type: 'MinionDied'; uid: number; position: number }
  | {
      type: 'TrapAttached';
      player: PlayerId;
      trapUid: number;
      hostUid: number;
      cardId: string | null;
    }
  | {
      type: 'TrapTriggered';
      player: PlayerId;
      trapUid: number;
      cardId: string;
      hostUid: number;
      attacker: number;
    }
  | {
      type: 'TrapDestroyed';
      player: PlayerId;
      trapUid: number;
      hostUid: number;
      cardId: string | null;
    }
  | { type: 'AttackRedirected'; attacker: number; oldDefender: number; newDefender: number }
  | {
      type: 'AttackCancelled';
      attacker: number;
      reason: 'attacker_died' | 'returned' | 'destroyed' | 'trap';
    }
  | { type: 'MinionReturnedToHand'; uid: number; owner: PlayerId }
  | { type: 'FightStarted'; a: number; b: number }
  /** `challenger: null` = the challenge is over. */
  | { type: 'ChallengeChanged'; uid: number; challenger: number | null }
  | { type: 'VictoryTriggered'; uid: number }
  | { type: 'ReloadChanged'; uid: number; reloading: boolean }
  | { type: 'MinionTransformed'; uid: number; cardId: string }
  | { type: 'ControlTaken'; uid: number; player: PlayerId; position: number }
  /** A card in the opponent's hand was copied; both players see which. */
  | { type: 'CardCopied'; player: PlayerId; uid: number; cardId: string }
  | { type: 'TurnEnded'; player: PlayerId }
  | { type: 'GameOver'; result: 'win' | 'draw'; winner: PlayerId | null };

export type GameEvent = EventBody & { seq: number };
export type EventType = GameEvent['type'];

export const EVENT_TYPES = [
  'GameStarted',
  'MulliganDone',
  'TurnStarted',
  'SpiritChanged',
  'CardDrawn',
  'CardBurned',
  'CardGenerated',
  'FatigueDamage',
  'CardPlayed',
  'MinionSummoned',
  'SpellCast',
  'KiaiTriggered',
  'LastBreathTriggered',
  'HeroPowerUsed',
  'AttackDeclared',
  'DamageDealt',
  'OmamoriBroken',
  'Healed',
  'StatsChanged',
  'KeywordChanged',
  'Frozen',
  'Thawed',
  'Silenced',
  'MinionDied',
  'TrapAttached',
  'TrapTriggered',
  'TrapDestroyed',
  'AttackRedirected',
  'AttackCancelled',
  'MinionReturnedToHand',
  'FightStarted',
  'ChallengeChanged',
  'VictoryTriggered',
  'ReloadChanged',
  'MinionTransformed',
  'ControlTaken',
  'CardCopied',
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
  class: ClassId | null;
  boss: BossId | null;
  heroPowerId: string;
  heroPowerCost: number | null;
  lastHeroVanishTurn: number | null;
  spirit: number;
  maxSpirit: number;
  fatigue: number;
  heroPowerUsed: boolean;
  mulliganDone: boolean;
  deckCount: number;
  handCount: number;
  board: Entity[];
  graveyard: Entity[];
  /** Attached Traps; face-down ones have no card id for the opponent. */
  traps: Entity[];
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

import type { HeroPowerDefinition } from './types.ts';

/** Every number from 01-game-rules.md §1. Values marked tunable there may change after play-tests. */
export const PLAYER_COUNT = 2;
export const HERO_HEALTH = 30;
export const DECK_SIZE = 30;
export const MAX_COPIES_PER_CARD = 2;
export const STARTING_HAND_FIRST = 3;
export const STARTING_HAND_SECOND = 4;
export const MAX_SPIRIT = 10;
export const MAX_HAND_SIZE = 10;
export const MAX_BOARD_SIZE = 7;
export const HERO_POWER_USES_PER_TURN = 1;
/** Active Traps per player (13-classes.md §5.2). Tunable. */
export const MAX_TRAPS = 3;
/** The classless hero power (rules §7). Class powers are data: `packages/cards/hero-powers.json`. */
export const JAB: HeroPowerDefinition = {
  id: 'jab',
  name: 'Jab',
  text: 'Deal 1 damage.',
  cost: 2,
  targeting: 'required',
  validTargets: 'any_character',
  effects: [{ trigger: 'hero_power', action: { type: 'damage', amount: 1 }, target: 'chosen' }],
  fx: 'magic',
};
/**
 * Version of the rules. Bump it whenever a change to the engine or the card data would make two
 * builds disagree about a game: an online client must run the same rules as the server, which
 * rejects a join with a different version (phase 7, pitfalls).
 */
export const ENGINE_VERSION = '1';
/** Time for one turn, in seconds. Kept by whoever runs the game; the engine has no clock. */
export const TURN_SECONDS = 60;
/** The game is a draw at the start of this turn. */
export const DRAW_TURN = 90;
/** Attacks per turn without and with Twin Strike. */
export const ATTACKS_PER_TURN = 1;
export const TWIN_STRIKE_ATTACKS_PER_TURN = 2;
export const COIN_CARD_ID = 'the_coin';

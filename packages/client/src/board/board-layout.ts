import { DESIGN_WIDTH } from './layout.ts';

/** All board geometry in design-area units (1920×1080). */
export const CENTER_X = DESIGN_WIDTH / 2;

export const CARD_W = 150;
export const CARD_H = 210;
/** Cards in the player's hand and on both decks are shown at this size. */
export const HAND_SCALE = 0.9;
/** The rival's hand shows only covers, so it is smaller. */
export const RIVAL_HAND_SCALE = 0.7;
export const MINION_W = 124;
export const MINION_H = 150;
/** How far a minion's glow outline reaches beyond its body on every side. */
export const MINION_GLOW_REACH = 17;
/** Leaves a clear gap between the glow outlines of neighbours. */
export const MINION_SPACING = MINION_W + MINION_GLOW_REACH * 2 + 12;
/** Fits inside the top of the stone it stands on (the table picture). */
export const HERO_R = 52;
export const HERO_POWER_R = 44;

/**
 * The two sides mirror each other around the divider, except for the hands and the heroes: the
 * player's hand is larger, so that hero stands further from it. The stones of the table picture are
 * drawn at the heroes' places.
 */
export const Y = {
  opponentHand: 86,
  opponentHero: 280,
  opponentBoard: 432,
  divider: 540,
  playerBoard: 648,
  playerHero: 798,
  playerHand: 972,
} as const;

export const X = {
  heroPowerOffset: 150,
  spirit: 1560,
  deck: 1790,
  endTurn: 1760,
} as const;

/** Centres of the two decks. */
export const DECK_Y = { opponent: Y.opponentBoard - 120, player: Y.playerBoard + 120 } as const;
/** Each card of the pile below the top one stands out by this much. */
export const DECK_STEP = 3;

/** Cards drawn for a pile. */
export const deckLayers = (count: number): number => Math.min(4, Math.ceil(count / 8));

/** From the top edge of the opponent's pile to the bottom edge of the player's. */
export function deckSpan(opponentCount: number): { top: number; bottom: number } {
  const half = (CARD_H * HAND_SCALE) / 2 + 1; // half of the outline
  const pile = Math.max(0, deckLayers(opponentCount) - 1) * DECK_STEP;
  return { top: DECK_Y.opponent - half - pile, bottom: DECK_Y.player + half };
}

/** Centre x of minion `i` on a board holding `count` minions. */
export function minionX(i: number, count: number): number {
  return CENTER_X + (i - (count - 1) / 2) * MINION_SPACING;
}

/** Centre x of insertion slot `j` (0…count): between minions, or at either end. */
export function slotX(j: number, count: number): number {
  return CENTER_X + (j - count / 2) * MINION_SPACING;
}

/** Overlap grows as the hand fills so 10 cards fit in about 900 units. */
export function handSpacing(count: number): number {
  return count <= 1 ? 0 : Math.min(CARD_W * HAND_SCALE + 8, 900 / (count - 1));
}

export function handX(i: number, count: number): number {
  return CENTER_X + (i - (count - 1) / 2) * handSpacing(count);
}

/** Centre x of card `i` in the rival's hand. */
export function rivalHandX(i: number, count: number): number {
  return CENTER_X + ((handX(i, count) - CENTER_X) * RIVAL_HAND_SCALE) / HAND_SCALE;
}

/** Gentle arc: outer cards sit lower and tilt outwards. */
export function handArc(i: number, count: number): { dy: number; rotation: number } {
  if (count <= 1) return { dy: 0, rotation: 0 };
  const t = (i - (count - 1) / 2) / ((count - 1) / 2); // -1 … 1
  return { dy: t * t * 8, rotation: t * 0.07 };
}

/** Sideways distance at which the targeting arrow reaches its full bend. */
const ARROW_FULL_BEND = 700;

/**
 * Control point of the targeting arrow's quadratic curve. Aiming straight up or down gives a
 * straight line; the bend eases in (smoothstep) as the pointer moves to either side, so it leaves
 * the source upright and leans over towards the target. Left and right mirror each other.
 */
export function arrowControl(
  from: { x: number; y: number },
  to: { x: number; y: number },
): { x: number; y: number } {
  const dx = to.x - from.x;
  const t = Math.min(1, Math.abs(dx) / ARROW_FULL_BEND);
  const bend = t * t * (3 - 2 * t);
  return {
    x: (from.x + to.x) / 2 - dx * 0.35 * bend,
    y: (from.y + to.y) / 2 - Math.abs(dx) * 0.22 * bend,
  };
}

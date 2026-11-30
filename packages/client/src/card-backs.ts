import inkCircleUrl from '../../../assets/webp/card-backs/ink-circle.webp?url';
import mistGateUrl from '../../../assets/webp/card-backs/mist-gate.webp?url';
import moonBladeUrl from '../../../assets/webp/card-backs/moon-blade.webp?url';
import threePathsUrl from '../../../assets/webp/card-backs/three-paths.webp?url';

// Must not import PixiJS: the screens use it before the board is loaded.

export const CARD_BACK_IDS = ['three-paths', 'moon-blade', 'ink-circle', 'mist-gate'] as const;
export type CardBackId = (typeof CARD_BACK_IDS)[number];

export interface CardBack {
  name: string;
  /** Made by `pnpm images card-backs`. */
  url: string;
  /**
   * The part that is shown, without the picture's own white corners: its centre, as fractions of
   * the picture's width and height, and its width, as a fraction of the picture's.
   */
  crop: { x: number; y: number; w: number };
}

export const CARD_BACKS: Record<CardBackId, CardBack> = {
  'three-paths': { name: 'Three Paths', url: threePathsUrl, crop: { x: 0.5, y: 0.5015, w: 0.915 } },
  'moon-blade': { name: 'Moon and Blade', url: moonBladeUrl, crop: { x: 0.5, y: 0.5, w: 0.927 } },
  'ink-circle': { name: 'Ink Circle', url: inkCircleUrl, crop: { x: 0.498, y: 0.497, w: 0.943 } },
  'mist-gate': {
    name: 'Gate in the Mist',
    url: mistGateUrl,
    crop: { x: 0.498, y: 0.499, w: 0.89 },
  },
};

/** Height of every picture for a width of 1. */
export const CARD_BACK_RATIO = 4 / 3;
/** Height of a card for a width of 1. */
const CARD_RATIO = 7 / 5;

/** Height of the shown part, as a fraction of the picture's height. */
export const cropHeight = (w: number): number => (w * CARD_RATIO) / CARD_BACK_RATIO;

/** The computer's card back: any but the player's, so the two decks never look the same. */
export function rivalCardBack(mine: CardBackId, random = Math.random): CardBackId {
  const others = CARD_BACK_IDS.filter((id) => id !== mine);
  return others[Math.floor(random() * others.length)] ?? CARD_BACK_IDS[0];
}

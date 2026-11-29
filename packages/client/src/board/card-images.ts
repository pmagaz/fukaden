import { createStore } from 'zustand/vanilla';
import type { TermId } from './card-terms.ts';

// Must not import PixiJS: the screens use it before the board is loaded.

/** A picture of a card as the board draws it, for HTML screens. */
export interface CardImage {
  url: string;
  /** What is at a point of the card, from its centre and in card units (CARD_W × CARD_H). */
  termsAt: (x: number, y: number) => readonly TermId[];
}

/** Space around the card in the picture, in card units: icons and the outline stick out. */
export const IMAGE_MARGIN = 20;

/** Draws cards while the board is open (board-stage.tsx); null before that. */
export type CardPainter = (cardId: string) => CardImage | null;

export const cardPainter = createStore<{ paint: CardPainter | null }>(() => ({ paint: null }));

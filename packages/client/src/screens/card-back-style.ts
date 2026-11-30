import type { CSSProperties } from 'react';
import { CARD_BACKS, cropHeight, type CardBackId } from '../card-backs.ts';

/** A card back in an element of a card's shape. */
export function cardBackStyle(id: CardBackId): CSSProperties {
  const { url, crop } = CARD_BACKS[id];
  const at = (centre: number, size: number) => `${((centre - size / 2) / (1 - size)) * 100}%`;
  return {
    backgroundImage: `url("${url}")`,
    backgroundSize: `${100 / crop.w}% auto`,
    backgroundPosition: `${at(crop.x, crop.w)} ${at(crop.y, cropHeight(crop.w))}`,
  };
}

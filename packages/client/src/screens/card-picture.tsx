import type { CardDefinition } from '@card-game/engine';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { CARD_H, CARD_W } from '../board/board-layout.ts';
import { cardPainter, IMAGE_MARGIN, type CardImage } from '../board/card-images.ts';

/** The board's picture of a card; null while the board is not open. */
export function useCardImage(card: CardDefinition): CardImage | null {
  const paint = useStore(cardPainter, (s) => s.paint);
  return useMemo(() => paint?.(card.id) ?? null, [paint, card.id]);
}

/** Fills its parent (a card-shaped box) with the board's card; the picture's margin sticks out. */
export function CardPicture({ card, image }: { card: CardDefinition; image: CardImage | null }) {
  if (!image) return <span>{card.name}</span>;
  return (
    <img
      className="card-picture"
      src={image.url}
      alt=""
      draggable={false}
      style={{
        width: `${((CARD_W + IMAGE_MARGIN * 2) / CARD_W) * 100}%`,
        left: `${(-IMAGE_MARGIN / CARD_W) * 100}%`,
        top: `${(-IMAGE_MARGIN / CARD_H) * 100}%`,
      }}
    />
  );
}

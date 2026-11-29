import { Rectangle, type Renderer } from 'pixi.js';
import { gameData } from '../game-data.ts';
import { CARD_H, CARD_W } from './board-layout.ts';
import { IMAGE_MARGIN, type CardImage, type CardPainter } from './card-images.ts';
import { CardView } from './views.ts';

/** Sharp at the size of the starting hand, also on high-density screens. */
const RESOLUTION = 3;

const FRAME = new Rectangle(
  -CARD_W / 2 - IMAGE_MARGIN,
  -CARD_H / 2 - IMAGE_MARGIN,
  CARD_W + IMAGE_MARGIN * 2,
  CARD_H + IMAGE_MARGIN * 2,
);

/** Paints the board's own card (CardView), so there is a single card design. */
export function makeCardPainter(renderer: Renderer): CardPainter {
  const done = new Map<string, CardImage>();
  return (cardId) => {
    const known = done.get(cardId);
    if (known) return known;
    const card = gameData.db[cardId];
    if (!card) return null;
    const view = new CardView(0, card);
    let url: string | undefined;
    try {
      const canvas = renderer.extract.canvas({
        target: view,
        frame: FRAME,
        resolution: RESOLUTION,
        antialias: true,
      });
      url = canvas.toDataURL?.('image/png');
    } catch {
      // The screen shows the name instead.
    }
    if (!url) return null;
    const image: CardImage = { url, termsAt: (x, y) => view.termsAt(x, y) };
    done.set(cardId, image);
    return image;
  };
}

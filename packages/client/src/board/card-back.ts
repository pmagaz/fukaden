import { Assets, GraphicsContext, Matrix, type Texture } from 'pixi.js';
import { CARD_BACKS, type CardBackId } from '../card-backs.ts';
import { CARD_H, CARD_W } from './board-layout.ts';
import { COLORS } from './theme.ts';

const CORNER = 12;

const outline = (c: GraphicsContext) =>
  c.roundRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, CORNER);

const contexts = new Map<CardBackId, GraphicsContext>();

/**
 * The back of a card. Shared by every card that has it, and plain until its picture is loaded; it
 * never depends on the card behind it.
 */
export function cardBackContext(id: CardBackId): GraphicsContext {
  const known = contexts.get(id);
  if (known) return known;
  const context = new GraphicsContext();
  outline(context).fill(COLORS.cardBack);
  contexts.set(id, context);
  const { url, crop } = CARD_BACKS[id];
  Assets.load<Texture>({ src: url, data: { autoGenerateMipmaps: true } }).then(
    (texture) => {
      const scale = CARD_W / (crop.w * texture.width);
      const matrix = new Matrix()
        .scale(scale, scale)
        .translate(-crop.x * texture.width * scale, -crop.y * texture.height * scale);
      context.clear();
      outline(context).fill({ texture, matrix, textureSpace: 'global' });
      outline(context).stroke({ width: 2, color: COLORS.ink });
    },
    (error: unknown) => console.error('card back failed to load', error),
  );
  return context;
}

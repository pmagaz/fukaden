import { Assets, Container, Sprite, type Texture } from 'pixi.js';
import type { Board } from '../boards.ts';
import { PICTURE, tablePlace } from './table-layout.ts';
import { COLORS } from './theme.ts';

/** Neighbouring copies overlap this much, so no line shows between them. */
const OVERLAP = 1;

export function loadTable(board: Board): Promise<Texture> {
  return Assets.load<Texture>({ src: board.url, data: { autoGenerateMipmaps: true } });
}

/**
 * The painted table. Mirrored copies around it fill the rest of screens that are not 16:9.
 */
export function makeTable(texture: Texture, board: Board): Container {
  const table = new Container();
  table.eventMode = 'none';
  const { x, y, scale } = tablePlace(board.line);
  const w = PICTURE.w * scale;
  const h = PICTURE.h * scale;
  for (const row of [-1, 1, 0]) {
    for (const column of [-1, 1, 0]) {
      const copy = new Sprite(texture);
      copy.anchor.set(0.5);
      copy.position.set(x + w / 2 + column * (w - OVERLAP), y + h / 2 + row * (h - OVERLAP));
      copy.width = w;
      copy.height = h;
      if (column !== 0) copy.scale.x *= -1;
      if (row !== 0) copy.scale.y *= -1;
      copy.tint = COLORS.tableTint;
      table.addChild(copy);
    }
  }
  return table;
}

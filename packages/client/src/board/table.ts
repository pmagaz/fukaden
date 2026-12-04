import { Assets, Sprite, type Texture } from 'pixi.js';
import type { Board } from '../boards.ts';
import { type Area, PICTURE, tablePlace } from './table-layout.ts';
import { COLORS } from './theme.ts';

export function loadTable(board: Board): Promise<Texture> {
  return Assets.load<Texture>({ src: board.url, data: { autoGenerateMipmaps: true } });
}

/** The painted table. Place it with `placeTable` whenever the screen changes size. */
export function makeTable(texture: Texture): Sprite {
  const table = new Sprite(texture);
  table.eventMode = 'none';
  table.tint = COLORS.tableTint;
  return table;
}

/** One picture covering `area` (the whole screen, in design units). */
export function placeTable(table: Sprite, board: Board, area: Area): void {
  const { x, y, scale } = tablePlace(board.line, area);
  table.position.set(x, y);
  table.width = PICTURE.w * scale;
  table.height = PICTURE.h * scale;
}

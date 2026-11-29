import { type Graphics, Rectangle, type Renderer, TilingSprite } from 'pixi.js';
import { generator } from './petals.ts';
import { COLORS } from './theme.ts';

/** Distance between the cords, and between the ties on one cord. */
const COLUMN = 48;
const PERIOD = 40;
const COLUMNS = 5;
/** Each cord's ties sit lower than its neighbour's; five steps come back to the start. */
const STEP = 24;
export const TILE_W = COLUMN * COLUMNS;
export const TILE_H = PERIOD * 5;

/** Size of the weave on the table, against the numbers above. */
export const WEAVE_SCALE = 0.45;

/** One seamless tile of woven straw: fine strands, upright cords, and pale ties in groups of four. */
export function drawTatami(g: Graphics): void {
  const rnd = generator(7);
  g.rect(0, 0, TILE_W, TILE_H).fill(COLORS.table);
  for (let y = 0; y < TILE_H; y += 4) {
    const phase = rnd() * Math.PI * 2;
    const strong = 0.25 + rnd() * 0.35;
    for (const [dy, color, alpha] of [
      [0, COLORS.tableShade, strong],
      [2, COLORS.tableStraw, strong * 0.4],
    ] as const) {
      for (let x = 0; x <= TILE_W; x += 8) {
        const wave = Math.sin((x / COLUMN) * Math.PI * 2 + phase) * 1.1;
        if (x === 0) g.moveTo(x, y + dy + wave);
        else g.lineTo(x, y + dy + wave);
      }
      g.stroke({ width: 1.2, color, alpha });
    }
  }
  for (let c = 0; c < COLUMNS; c++) {
    const x = (c + 0.5) * COLUMN;
    g.rect(x - 4, 0, 8, TILE_H).fill({ color: COLORS.tableShade, alpha: 0.3 });
    g.rect(x - 2.5, 0, 5, TILE_H).fill({ color: COLORS.tableStraw, alpha: 0.4 });
    // One tie above and below the tile, so its edges match.
    for (let i = -1; i <= TILE_H / PERIOD; i++) {
      for (let k = 0; k < 4; k++) {
        const y = i * PERIOD + ((c * STEP) % PERIOD) + 10 + k * 5.4;
        const half = 13 + Math.sin(i * 2.1 + c + k * 1.7) * 1.2 * (i === -1 ? 0 : 1);
        g.poly([x - half, y + 1.6, x, y + 4, x + half, y + 1.6]).fill({
          color: COLORS.tableShade,
          alpha: 0.35,
        });
        g.poly([
          x - half,
          y,
          x - half * 0.6,
          y - 1.9,
          x + half * 0.6,
          y - 1.9,
          x + half,
          y,
          x + half * 0.6,
          y + 1.9,
          x - half * 0.6,
          y + 1.9,
        ]).fill({ color: COLORS.tableTie, alpha: 0.4 });
      }
    }
  }
}

const EDGE_W = 26;

/** Dark cloth edges along the left and right side of `area` (the whole screen). */
export function drawEdges(g: Graphics, area: { x: number; y: number; w: number; h: number }): void {
  g.clear();
  for (const side of [0, 1]) {
    const x = side === 0 ? area.x : area.x + area.w - EDGE_W;
    const inner = side === 0 ? x + EDGE_W : x;
    const towards = side === 0 ? 1 : -1;
    // A soft shadow on the straw, the cloth, its fold, and a line of stitches.
    g.rect(Math.min(inner, inner + towards * 5), area.y, 5, area.h).fill({
      color: COLORS.black,
      alpha: 0.18,
    });
    g.rect(x, area.y, EDGE_W, area.h).fill(COLORS.tableEdge);
    const fold = inner - towards * EDGE_W * 0.55;
    g.moveTo(fold, area.y)
      .lineTo(fold, area.y + area.h)
      .stroke({ width: 1.5, color: COLORS.black, alpha: 0.35 });
    const seam = inner - towards * 4;
    for (let y = area.y; y < area.y + area.h; y += 9) g.moveTo(seam, y).lineTo(seam, y + 5);
    g.stroke({ width: 1.2, color: COLORS.tableStitch });
  }
}

/** The mat as one repeated texture; far larger than the design area, so it fills every screen. */
export function makeTatami(renderer: Renderer, tile: Graphics): TilingSprite {
  drawTatami(tile);
  const texture = renderer.generateTexture({
    target: tile,
    frame: new Rectangle(0, 0, TILE_W, TILE_H),
    // About one texel per pixel at the size it is shown, so the fine strands do not flicker.
    resolution: Math.ceil(devicePixelRatio) / 2,
    antialias: true,
  });
  tile.destroy();
  const mat = new TilingSprite({ texture, width: 1920 * 3, height: 1080 * 3 });
  mat.tileScale.set(WEAVE_SCALE);
  mat.position.set(-1920, -1080);
  mat.eventMode = 'none';
  return mat;
}

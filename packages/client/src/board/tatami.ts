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
export const WEAVE_SCALE = 0.24;

/** How strongly the weave stands out from the plain table color: 0 hides it, 1 is full contrast. */
const WEAVE_STRENGTH = 0.28;

/** One seamless tile of woven straw: fine strands, upright cords, and pale ties in groups of four. */
export function drawTatami(g: Graphics): void {
  const rnd = generator(7);
  g.rect(0, 0, TILE_W, TILE_H).fill(COLORS.table);
  for (let y = 0; y < TILE_H; y += 4) {
    const phase = rnd() * Math.PI * 2;
    const strong = (0.25 + rnd() * 0.35) * WEAVE_STRENGTH;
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
    g.rect(x - 4, 0, 8, TILE_H).fill({ color: COLORS.tableShade, alpha: 0.3 * WEAVE_STRENGTH });
    g.rect(x - 2.5, 0, 5, TILE_H).fill({ color: COLORS.tableStraw, alpha: 0.4 * WEAVE_STRENGTH });
    // One tie above and below the tile, so its edges match.
    for (let i = -1; i <= TILE_H / PERIOD; i++) {
      for (let k = 0; k < 4; k++) {
        const y = i * PERIOD + ((c * STEP) % PERIOD) + 10 + k * 5.4;
        const half = 13 + Math.sin(i * 2.1 + c + k * 1.7) * 1.2 * (i === -1 ? 0 : 1);
        g.poly([x - half, y + 1.6, x, y + 4, x + half, y + 1.6]).fill({
          color: COLORS.tableShade,
          alpha: 0.35 * WEAVE_STRENGTH,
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
        ]).fill({ color: COLORS.tableTie, alpha: 0.4 * WEAVE_STRENGTH });
      }
    }
  }
}

const EDGE_W = 16;

/** A strip of dark cloth with its fold and stitches, along one axis. */
function drawCloth(
  g: Graphics,
  strip: { x: number; y: number; w: number; h: number },
  seams: readonly number[],
  fold: number,
): void {
  const upright = strip.h > strip.w;
  const from = upright ? strip.y : strip.x;
  const to = from + Math.max(strip.w, strip.h);
  const line = (across: number, a: number, b: number) => {
    if (upright) g.moveTo(across, a).lineTo(across, b);
    else g.moveTo(a, across).lineTo(b, across);
  };
  // A soft shadow on the straw around it.
  g.rect(strip.x - 4, strip.y - 4, strip.w + 8, strip.h + 8).fill({
    color: COLORS.black,
    alpha: 0.08,
  });
  g.rect(strip.x, strip.y, strip.w, strip.h).fill(COLORS.tableEdge);
  line(fold, from, to);
  g.stroke({ width: 1.5, color: COLORS.black, alpha: 0.15 });
  for (const seam of seams) for (let p = from; p < to; p += 9) line(seam, p, p + 5);
  g.stroke({ width: 1.2, color: COLORS.tableStitch });
}

/**
 * Cloth along the left and right side of `area` (the whole screen) and across the middle, where two
 * mats meet at `divider`.
 */
export function drawEdges(
  g: Graphics,
  area: { x: number; y: number; w: number; h: number },
  divider: number,
): void {
  g.clear();
  const half = EDGE_W / 2;
  const top = divider - half;
  drawCloth(g, { x: area.x, y: top, w: area.w, h: EDGE_W }, [top + 3, top + EDGE_W - 3], divider);
  const right = area.x + area.w - EDGE_W;
  const left = area.x;
  drawCloth(
    g,
    { x: left, y: area.y, w: EDGE_W, h: area.h },
    [left + EDGE_W - 3],
    left + EDGE_W * 0.45,
  );
  drawCloth(g, { x: right, y: area.y, w: EDGE_W, h: area.h }, [right + 3], right + EDGE_W * 0.55);
}

/** The mat as one repeated texture; far larger than the design area, so it fills every screen. */
export function makeTatami(renderer: Renderer, tile: Graphics): TilingSprite {
  drawTatami(tile);
  const texture = renderer.generateTexture({
    target: tile,
    frame: new Rectangle(0, 0, TILE_W, TILE_H),
    // About one texel per pixel at the size it is shown, so the fine strands do not flicker.
    resolution: Math.ceil(devicePixelRatio) / 4,
    antialias: true,
  });
  tile.destroy();
  const mat = new TilingSprite({ texture, width: 1920 * 3, height: 1080 * 3 });
  mat.tileScale.set(WEAVE_SCALE);
  mat.position.set(-1920, -1080);
  mat.eventMode = 'none';
  return mat;
}

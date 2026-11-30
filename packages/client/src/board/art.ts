import type { ClassId } from '@card-game/engine';
import {
  Color,
  FillGradient,
  Matrix,
  type Graphics,
  type GraphicsContext,
  type Texture,
} from 'pixi.js';
import { topEdge, topPattern, type CardTop, type Pattern } from './patterns.ts';
import { COLORS } from './theme.ts';

type Pen = Graphics | GraphicsContext;

export function drawPattern(g: Pen, p: Pattern, color: number, alpha: number, width = 1.2): void {
  for (const l of p.lines) {
    g.moveTo(l[0] ?? 0, l[1] ?? 0);
    for (let i = 2; i < l.length; i += 2) g.lineTo(l[i] ?? 0, l[i + 1] ?? 0);
  }
  if (p.lines.length > 0) g.stroke({ width, color, alpha });
  for (const s of p.shapes) g.poly(s);
  if (p.shapes.length > 0) g.fill({ color, alpha });
}

/**
 * A sheet of paper with a patterned band on top. The parts do not overlap, so the sheet can be
 * faded as a whole.
 */
export function drawSheet(
  g: Pen,
  w: number,
  h: number,
  r: number,
  band: number,
  look: { paper: number; color: number; top: CardTop },
): void {
  const [x, y] = [-w / 2, -h / 2];
  // The band's lower edge, left to right; its shape tells minions, spells and Traps apart.
  const edge = topEdge(look.top.type, { x, y, w, h: band });
  const along = (from: 'left' | 'right') => {
    const n = edge.length / 2;
    for (let i = 0; i < n; i++) {
      const k = from === 'left' ? i : n - 1 - i;
      g.lineTo(edge[k * 2] ?? 0, edge[k * 2 + 1] ?? 0);
    }
  };
  g.moveTo(x, y + r)
    .quadraticCurveTo(x, y, x + r, y)
    .lineTo(x + w - r, y)
    .quadraticCurveTo(x + w, y, x + w, y + r);
  along('right');
  g.closePath().fill(look.color);
  g.moveTo(x, edge[1] ?? y);
  along('left');
  g.lineTo(x + w, y + h - r)
    .quadraticCurveTo(x + w, y + h, x + w - r, y + h)
    .lineTo(x + r, y + h)
    .quadraticCurveTo(x, y + h, x, y + h - r)
    .closePath()
    .fill(look.paper);
  const inset = r * 0.35;
  const box = { x: x + inset, y: y + inset, w: w - inset * 2, h: band - inset * 2 };
  drawPattern(g, topPattern(look.top, box), COLORS.paper, 0.3);
  g.roundRect(x, y, w, h, r).stroke({ width: 2, color: COLORS.ink });
}

/** Fades to ink towards the bottom, under a name. `stops`: where it starts, and half-way. */
export function nameShade(start: number, middle: number): FillGradient {
  const ink = new Color(COLORS.ink);
  return new FillGradient({
    type: 'linear',
    start: { x: 0, y: 0 },
    end: { x: 0, y: 1 },
    colorStops: [
      { offset: start, color: ink.setAlpha(0).toRgbaString() },
      { offset: middle, color: ink.setAlpha(0.8).toRgbaString() },
      { offset: 1, color: ink.setAlpha(0.95).toRgbaString() },
    ],
    textureSpace: 'local',
  });
}

export interface SheetPicture {
  texture: Texture;
  /** The part of the picture that fills the space, as fractions of its width. */
  crop: { x: number; y: number; w: number };
}

/**
 * A sheet of paper with a picture on its upper part, `band` high, or all over it. The picture's
 * lower edge has the shape of the card's type; the rim has the colour of its class.
 */
export function drawPictureSheet(
  g: Pen,
  w: number,
  h: number,
  r: number,
  band: number,
  look: { paper: number; color: number; top: CardTop },
  { texture, crop }: SheetPicture,
): void {
  const [x, y] = [-w / 2, -h / 2];
  const scale = w / (crop.w * texture.width);
  const matrix = new Matrix()
    .scale(scale, scale)
    .translate(x - crop.x * texture.width * scale, y - crop.y * texture.width * scale);
  const fill = { texture, matrix, textureSpace: 'global' } as const;
  if (band >= h) {
    g.roundRect(x, y, w, h, r).fill(fill);
    g.roundRect(x, y, w, h, r).fill(nameShade(0.45, 0.72));
  } else {
    const edge = topEdge(look.top.type, { x, y, w, h: band });
    const outline = () => {
      g.moveTo(x, y + r)
        .quadraticCurveTo(x, y, x + r, y)
        .lineTo(x + w - r, y)
        .quadraticCurveTo(x + w, y, x + w, y + r);
      for (let i = edge.length - 2; i >= 0; i -= 2) g.lineTo(edge[i] ?? 0, edge[i + 1] ?? 0);
      g.closePath();
    };
    g.roundRect(x, y, w, h, r).fill(look.paper);
    outline();
    g.fill(fill);
    outline();
    g.fill(nameShade(0.62, 0.84));
    g.moveTo(edge[0] ?? 0, edge[1] ?? 0);
    for (let i = 2; i < edge.length; i += 2) g.lineTo(edge[i] ?? 0, edge[i + 1] ?? 0);
    g.stroke({ width: 4, color: look.color, join: 'round' });
  }
  const rim = 4;
  g.roundRect(x + rim / 2, y + rim / 2, w - rim, h - rim, r - rim / 2).stroke({
    width: rim,
    color: look.color,
  });
  g.roundRect(x, y, w, h, r).stroke({ width: 2, color: COLORS.ink });
}

// ---------------------------------------------------------------------------
// Crests, lanterns, mats
// ---------------------------------------------------------------------------

/** Class crest in a ring of radius 26. */
export function drawCrest(g: Pen, cls: ClassId | null, ink: number, ground: number): void {
  const pen = { width: 3, color: ink, cap: 'round', join: 'round' } as const;
  g.circle(0, 0, 26).stroke(pen);
  switch (cls) {
    case 'ninja':
      // Masked face.
      g.circle(0, 0, 18).fill(ink);
      g.roundRect(-14, -8, 28, 11, 5).fill(ground);
      g.circle(-6, -2.5, 2.6).circle(6, -2.5, 2.6).fill(ink);
      break;
    case 'ronin':
      // Crossed blades.
      for (const s of [-1, 1]) {
        g.moveTo(-14 * s, -15)
          .quadraticCurveTo(2 * s, -2, 9 * s, 10)
          .stroke({ ...pen, width: 3.5 });
        g.moveTo(4 * s, 11)
          .lineTo(12 * s, 5)
          .moveTo(9 * s, 10)
          .lineTo(14 * s, 16)
          .stroke(pen);
      }
      break;
    case 'archer':
      // A fan of three arrows.
      for (const a of [-0.55, 0, 0.55]) {
        const [dx, dy] = [Math.sin(a), -Math.cos(a)];
        const [x, y] = [dx * 19, 13 + dy * 31];
        g.moveTo(0, 15).lineTo(x, y).stroke(pen);
        g.poly([
          x + dx * 3,
          y + dy * 3,
          x - dx * 6 - dy * 4.5,
          y - dy * 6 + dx * 4.5,
          x - dx * 6 + dy * 4.5,
          y - dy * 6 - dx * 4.5,
        ]).fill(ink);
      }
      break;
    case null:
      // Five petals.
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        g.circle(Math.cos(a) * 11, Math.sin(a) * 11, 7);
      }
      g.fill(ink);
      g.circle(0, 0, 4).fill(ground);
  }
}

/** A small paper lantern centred on (x, 0). */
export function drawLantern(g: Pen, x: number, state: 'lit' | 'spent' | 'locked'): void {
  g.ellipse(x, 0, 7.5, 10);
  if (state === 'locked') {
    g.stroke({ width: 1.2, color: COLORS.spiritFull, alpha: 0.35 });
    return;
  }
  g.fill(state === 'lit' ? COLORS.spiritFull : COLORS.spiritEmpty);
  g.moveTo(x - 6, -3.5)
    .lineTo(x + 6, -3.5)
    .moveTo(x - 6, 3.5)
    .lineTo(x + 6, 3.5);
  g.stroke({ width: 1, color: COLORS.table, alpha: 0.5 });
  g.roundRect(x - 3.5, -12.5, 7, 3, 1)
    .roundRect(x - 3.5, 9.5, 7, 3, 1)
    .fill(state === 'lit' ? COLORS.muted : COLORS.spiritEmpty);
}

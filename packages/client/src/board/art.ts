import type { ClassId } from '@card-game/engine';
import { type Graphics, GraphicsContext } from 'pixi.js';
import { CARD_H, CARD_W } from './board-layout.ts';
import {
  clampShape,
  topEdge,
  topPattern,
  type Box,
  type CardTop,
  type Pattern,
} from './patterns.ts';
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

// ---------------------------------------------------------------------------
// Card covers: original scenes in the manner of old flower cards. One scene per class, and one for
// the rival when both sides play the same class. A cover is a single picture and never depends on
// the card behind it.
// ---------------------------------------------------------------------------

const COVER: Box = { x: -CARD_W / 2 + 6, y: -CARD_H / 2 + 6, w: CARD_W - 12, h: CARD_H - 12 };

function disc(g: Pen, cx: number, cy: number, r: number, color: number): void {
  const points: number[] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    points.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.poly(clampShape(COVER, points)).fill(color);
}

/** A hill with a ragged pine edge and bright tips. */
function hill(g: Pen, cx: number, top: number, half: number): void {
  const bottom = COVER.y + COVER.h;
  const points: number[] = [cx - half, bottom];
  const tips: [number, number][] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = cx - half + t * half * 2;
    const y = bottom - Math.sin(t * Math.PI) ** 0.8 * (bottom - top);
    points.push(x, y + (i % 2 === 0 ? 5 : -5));
    if (i % 4 === 1) tips.push([x, y - 5]);
  }
  points.push(cx + half, bottom);
  g.poly(clampShape(COVER, points)).fill(COLORS.cardBackHill);
  for (const [x, y] of tips) {
    if (x < COVER.x + 4 || x > COVER.x + COVER.w - 4) continue;
    g.ellipse(x, y + 1, 2.2, 4).fill(COLORS.cardBackSpeck);
  }
}

function crane(g: Pen, x: number, y: number): void {
  const ink = { width: 2.2, color: COLORS.cardBackLine, cap: 'round', join: 'round' } as const;
  // Legs.
  g.moveTo(x - 2, y + 16)
    .lineTo(x - 4, y + 44)
    .moveTo(x + 5, y + 16)
    .lineTo(x + 8, y + 30)
    .lineTo(x + 2, y + 40)
    .stroke(ink);
  // Body, tail and neck.
  g.moveTo(x - 15, y - 4)
    .bezierCurveTo(x - 10, y - 16, x + 12, y - 12, x + 22, y + 8)
    .bezierCurveTo(x + 8, y + 22, x - 12, y + 18, x - 15, y - 4)
    .fill(COLORS.white)
    .stroke(ink);
  g.poly([x + 8, y - 2, x + 28, y + 6, x + 25, y + 14, x + 20, y + 20, x + 12, y + 13]).fill(
    COLORS.cardBackLine,
  );
  g.moveTo(x - 11, y - 6)
    .bezierCurveTo(x - 20, y - 22, x + 1, y - 28, x - 9, y - 44)
    .stroke({ ...ink, width: 7 });
  g.moveTo(x - 11, y - 6)
    .bezierCurveTo(x - 20, y - 22, x + 1, y - 28, x - 9, y - 44)
    .stroke({ ...ink, width: 3, color: COLORS.white });
  // Head.
  g.circle(x - 9, y - 46, 5.5)
    .fill(COLORS.white)
    .stroke(ink);
  g.ellipse(x - 9, y - 50, 4.5, 2.6).fill(COLORS.cardBackAccent);
  g.poly([x - 14, y - 48, x - 30, y - 43, x - 14, y - 43]).fill(COLORS.cardBackLine);
  // Feathers.
  g.moveTo(x - 6, y - 1)
    .quadraticCurveTo(x + 3, y + 5, x + 14, y + 4)
    .moveTo(x - 6, y + 6)
    .quadraticCurveTo(x + 2, y + 11, x + 11, y + 10)
    .stroke({ ...ink, width: 1.4 });
}

function goose(g: Pen, x: number, y: number, s: number): void {
  g.moveTo(x - 16 * s, y - 6 * s)
    .quadraticCurveTo(x - 6 * s, y - 8 * s, x, y)
    .quadraticCurveTo(x + 6 * s, y - 8 * s, x + 16 * s, y - 6 * s)
    .quadraticCurveTo(x + 7 * s, y - 2 * s, x, y + 6 * s)
    .quadraticCurveTo(x - 7 * s, y - 2 * s, x - 16 * s, y - 6 * s)
    .closePath()
    .fill(COLORS.cardBackLine);
}

function grass(g: Pen, x: number, height: number, lean: number): void {
  const bottom = COVER.y + COVER.h;
  g.moveTo(x, bottom)
    .quadraticCurveTo(x, bottom - height * 0.6, x + lean, bottom - height)
    .stroke({ width: 2, color: COLORS.cardBackLine, cap: 'round' });
  for (let i = 0; i < 5; i++) {
    const t = 0.72 + i * 0.07;
    g.ellipse(x + lean * t * t, bottom - height * t, 2, 4.5).fill(COLORS.cardBackSpeck);
  }
}

function ribbon(g: Pen, x: number, y: number): void {
  g.poly([x, y, x + 24, y + 5, x + 18, y + 92, x - 6, y + 87])
    .fill(COLORS.cardBackAccent)
    .stroke({ width: 1.5, color: COLORS.cardBackLine });
  // Three arrows, the archers' mark.
  for (const dy of [18, 42, 66]) {
    const ax = x + 10 - dy * 0.06;
    g.moveTo(ax, y + dy + 12)
      .lineTo(ax, y + dy - 4)
      .moveTo(ax - 5, y + dy + 2)
      .lineTo(ax, y + dy - 4)
      .lineTo(ax + 5, y + dy + 2)
      .stroke({ width: 2, color: COLORS.paper });
  }
}

function plum(g: Pen, x: number, y: number, r: number): void {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    g.circle(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.52)
      .fill(COLORS.cardBack)
      .stroke({ width: 1.4, color: COLORS.cardBackLine });
  }
  g.circle(x, y, r * 0.5).fill(COLORS.cardBack);
  g.circle(x, y, r * 0.22).fill(COLORS.cardBackAccent);
}

/** A branch that grows from the lower right corner up to the left. */
function branch(g: Pen): void {
  const wood = { color: COLORS.cardBackHill, cap: 'round', join: 'round' } as const;
  g.moveTo(64, 96)
    .bezierCurveTo(44, 50, 10, 66, 2, 30)
    .stroke({ ...wood, width: 11 });
  g.moveTo(2, 30)
    .bezierCurveTo(-4, 0, -38, 4, -42, -36)
    .stroke({ ...wood, width: 7 });
  g.moveTo(-42, -36)
    .quadraticCurveTo(-46, -56, -38, -76)
    .moveTo(0, 22)
    .bezierCurveTo(18, 0, 34, 2, 40, -34)
    .moveTo(22, 58)
    .bezierCurveTo(-8, 62, -26, 58, -44, 78)
    .stroke({ ...wood, width: 4 });
  g.moveTo(40, -34)
    .lineTo(36, -62)
    .moveTo(-32, -8)
    .lineTo(-52, 6)
    .moveTo(30, -2)
    .lineTo(52, -8)
    .stroke({ ...wood, width: 2.6 });
  plum(g, -40, -42, 13);
  plum(g, -14, 4, 14);
  plum(g, 38, -38, 13);
  plum(g, 24, 60, 14);
  plum(g, -40, 74, 12);
  plum(g, 50, -8, 8);
  // Buds.
  for (const [x, y] of [
    [-38, -78],
    [36, -64],
    [-53, 7],
    [8, 32],
  ] as const) {
    g.circle(x, y, 4.5).fill(COLORS.cardBack).stroke({ width: 1.4, color: COLORS.cardBackLine });
  }
}

export type Cover = ClassId | 'rival' | null;

/** Covers for `mine` and `theirs`; they always differ. */
export function coversFor(mine: ClassId | null, theirs: ClassId | null): [Cover, Cover] {
  return [mine, theirs === mine ? 'rival' : theirs];
}

function drawCover(g: Pen, cls: Cover): void {
  g.roundRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 10).fill(COLORS.cardBackLine);
  g.rect(COVER.x, COVER.y, COVER.w, COVER.h).fill(COLORS.cardBack);
  const right = COVER.x + COVER.w;
  switch (cls) {
    case 'ninja':
      // Moonlit grass.
      g.rect(COVER.x, COVER.y, COVER.w, COVER.h * 0.72).fill(COLORS.cardBackHill);
      disc(g, 14, -38, 40, COLORS.cardBack);
      disc(g, 14, -38, 33, COLORS.cardBackAccent);
      g.poly(clampShape(COVER, [-70, 46, -40, 24, 0, 40, 34, 18, 70, 34, 70, 110, -70, 110])).fill(
        COLORS.cardBack,
      );
      for (const [x, h, lean] of [
        [-54, 92, -8],
        [-40, 118, 12],
        [-20, 78, 8],
        [4, 104, -10],
        [26, 84, 10],
        [46, 112, -8],
        [58, 70, 6],
      ] as const) {
        grass(g, x, h, lean);
      }
      break;
    case 'ronin':
      disc(g, right - 8, COVER.y + 6, 52, COLORS.cardBackAccent);
      hill(g, -52, 8, 46);
      hill(g, 54, -14, 44);
      hill(g, 6, 62, 70);
      crane(g, 0, 18);
      break;
    case 'archer':
      hill(g, 46, 24, 54);
      hill(g, -40, 48, 56);
      ribbon(g, -46, -82);
      goose(g, 18, -66, 1.2);
      goose(g, 42, -34, 0.95);
      goose(g, 2, -24, 0.8);
      break;
    case 'rival':
      // A plum branch across the sun.
      g.rect(COVER.x, COVER.y, COVER.w, COVER.h).fill(COLORS.cardBackSpeck);
      disc(g, -8, -22, 46, COLORS.cardBackAccent);
      branch(g);
      break;
    case null:
      disc(g, 0, -26, 38, COLORS.cardBackAccent);
      hill(g, -46, 18, 52);
      hill(g, 44, 2, 50);
      hill(g, 2, 48, 66);
      break;
  }
}

const covers = new Map<Cover, GraphicsContext>();

/** Shared by every cover of the kind, so ten cards cost one drawing. */
export function coverContext(cls: Cover): GraphicsContext {
  let c = covers.get(cls);
  if (!c) {
    c = new GraphicsContext();
    drawCover(c, cls);
    covers.set(cls, c);
  }
  return c;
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
    g.stroke({ width: 1.2, color: COLORS.energyFull, alpha: 0.35 });
    return;
  }
  g.fill(state === 'lit' ? COLORS.energyFull : COLORS.energyEmpty);
  g.moveTo(x - 6, -3.5)
    .lineTo(x + 6, -3.5)
    .moveTo(x - 6, 3.5)
    .lineTo(x + 6, 3.5);
  g.stroke({ width: 1, color: COLORS.table, alpha: 0.5 });
  g.roundRect(x - 3.5, -12.5, 7, 3, 1)
    .roundRect(x - 3.5, 9.5, 7, 3, 1)
    .fill(state === 'lit' ? COLORS.muted : COLORS.energyEmpty);
}

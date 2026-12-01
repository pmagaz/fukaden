import type { CardDefinition, CardType } from '@card-game/engine';
import type { HeroId } from '../game-data.ts';

/** Traditional patterns as plain geometry (no PixiJS), clipped to a rectangle. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Flat x, y lists: `lines` are open polylines, `shapes` are filled polygons. */
export interface Pattern {
  lines: number[][];
  shapes: number[][];
}

/** The part of a segment inside the box, or null. */
export function clipLine(b: Box, x1: number, y1: number, x2: number, y2: number): number[] | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  for (const [p, q] of [
    [-dx, x1 - b.x],
    [dx, b.x + b.w - x1],
    [-dy, y1 - b.y],
    [dy, b.y + b.h - y1],
  ] as const) {
    if (p === 0) {
      if (q < 0) return null;
    } else if (p < 0) t0 = Math.max(t0, q / p);
    else t1 = Math.min(t1, q / p);
  }
  if (t0 >= t1) return null;
  return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
}

/** Keeps a polygon's points inside the box. */
export function clampShape(b: Box, points: readonly number[]): number[] {
  return points.map((v, i) =>
    i % 2 === 0 ? Math.min(b.x + b.w, Math.max(b.x, v)) : Math.min(b.y + b.h, Math.max(b.y, v)),
  );
}

/** Hemp leaf. */
export function asanoha(b: Box, size: number): Pattern {
  const lines: number[][] = [];
  const add = (x1: number, y1: number, x2: number, y2: number) => {
    const l = clipLine(b, x1, y1, x2, y2);
    if (l) lines.push(l);
  };
  const rowH = (size * Math.sqrt(3)) / 2;
  const rows = Math.ceil(b.h / rowH) + 1;
  const cols = Math.ceil(b.w / size) + 2;
  for (let r = -1; r < rows; r++) {
    for (let c = -1; c < cols; c++) {
      const x = b.x + c * size + (r % 2 === 0 ? 0 : size / 2);
      const y = b.y + r * rowH;
      // The two triangles right of this point; each joins its corners to its centre.
      for (const tri of [
        [x, y, x + size, y, x + size / 2, y + rowH],
        [x + size, y, x + size / 2, y + rowH, x + size * 1.5, y + rowH],
      ] as const) {
        const [ax, ay, bx, by, cx, cy] = tri;
        const mx = (ax + bx + cx) / 3;
        const my = (ay + by + cy) / 3;
        add(ax, ay, bx, by);
        add(bx, by, cx, cy);
        add(cx, cy, ax, ay);
        add(ax, ay, mx, my);
        add(bx, by, mx, my);
        add(cx, cy, mx, my);
      }
    }
  }
  return { lines, shapes: [] };
}

/** Sea waves: only the visible part of each overlapping circle. */
export function seigaiha(b: Box, r: number): Pattern {
  const lines: number[][] = [];
  const rowH = r / 2;
  const rows = Math.ceil(b.h / rowH) + 2;
  const cols = Math.ceil(b.w / (2 * r)) + 1;
  const hidden = (x: number, y: number, cx: number, cy: number) => {
    for (const [dx, dy] of [
      [-r, rowH],
      [r, rowH],
      [0, r],
      [-2 * r, r],
      [2 * r, r],
    ] as const) {
      if (Math.hypot(x - cx - dx, y - cy - dy) < r - 0.01) return true;
    }
    return false;
  };
  for (let row = 0; row <= rows; row++) {
    const cy = b.y + row * rowH;
    for (let c = 0; c <= cols; c++) {
      const cx = b.x + c * 2 * r + (row % 2 === 0 ? 0 : r);
      for (const k of [1, 0.66, 0.33]) {
        let run: number[] = [];
        for (let i = 0; i <= 24; i++) {
          const a = Math.PI + (i / 24) * Math.PI;
          const x = cx + Math.cos(a) * r * k;
          const y = cy + Math.sin(a) * r * k;
          const inside = x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
          if (inside && !hidden(x, y, cx, cy)) run.push(x, y);
          else {
            if (run.length >= 4) lines.push(run);
            run = [];
          }
        }
        if (run.length >= 4) lines.push(run);
      }
    }
  }
  return { lines, shapes: [] };
}

/** Scales: rows of triangles. */
export function uroko(b: Box, size: number): Pattern {
  const shapes: number[][] = [];
  const cols = Math.max(1, Math.round(b.w / size));
  const rows = Math.max(1, Math.round(b.h / (size * 0.8)));
  const w = b.w / cols;
  const h = b.h / rows;
  for (let r = 0; r < rows; r++) {
    const shift = r % 2 === 0 ? 0 : w / 2;
    for (let c = r % 2 === 0 ? 0 : -1; c < cols; c++) {
      const x = b.x + c * w + shift;
      const y = b.y + r * h;
      shapes.push(clampShape(b, [x, y + h, x + w / 2, y, x + w, y + h]));
    }
  }
  return { lines: [], shapes };
}

/** Arrow feathers. */
export function yabane(b: Box, size: number): Pattern {
  const shapes: number[][] = [];
  const cols = Math.max(1, Math.round(b.w / size));
  const w = b.w / cols;
  const step = size * 1.6;
  const slant = w * 0.5;
  for (let c = 0; c < cols; c++) {
    const x = b.x + c * w;
    const lean = c % 2 === 0 ? slant : -slant;
    for (let y = b.y - step; y < b.y + b.h + step; y += step) {
      const top = y + (c % 2 === 0 ? 0 : slant);
      const p = clampShape(b, [
        x,
        top,
        x + w,
        top + lean,
        x + w,
        top + lean + step / 2,
        x,
        top + step / 2,
      ]);
      // Skip feathers flattened against an edge.
      if (p[1] !== p[7] || p[3] !== p[5]) shapes.push(p);
    }
  }
  return { lines: [], shapes };
}

/** Linked rings. */
export function shippo(b: Box, r: number): Pattern {
  const lines: number[][] = [];
  const cols = Math.max(1, Math.round(b.w / r));
  const step = b.w / cols;
  const rows = Math.ceil(b.h / step) + 1;
  for (let row = 0; row <= rows; row++) {
    for (let c = 0; c <= cols; c++) {
      if ((row + c) % 2 === 1) continue;
      const cx = b.x + c * step;
      const cy = b.y + row * step;
      for (let i = 0; i < 24; i++) {
        const [a1, a2] = [(i / 24) * Math.PI * 2, ((i + 1) / 24) * Math.PI * 2];
        const l = clipLine(
          b,
          cx + Math.cos(a1) * step,
          cy + Math.sin(a1) * step,
          cx + Math.cos(a2) * step,
          cy + Math.sin(a2) * step,
        );
        if (l) lines.push(l);
      }
    }
  }
  return { lines, shapes: [] };
}

/** Basket weave: pairs of crossing bars. */
export function kagome(b: Box, size: number): Pattern {
  const lines: number[][] = [];
  const add = (x1: number, y1: number, x2: number, y2: number) => {
    const l = clipLine(b, x1, y1, x2, y2);
    if (l) lines.push(l);
  };
  const run = b.h / Math.sqrt(3);
  for (let x = b.x - run * 2; x < b.x + b.w + run * 2; x += size) {
    for (const dx of [0, 4]) {
      add(x + dx, b.y, x + dx + run, b.y + b.h);
      add(x + dx, b.y + b.h, x + dx + run, b.y);
    }
  }
  for (let y = b.y + size * 0.43; y < b.y + b.h; y += size * 0.87) {
    for (const dy of [0, 4]) add(b.x, y + dy, b.x + b.w, y + dy);
  }
  return { lines, shapes: [] };
}

/** Diamonds in a row, like a line of thrown blades. */
export function hishi(b: Box, size: number): Pattern {
  const shapes: number[][] = [];
  const cols = Math.max(1, Math.round(b.w / size));
  const w = b.w / cols;
  const rows = Math.max(1, Math.round(b.h / (w * 0.7)));
  const h = b.h / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = b.x + (c + 0.5) * w;
      const cy = b.y + (r + 0.5) * h;
      shapes.push([cx - w * 0.44, cy, cx, cy - h * 0.44, cx + w * 0.44, cy, cx, cy + h * 0.44]);
    }
  }
  return { lines: [], shapes };
}

/** Parallel sword cuts. */
export function cuts(b: Box, size: number): Pattern {
  const shapes: number[][] = [];
  for (let x = b.x - b.h * 0.2; x < b.x + b.w - size; x += size * 1.5) {
    const [l, r] = [Math.max(b.x, x), Math.min(b.x + b.w, x + b.h)];
    if (r - l < b.h * 0.5) continue;
    shapes.push([
      l,
      b.y + b.h,
      l + size * 0.2,
      b.y + b.h * 0.6,
      r,
      b.y,
      l + size * 0.55,
      b.y + b.h * 0.8,
    ]);
  }
  return { lines: [], shapes };
}

/** Tortoise shell: hexagons. */
export function kikko(b: Box, r: number): Pattern {
  const lines: number[][] = [];
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let c = 0; c * dx < b.w + r; c++) {
    for (let row = -1; row * dy < b.h + dy; row++) {
      const cx = b.x + c * dx;
      const cy = b.y + row * dy + (c % 2 === 0 ? 0 : dy / 2);
      for (const k of [1, 0.45]) {
        for (let i = 0; i < 6; i++) {
          const [a1, a2] = [(i / 3) * Math.PI, ((i + 1) / 3) * Math.PI];
          const l = clipLine(
            b,
            cx + Math.cos(a1) * r * k,
            cy + Math.sin(a1) * r * k,
            cx + Math.cos(a2) * r * k,
            cy + Math.sin(a2) * r * k,
          );
          if (l) lines.push(l);
        }
      }
    }
  }
  return { lines, shapes: [] };
}

export interface CardTop {
  cls: HeroId | null;
  type: CardType;
}

export const cardTop = (card: CardDefinition): CardTop => ({
  cls: card.boss ?? (card.class === undefined || card.class === 'neutral' ? null : card.class),
  type: card.type,
});

/** Every kind of card has its own pattern: class by class, minions and spells and Traps apart. */
export function topPattern({ cls, type }: CardTop, b: Box): Pattern {
  switch (cls) {
    case 'ninja':
      if (type === 'trap') return hishi(b, 16);
      return type === 'spell' ? kagome(b, 22) : asanoha(b, 26);
    case 'ronin':
      return type === 'minion' ? uroko(b, 14) : cuts(b, 14);
    case 'archer':
      return type === 'minion' ? yabane(b, 13) : kikko(b, 12);
    case 'old_fox':
      if (type === 'trap') return hishi(b, 22);
      return type === 'spell' ? kagome(b, 16) : uroko(b, 19);
    case 'mountain':
      return type === 'minion' ? kikko(b, 17) : seigaiha(b, 10);
    case 'witch':
      return type === 'minion' ? asanoha(b, 19) : shippo(b, 17);
    case null:
      return type === 'minion' ? seigaiha(b, 14) : shippo(b, 12);
  }
}

/**
 * Lower edge of the band, left to right: straight for minions, scalloped for spells, saw-toothed
 * for Traps.
 */
export function topEdge(type: CardType, b: Box): number[] {
  const y = b.y + b.h;
  if (type === 'minion') return [b.x, y, b.x + b.w, y];
  const points: number[] = [];
  const n = type === 'spell' ? 6 : 10;
  const steps = type === 'spell' ? 8 : 2;
  for (let i = 0; i <= n * steps; i++) {
    const t = (i % steps) / steps;
    const drop = type === 'spell' ? Math.sin(t * Math.PI) * 7 : t * 2 * 7;
    points.push(b.x + (i / (n * steps)) * b.w, y - 4 + drop);
  }
  return points;
}

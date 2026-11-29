/** Geometry of the petals drifting between the two sides (no PixiJS). Always the same drift. */
export interface Petal {
  x: number;
  y: number;
  /** Length, from specks far away to large petals close to the viewer. */
  size: number;
  turn: number;
  /** Width against length: 1 = seen from above, near 0 = edge on. */
  open: number;
  /** Sideways bend along the length. */
  bend: number;
  /** Which side the light falls on. */
  light: 1 | -1;
  /** 0 = far, 1 = near. */
  depth: number;
}

/** Small seeded random generator, so drawings are the same every time. */
export function generator(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A thin, level drift from x1 to x2 around `y`. */
export function drift(x1: number, x2: number, y: number, count = 120): Petal[] {
  const rnd = generator(41);
  const bell = () => (rnd() + rnd() + rnd()) / 1.5 - 1;
  const petals: Petal[] = [];
  for (let i = 0; i < count; i++) {
    // Evenly along the line with some jitter, so there are no holes and no heaps.
    const t = (i + 0.5 + (rnd() - 0.5) * 2.6) / count;
    const depth = rnd() ** 3;
    petals.push({
      x: x1 + t * (x2 - x1),
      y: y + bell() * 13,
      size: 3 + depth * 14 + rnd() * 2,
      turn: bell() * (rnd() < 0.35 ? 3 : 0.8),
      open: 0.3 + rnd() * 0.6,
      bend: bell() * 0.45,
      light: rnd() < 0.7 ? -1 : 1,
      depth,
    });
  }
  // Far ones first, so near ones lie on top.
  return petals.sort((a, b) => a.depth - b.depth);
}

/**
 * Outline of a petal: narrow stem, broad round tip with a small notch. `scale` < 1 gives a smaller
 * petal inside it, towards the lit tip; a few of these make a soft shade.
 */
export function outline(p: Petal, scale = 1): number[] {
  const steps = p.size < 7 ? 6 : 12;
  const [cos, sin] = [Math.cos(p.turn), Math.sin(p.turn)];
  const inset = 1 - scale;
  const points: number[] = [];
  const add = (t: number, side: 1 | -1, along = 0) => {
    const width = p.size * p.open * 0.5 * t ** 0.75 * Math.sqrt(Math.max(0, 1 - t ** 4)) * 1.25;
    const x = ((t - 0.5) * scale + inset * 0.22 + along) * p.size;
    const y =
      side * width * scale +
      p.light * inset * p.size * p.open * 0.14 +
      Math.sin(t * Math.PI * 0.9) * p.bend * p.size * 0.3;
    points.push(p.x + x * cos - y * sin, p.y + x * sin + y * cos);
  };
  for (let i = 0; i < steps; i++) add(i / steps, 1);
  add(0.985, 1);
  add(1, 1, -0.07 * scale);
  add(0.985, -1);
  for (let i = steps - 1; i > 0; i--) add(i / steps, -1);
  return points;
}

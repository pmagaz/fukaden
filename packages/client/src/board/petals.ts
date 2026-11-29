/** Geometry of cherry petals (no PixiJS). Always the same petals. */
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

/** A petal (centred on 0, 0) and how it falls through a screen. */
export interface FallingPetal {
  petal: Petal;
  /** Where it starts, in % of the width. */
  left: number;
  opacity: number;
  /** Time to fall, and to tumble once, in seconds. */
  seconds: number;
  tumble: number;
  /** Negative, so petals are already on their way when the screen opens. */
  delay: number;
  /** Sideways travel in % of the width, and swing in pixels. */
  drift: number;
  sway: number;
}

/** Near petals are larger, brighter and faster than far ones. */
export function fallingPetals(count: number): FallingPetal[] {
  const rnd = generator(41);
  const bell = () => (rnd() + rnd() + rnd()) / 1.5 - 1;
  return Array.from({ length: count }, (_, i) => {
    const depth = rnd() ** 1.6;
    const seconds = 19 - depth * 9 + rnd() * 3;
    return {
      petal: {
        x: 0,
        y: 0,
        size: 9 + depth * 21 + rnd() * 3,
        turn: bell() * 3,
        open: 0.45 + rnd() * 0.5,
        bend: bell() * 0.45,
        light: rnd() < 0.7 ? -1 : 1,
      },
      left: -8 + ((i + rnd()) / count) * 108,
      opacity: 0.35 + depth * 0.55,
      seconds,
      tumble: 4 + rnd() * 5,
      delay: -rnd() * seconds,
      drift: 4 + depth * 8 + bell() * 4,
      sway: 14 + rnd() * 30,
    };
  });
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

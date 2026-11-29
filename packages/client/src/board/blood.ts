import { generator } from './petals.ts';

/**
 * Pixel blood that sprays along +x from the point of impact (0, 0): short animations drawn frame by
 * frame on a coarse grid (no PixiJS). Always the same frames.
 */
export type BloodLevel = 'light' | 'medium' | 'heavy';
/** `tone`: 0 dark edge, 1 red, 2 bright core. */
export interface BloodCell {
  x: number;
  y: number;
  tone: 0 | 1 | 2;
}

/** Size of one cell on the board. */
export const BLOOD_PIXEL = 5;
export const BLOOD_FRAMES: Record<BloodLevel, number> = { light: 8, medium: 8, heavy: 10 };

/** How hard a hit bleeds: by its damage, and always fully when it kills. */
export function bloodLevel(amount: number, kills: boolean): BloodLevel {
  if (kills || amount >= 3) return 'heavy';
  return amount === 2 ? 'medium' : 'light';
}

/** How one spray is turned: sideways, never twice quite the same. */
export interface BloodPose {
  /** 1 = left to right, -1 = right to left. */
  side: 1 | -1;
  /** Upside down or not. */
  flip: 1 | -1;
  /** Slope in radians. */
  tilt: number;
  size: number;
}

/** Closer than this, the source counts as straight above or below. */
const IN_LINE = 60;
const MAX_TILT = 0.4;

/** `dx`: from the source to the target. Blood follows the hit; from straight ahead, either way. */
export function bloodPose(dx: number, random: () => number = Math.random): BloodPose {
  const either = (): 1 | -1 => (random() < 0.5 ? 1 : -1);
  return {
    side: Math.abs(dx) < IN_LINE ? either() : dx > 0 ? 1 : -1,
    flip: either(),
    tilt: (random() * 2 - 1) * MAX_TILT,
    size: 0.9 + random() * 0.35,
  };
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (v: number) => 1 - (1 - clamp(v)) ** 3;

/** Uneven strands: how far each ray of a burst reaches, by its direction. */
const STRANDS = [0.62, 0.95, 0.7, 1, 0.8, 0.55, 0.9, 1, 0.68, 0.86, 0.6, 0.98, 0.75];

/** The solid part: > 0 inside, up to 1 at its core. `t` runs from 0 to 1. */
function density(level: BloodLevel, x: number, y: number, t: number): number {
  switch (level) {
    case 'light': {
      // One thin cut of blood with two finer streaks that bend away from it.
      const reach = 10 + 16 * easeOut(t * 3);
      const along = (x - reach * 0.5) / (reach * 0.6);
      if (Math.abs(along) >= 1) return 0;
      const taper = 1 - along * along;
      const main = 1 - Math.abs(y + along * 1.2) / (3.2 * taper * (1 - t * 0.5));
      const upper = 1 - Math.abs(y + 5 + x * x * 0.012) / (1.2 * taper);
      const lower = 1 - Math.abs(y - 6 - x * 0.2) / (0.9 * taper);
      return Math.max(main, upper * 0.6, lower * 0.5);
    }
    case 'medium': {
      // A thick splash that swings up and curls forward.
      const grown = easeOut(t * 2.2);
      let best = 0;
      for (let i = 0; i <= 22; i++) {
        const s = i / 22;
        if (s > grown) break;
        const cx = 1 + s * 25 - Math.max(0, s - 0.8) * 22;
        const cy = 6 - 15 * Math.sin(s * 2.6) + t * 3;
        const lump = 1 + 0.3 * Math.sin(i * 2.3);
        const r = (0.8 + 4.8 * Math.sin(Math.PI * Math.min(1, s * 0.95) ** 1.5)) * lump;
        best = Math.max(best, 1 - Math.hypot(x - cx, y - cy) / (r * (1 - t * 0.3)));
      }
      return best;
    }
    case 'heavy': {
      // A burst of uneven strands out of the wound, torn off behind.
      const reach = 10 + 26 * easeOut(t * 2.6);
      const back = reach * clamp((t - 0.25) * 1.3);
      if (x < back || x < 0) return 0;
      const ray = y / (x * 0.5 + 0.8);
      if (Math.abs(ray) >= 1) return 0;
      const strand = STRANDS[Math.floor((ray + 1) * 0.5 * STRANDS.length)] ?? 0;
      const tip = reach * strand * (1 - ray * ray * 0.3);
      if (x > tip) return 0;
      return (1 - Math.abs(ray)) * Math.min(1, (tip - x) / 6 + 0.3);
    }
  }
}

const DROPS: Record<BloodLevel, number> = { light: 34, medium: 80, heavy: 150 };
const SPREAD: Record<BloodLevel, number> = { light: 0.8, medium: 0.85, heavy: 0.65 };
const REACH: Record<BloodLevel, number> = { light: 34, medium: 34, heavy: 52 };
/** When the solid part starts to break up, and how fast. */
const BREAK: Record<BloodLevel, readonly [number, number]> = {
  light: [0.12, 1.9],
  medium: [0.4, 1.6],
  heavy: [0.28, 1.5],
};

export function bloodFrames(level: BloodLevel): BloodCell[][] {
  const rnd = generator(level.length * 31);
  const noise: number[] = [];
  for (let i = 0; i < 64 * 64; i++) noise.push(rnd());
  const drops = Array.from({ length: DROPS[level] }, () => ({
    angle: (rnd() + rnd() - 1) * SPREAD[level],
    reach: REACH[level] * (0.35 + rnd() * 0.65),
    start: 0.08 + rnd() * 0.25,
    end: 0.6 + rnd() * 0.6,
    big: rnd() < 0.4,
    tone: rnd() < 0.5 ? 0 : 1,
  }));
  const count = BLOOD_FRAMES[level];
  const [from, speed] = BREAK[level];
  return Array.from({ length: count }, (_, f) => {
    const t = f / (count - 1);
    const gone = clamp((t - from) * speed);
    const cells = new Map<string, BloodCell>();
    const put = (x: number, y: number, tone: 0 | 1 | 2) => cells.set(`${x},${y}`, { x, y, tone });
    for (const d of drops) {
      if (t < d.start || t > d.end) continue;
      const dist = d.reach * easeOut(((t - d.start) / (1 - d.start)) * 1.2);
      const x = Math.round(Math.cos(d.angle) * dist);
      const y = Math.round(Math.sin(d.angle) * dist);
      const tone = t > 0.6 ? 0 : (d.tone as 0 | 1);
      put(x, y, tone);
      if (d.big && t < 0.7) {
        put(x + 1, y, tone);
        if (t < 0.45) put(x, y + 1, tone);
      }
    }
    for (let y = -24; y <= 24; y++) {
      for (let x = -4; x <= 40; x++) {
        const v = density(level, x, y, t);
        const n = noise[(y + 24) * 64 + x + 4] ?? 0;
        // Ragged edges.
        if (v <= n * 0.14) continue;
        // The edges go first.
        if (gone > 0 && n * 0.8 + v * 0.2 < gone) continue;
        const shade = v + (n - 0.5) * 0.35 - t * 0.4;
        put(x, y, shade > 0.5 ? 2 : shade > 0.22 ? 1 : 0);
      }
    }
    return [...cells.values()];
  });
}

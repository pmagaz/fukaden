/**
 * Blood from the point of impact (0, 0), as drops in flight (no PixiJS). Every
 * spray is made anew, so no two look the same. Heroes' hits spray sideways (`makeSpray`); minions' hits only
 * fling a few drops (`makeFleck`).
 */
export type BloodLevel = 'light' | 'medium' | 'heavy';
/** 0 dark, 1 red, 2 bright. */
export type BloodTone = 0 | 1 | 2;

interface Drop {
  /** Where it leaves, from the point of impact. */
  x: number;
  y: number;
  /** Launch direction in radians; 0 = along +x. */
  angle: number;
  /** How far it flies, before it falls. */
  reach: number;
  radius: number;
  /** When it leaves and when it is gone, 0…1. */
  start: number;
  end: number;
  tone: BloodTone;
  /** How far it falls, against a drop of a spray. */
  weight: number;
}

export interface Spray {
  /** 1 = left to right, -1 = right to left. */
  side: 1 | -1;
  drops: Drop[];
}

/** A drop at one moment: a round head and a tail pointing back along its flight. */
export interface DropShape {
  x: number;
  y: number;
  radius: number;
  tailX: number;
  tailY: number;
  tone: BloodTone;
}

/** How hard a hit bleeds: by its damage, and always fully when it kills. */
export function bloodLevel(amount: number, kills: boolean): BloodLevel {
  if (kills || amount >= 3) return 'heavy';
  return amount === 2 ? 'medium' : 'light';
}

/** Closer than this, the source counts as straight above or below. */
const IN_LINE = 60;

/** Blood follows the hit (`dx`: from the source to the target); from straight ahead, either way. */
export function bloodSide(dx: number, random: () => number): 1 | -1 {
  if (Math.abs(dx) >= IN_LINE) return dx > 0 ? 1 : -1;
  return random() < 0.5 ? 1 : -1;
}

const LOOK = {
  /** Half of a light hit: a minion that survives a hero's. */
  scratch: { drops: 9, reach: 42, radius: [0.6, 1.4], jets: 2, spread: 0.4, sweep: 0.05 },
  /** A few thin jets. */
  light: { drops: 18, reach: 62, radius: [0.7, 1.9], jets: 3, spread: 0.5, sweep: 0.05 },
  /** A fan that swings round while it sprays. */
  medium: { drops: 34, reach: 84, radius: [0.8, 2.7], jets: 0, spread: 0.28, sweep: 1.1 },
  /** A wide burst with heavy drops. */
  heavy: { drops: 62, reach: 118, radius: [0.8, 3.6], jets: 5, spread: 0.62, sweep: 0.1 },
  /** The thin jets of a light hit, a little smaller: for minions killed by minions. */
  death: { drops: 16, reach: 54, radius: [0.7, 1.8], jets: 3, spread: 0.5, sweep: 0.05 },
} as const;

export function makeSpray(
  level: BloodLevel | 'scratch' | 'death',
  side: 1 | -1,
  random: () => number = Math.random,
): Spray {
  const look = LOOK[level];
  const tilt = (random() - 0.6) * 0.5;
  const swing = random() < 0.5 ? 1 : -1;
  const jets = Array.from({ length: look.jets }, () => (random() * 2 - 1) * look.spread);
  const size = 0.85 + random() * 0.3;
  const drops = Array.from({ length: look.drops }, (_, i): Drop => {
    const s = i / look.drops;
    const jet = jets.length > 0 && random() < 0.65 ? jets[i % jets.length] : undefined;
    const aim =
      jet === undefined
        ? (random() + random() - 1) * look.spread * 1.2
        : jet + (random() - 0.5) * 0.09;
    // Most drops are small; a few are big and fly less far.
    const big = random() ** 2.2;
    const [min, max] = look.radius;
    const start = s * (look.sweep > 0.5 ? 0.3 : 0.12) + random() * 0.06;
    const tone = random();
    return {
      x: 0,
      y: 0,
      weight: 1,
      angle: tilt + aim + swing * look.sweep * (0.5 - s),
      reach: look.reach * size * (0.3 + random() * 0.7) * (1 - big * 0.25),
      radius: min + (max - min) * big,
      start,
      end: Math.min(1, start + 0.5 + random() * 0.4),
      tone: tone < 0.45 ? 0 : tone < 0.9 ? 1 : 2,
    };
  });
  return { side, drops };
}

/** The line a blade draws through the point of impact, in the order it is drawn. */
export interface Cut {
  angle: number;
  length: number;
}

/** Always fewer, smaller and shorter than the lightest spray of a hero. */
const FLECK = {
  light: { drops: 5, reach: 26, radius: [0.6, 1.2] },
  medium: { drops: 8, reach: 32, radius: [0.6, 1.4] },
  heavy: { drops: 12, reach: 40, radius: [0.6, 1.7] },
} as const;

/**
 * The little blood of a minion's hit. A cut lets drops go along its line, one after the other as
 * the blade passes; a blow (`cut` null) knocks them away at once, along `direction`.
 */
export function makeFleck(
  level: BloodLevel,
  direction: number,
  cut: Cut | null,
  random: () => number = Math.random,
): Spray {
  const look = FLECK[level];
  const drops = Array.from({ length: look.drops }, (_, i): Drop => {
    const along = (i + random()) / look.drops;
    const big = random() ** 2;
    const [min, max] = look.radius;
    const off = cut ? (along - 0.5) * cut.length * 0.55 : 0;
    const start = cut ? along * 0.22 : random() * 0.06;
    const aim = cut
      ? cut.angle + (random() < 0.5 ? -1 : 1) * (0.2 + random() * 0.7)
      : direction + (random() + random() - 1) * 1.1;
    const tone = random();
    return {
      x: cut ? Math.cos(cut.angle) * off : (random() - 0.5) * 10,
      y: cut ? Math.sin(cut.angle) * off : (random() - 0.5) * 10,
      angle: aim,
      reach: look.reach * (0.35 + random() * 0.65),
      radius: min + (max - min) * big,
      start,
      end: start + 0.4 + random() * 0.35,
      tone: tone < 0.55 ? 0 : 1,
      weight: cut ? 1 : 1.6,
    };
  });
  return { side: 1, drops };
}

const FALL = 34;
/** Longest tail, against the reach of the drop. */
const TAIL = 0.34;

/** The drops in flight at `t` (0…1), dark ones first. */
export function sprayAt(spray: Spray, t: number): DropShape[] {
  const shapes: DropShape[] = [];
  for (const d of spray.drops) {
    if (t < d.start || t >= d.end) continue;
    const life = (t - d.start) / (d.end - d.start);
    const at = (u: number) => {
      const out = d.reach * (1 - (1 - u) ** 2.4);
      return {
        x: (d.x + Math.cos(d.angle) * out) * spray.side,
        y: d.y + Math.sin(d.angle) * out + FALL * d.weight * u * u * (0.4 + d.radius * 0.2),
      };
    };
    const head = at(life);
    // The tail is where the drop was a moment ago: long while it is fast, gone when it slows.
    const tail = at(Math.max(0, life - TAIL * (1 - life)));
    const thin = life < 0.6 ? 1 : 1 - (life - 0.6) / 0.4;
    shapes.push({
      x: head.x,
      y: head.y,
      radius: d.radius * thin,
      tailX: tail.x,
      tailY: tail.y,
      tone: d.tone,
    });
  }
  return shapes.sort((a, b) => a.tone - b.tone);
}

/** A drop's outline as a polygon: round at the head, pointed at the tail. */
export function dropOutline(s: DropShape): number[] {
  const back = Math.atan2(s.tailY - s.y, s.tailX - s.x);
  const points: number[] = [s.tailX, s.tailY];
  const steps = 10;
  // Round the head, from one side of the tail to the other.
  for (let i = 0; i <= steps; i++) {
    const a = back + Math.PI * 0.45 + (i / steps) * Math.PI * 1.1;
    points.push(s.x + Math.cos(a) * s.radius, s.y + Math.sin(a) * s.radius);
  }
  return points;
}

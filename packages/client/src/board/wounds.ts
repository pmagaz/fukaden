/**
 * How a minion falls when a weapon kills it: blades cut it in two, arrows, stars and spikes leave
 * holes, blows shatter it. Spells without a weapon leave no wound. All points are local to the
 * minion, whose centre is (0, 0).
 */
import type { FxStyle } from '@card-game/engine';

/** A flat list of x, y. */
export type Outline = number[];

export type Wound =
  | { kind: 'cut'; angle: number }
  | { kind: 'shatter' }
  | {
      kind: 'hole';
      holes: Outline[];
      /** The way the weapon flew, in radians. */
      angle: number;
    };

/** A part of a broken minion and where it goes. */
export interface Piece {
  outline: Outline;
  dx: number;
  dy: number;
  rotation: number;
}

type Random = () => number;

/** Larger than any minion, so outlines reach past its edges. */
const FAR = 320;
const SHARDS = 5;

/** A hole with a torn edge. */
function tornHole(x: number, y: number, radius: number, random: Random): Outline {
  const points = 10;
  return Array.from({ length: points }, (_, i) => {
    const a = (i / points) * Math.PI * 2;
    const r = radius * (0.82 + random() * 0.36);
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  }).flat();
}

/** The print of a four-pointed throwing star. */
function starHole(x: number, y: number, turn: number): Outline {
  return Array.from({ length: 8 }, (_, i) => {
    const a = turn + (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? 30 : 11;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  }).flat();
}

/**
 * The wound of a hit in `style`. `cut`: the angle of the line that a blade drew, if it did;
 * `angle`: the way the weapon flew; `at`: where it struck.
 */
export function woundOf(
  style: FxStyle,
  cut: number | null,
  angle: number,
  at: { x: number; y: number },
  random: Random = Math.random,
): Wound | null {
  if (cut !== null) return { kind: 'cut', angle: cut };
  switch (style) {
    case 'arrow':
    case 'arrow_volley':
    case 'arrow_rain':
    case 'arrow_pierce':
    case 'arrow_pin':
      return { kind: 'hole', holes: [tornHole(at.x, at.y, 17, random)], angle };
    case 'thrown_star':
      return { kind: 'hole', holes: [starHole(at.x, at.y, random() * Math.PI)], angle };
    case 'trap_caltrops':
      return {
        kind: 'hole',
        holes: [
          tornHole(-28, 26, 9, random),
          tornHole(2, 6, 10, random),
          tornHole(27, 30, 9, random),
        ],
        angle: -Math.PI / 2,
      };
    case 'thrust':
      return { kind: 'hole', holes: [tornHole(at.x, at.y, 14, random)], angle };
    case 'blunt':
      return { kind: 'shatter' };
    default:
      return null;
  }
}

/** The two halves on either side of a cut through the centre; they slide apart along it. */
export function cutPieces(angle: number): Piece[] {
  const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
  const [nx, ny] = [-uy, ux];
  return ([-1, 1] as const).map((side) => {
    const [ox, oy] = [nx * side * FAR, ny * side * FAR];
    return {
      outline: [
        [-ux * FAR, -uy * FAR],
        [ux * FAR, uy * FAR],
        [ux * FAR + ox, uy * FAR + oy],
        [-ux * FAR + ox, -uy * FAR + oy],
      ].flat(),
      dx: side * (nx * 34 - ux * 10),
      dy: side * (ny * 34 - uy * 10) + 6,
      rotation: -side * 0.1,
    };
  });
}

/** Shards around a point near the centre, thrown outwards. */
export function shatterPieces(random: Random = Math.random): Piece[] {
  const [cx, cy] = [(random() - 0.5) * 30, (random() - 0.5) * 30];
  const turn = random() * Math.PI * 2;
  const edges = Array.from(
    { length: SHARDS },
    (_, i) => turn + ((i + (random() - 0.5) * 0.4) / SHARDS) * Math.PI * 2,
  );
  return edges.map((a, i) => {
    const b = i + 1 < SHARDS ? (edges[i + 1] ?? a) : (edges[0] ?? a) + Math.PI * 2;
    const mid = (a + b) / 2;
    return {
      outline: [
        cx,
        cy,
        ...[a, mid, b].flatMap((t) => [cx + Math.cos(t) * FAR, cy + Math.sin(t) * FAR]),
      ],
      dx: Math.cos(mid) * 34,
      dy: Math.sin(mid) * 30 + 14,
      rotation: (random() - 0.5) * 0.5,
    };
  });
}

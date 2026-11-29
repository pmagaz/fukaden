import { describe, expect, it } from 'vitest';
import { cutPieces, shatterPieces, woundOf, type Outline } from './wounds.ts';

const AT = { x: 0, y: 0 };

/** Even-odd test. */
function inside(outline: Outline, x: number, y: number): boolean {
  let hit = false;
  const n = outline.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi = 0, yi = 0] = outline.slice(i * 2);
    const [xj = 0, yj = 0] = outline.slice(j * 2);
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

describe('woundOf', () => {
  it('cuts with blades, whatever the style that drew the line', () => {
    expect(woundOf('slash_horizontal', 0, 1, AT)).toEqual({ kind: 'cut', angle: 0 });
    expect(woundOf('thrown_star', 0.5, 1, AT)).toEqual({ kind: 'cut', angle: 0.5 });
  });

  it.each([
    'arrow',
    'arrow_volley',
    'arrow_rain',
    'arrow_pierce',
    'arrow_pin',
    'thrown_star',
    'thrust',
  ] as const)('%s leaves one hole where it struck', (style) => {
    const w = woundOf(style, null, 0, { x: 12, y: -8 });
    if (w?.kind !== 'hole') throw new Error('no hole');
    expect(w.holes).toHaveLength(1);
    expect(inside(w.holes[0] ?? [], 12, -8)).toBe(true);
  });

  it('Caltrops leave several holes and blows shatter', () => {
    expect(woundOf('trap_caltrops', null, 0, AT)).toMatchObject({ kind: 'hole' });
    expect(woundOf('blunt', null, 0, AT)).toEqual({ kind: 'shatter' });
  });

  it.each(['magic', 'smoke', 'poison', 'trap_feint', 'trap_throw'] as const)(
    '%s is no weapon',
    (style) => {
      expect(woundOf(style, null, 0, AT)).toBeNull();
    },
  );
});

describe('pieces', () => {
  it.each([
    ['a horizontal cut', cutPieces(0)],
    ['a vertical cut', cutPieces(Math.PI / 2)],
    ['a diagonal cut', cutPieces((Math.PI * 3) / 4)],
    ['a blow', shatterPieces(seeded(3))],
    ['another blow', shatterPieces(seeded(99))],
  ])('of %s cover the minion exactly once', (_, pieces) => {
    for (let x = -69.3; x < 70; x += 11) {
      for (let y = -79.7; y < 80; y += 13) {
        expect(pieces.filter((p) => inside(p.outline, x, y))).toHaveLength(1);
      }
    }
  });

  it('move away from each other', () => {
    const [a, b] = cutPieces((Math.PI * 3) / 4);
    expect(Math.sign(a?.dx ?? 0)).toBe(-Math.sign(b?.dx ?? 0));
  });
});

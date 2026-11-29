import { Container, Graphics } from 'pixi.js';
import type { IconName } from './effect-icons.ts';
import { COLORS, ICON_COLORS } from './theme.ts';
import { makeNumber } from './text.ts';

const R = 15;
const INK = COLORS.white;
const line = { width: 2.5, color: INK, cap: 'round', join: 'round' } as const;

/** A four-bladed throwing star with swept blades and a hole in the middle. */
export function drawShuriken(g: Graphics, radius: number, ink: number, hole: number): Graphics {
  const points: number[] = [];
  for (let i = 0; i < 4; i++) {
    const tip = (i * Math.PI) / 2 - Math.PI / 2;
    points.push(Math.cos(tip) * radius, Math.sin(tip) * radius);
    // The inner corner sits close to the tip's trailing side, so the blades look swept.
    const inner = tip + Math.PI / 2 - 0.5;
    points.push(Math.cos(inner) * radius * 0.4, Math.sin(inner) * radius * 0.4);
  }
  return g
    .poly(points)
    .fill(ink)
    .circle(0, 0, radius * 0.17)
    .fill(hole);
}

/** Simple original shapes, drawn inside a circle of radius 15. */
const DRAW: Record<IconName, (g: Graphics) => void> = {
  // Shield.
  guard: (g) =>
    g
      .moveTo(0, -9)
      .lineTo(8, -6)
      .lineTo(7, 2)
      .quadraticCurveTo(5, 7, 0, 10)
      .quadraticCurveTo(-5, 7, -7, 2)
      .lineTo(-8, -6)
      .closePath()
      .fill(INK),
  // Charm pouch tied with a bow, with a flower on it.
  omamori: (g) => {
    g.ellipse(-4.5, -8, 4, 2.2)
      .ellipse(4.5, -8, 4, 2.2)
      .stroke({ ...line, width: 1.8 })
      .poly([-3, -6, 3, -6, 8, 0, 5.5, 11, -5.5, 11, -8, 0])
      .fill(INK);
    for (let i = 0; i < 5; i++) {
      const turn = (i * Math.PI * 2) / 5 - Math.PI / 2;
      g.circle(Math.cos(turn) * 2.6, 3 + Math.sin(turn) * 2.6, 1.6);
    }
    g.fill(ICON_COLORS.omamori);
  },
  // Lightning bolt.
  charge: (g) => g.poly([2, -10, -6, 2, -1, 2, -2, 10, 6, -3, 1, -3]).fill(INK),
  // Double chevron.
  rush: (g) =>
    g
      .moveTo(-6, -6)
      .lineTo(0, 0)
      .lineTo(-6, 6)
      .moveTo(1, -6)
      .lineTo(7, 0)
      .lineTo(1, 6)
      .stroke(line),
  // Two parallel cuts.
  twin_strike: (g) =>
    g.poly([4, -10, 0, 1, -8, 7, -3, -2]).poly([9, -6, 6, 5, -3, 10, 2, 2]).fill(INK),
  // Eye with a slash.
  stealth: (g) =>
    g
      .moveTo(-9, 0)
      .quadraticCurveTo(0, -9, 9, 0)
      .quadraticCurveTo(0, 9, -9, 0)
      .moveTo(-7, 8)
      .lineTo(7, -8)
      .stroke(line),
  // Heart.
  lifesteal: (g) =>
    g
      .moveTo(0, 9)
      .bezierCurveTo(-14, -1, -7, -12, 0, -4)
      .bezierCurveTo(7, -12, 14, -1, 0, 9)
      .fill(INK),
  // Drop.
  poisonous: (g) =>
    g
      .moveTo(0, -10)
      .bezierCurveTo(3, -4, 7, 0, 7, 3)
      .arc(0, 3, 7, 0, Math.PI)
      .bezierCurveTo(-7, 0, -3, -4, 0, -10)
      .fill(INK),
  // Four-pointed star.
  spell_damage: (g) => g.star(0, 0, 4, 10, 3.5).fill(INK),
  // Exclamation mark.
  kiai: (g) => g.poly([-3, -9, 3, -9, 1.5, 3, -1.5, 3]).fill(INK).circle(0, 7, 2.4).fill(INK),
  // Skull.
  last_breath: (g) =>
    g
      .circle(0, -2, 8)
      .roundRect(-4.5, 3, 9, 6, 1.5)
      .fill(INK)
      .circle(-3, -2, 2)
      .circle(3, -2, 2)
      .fill(ICON_COLORS.last_breath),
  // Sunrise and sunset: a half sun with an arrow up or down.
  start_of_turn: (g) => {
    g.moveTo(-8, 8)
      .lineTo(8, 8)
      .moveTo(0, 4)
      .lineTo(0, -8)
      .moveTo(-5, -3)
      .lineTo(0, -8)
      .lineTo(5, -3)
      .stroke(line);
  },
  end_of_turn: (g) => {
    g.moveTo(-8, 8)
      .lineTo(8, 8)
      .moveTo(0, -8)
      .lineTo(0, 4)
      .moveTo(-5, -1)
      .lineTo(0, 4)
      .lineTo(5, -1)
      .stroke(line);
  },
  // Snowflake.
  frozen: (g) => {
    for (let i = 0; i < 3; i++) {
      const x = Math.cos((i * Math.PI) / 3 + Math.PI / 2) * 9;
      const y = Math.sin((i * Math.PI) / 3 + Math.PI / 2) * 9;
      g.moveTo(-x, -y).lineTo(x, y);
    }
    g.stroke(line);
  },
  // Crossed blades.
  duel: (g) =>
    g
      .moveTo(-8, -8)
      .lineTo(7, 7)
      .moveTo(8, -8)
      .lineTo(-7, 7)
      .moveTo(-8, 3)
      .lineTo(-3, 8)
      .moveTo(8, 3)
      .lineTo(3, 8)
      .stroke(line),
  // Laurel-like V.
  victory: (g) =>
    g
      .moveTo(-7, -7)
      .lineTo(0, 7)
      .lineTo(7, -7)
      .stroke({ ...line, width: 4 }),
  // Bow and arrow.
  ranged: (g) =>
    g
      .moveTo(-3, -9)
      .quadraticCurveTo(7, 0, -3, 9)
      .lineTo(-3, -9)
      .moveTo(-8, 0)
      .lineTo(9, 0)
      .moveTo(5, -4)
      .lineTo(9, 0)
      .lineTo(5, 4)
      .stroke({ ...line, width: 2 }),
  // Three arrows spreading out.
  volley: (g) =>
    g
      .moveTo(-8, 0)
      .lineTo(8, 0)
      .moveTo(-8, 0)
      .lineTo(6, -8)
      .moveTo(-8, 0)
      .lineTo(6, 8)
      .stroke(line),
  // Shuriken, as on the Trap token.
  on_enemy_attack: (g) => drawShuriken(g, 11, INK, ICON_COLORS.on_enemy_attack),
  // War banner on a pole.
  challenged: (g) =>
    g
      .moveTo(-5, -10)
      .lineTo(-5, 10)
      .stroke(line)
      .poly([-4, -9, 8, -9, 5, -4.5, 8, 0, -4, 0])
      .fill(INK),
  // Circular arrow.
  reloading: (g) =>
    g
      .arc(0, 0, 7, -0.4, Math.PI * 1.4)
      .stroke(line)
      .poly([7, -9, 9, 0, 1, -3])
      .fill(INK),
  // Cross.
  silenced: (g) => g.moveTo(-6, -6).lineTo(6, 6).moveTo(6, -6).lineTo(-6, 6).stroke(line),
};

function iconBadge(name: IconName, amount?: number): Container {
  const c = new Container();
  const g = new Graphics()
    .circle(0, 0, R)
    .fill(ICON_COLORS[name])
    .stroke({ width: 2.5, color: COLORS.ink });
  DRAW[name](g);
  c.addChild(g);
  if (amount !== undefined) {
    const n = makeNumber(`+${amount}`, 16);
    n.position.set(9, 9);
    c.addChild(n);
  }
  return c;
}

/** A centred row of icon badges; redrawn only when the icons change. */
export class IconRow extends Container {
  readonly #maxWidth: number;
  #key = '';
  #names: readonly IconName[] = [];

  constructor(maxWidth: number) {
    super();
    this.#maxWidth = maxWidth;
    this.eventMode = 'none';
  }

  set(names: readonly IconName[], spellDamage = 0): void {
    const key = `${names.join()}:${spellDamage}`;
    if (key === this.#key) return;
    this.#key = key;
    this.#names = names;
    this.removeChildren().forEach((c) => c.destroy({ children: true }));
    const n = names.length;
    const step = n > 1 ? Math.min(R * 2 + 3, (this.#maxWidth - R * 2) / (n - 1)) : 0;
    names.forEach((name, i) => {
      const b = iconBadge(
        name,
        name === 'spell_damage' && spellDamage > 0 ? spellDamage : undefined,
      );
      b.x = (i - (n - 1) / 2) * step;
      this.addChild(b);
    });
  }

  /** The icon at a point in the parent's units; the closest one where icons overlap. */
  nameAt(x: number, y: number): IconName | null {
    const lx = (x - this.x) / this.scale.x;
    const ly = (y - this.y) / this.scale.y;
    let best: IconName | null = null;
    let bestDist = R + 2;
    this.#names.forEach((name, i) => {
      const dist = Math.hypot(lx - (this.children[i]?.x ?? 0), ly);
      if (dist <= bestDist) {
        best = name;
        bestDist = dist;
      }
    });
    return best;
  }
}

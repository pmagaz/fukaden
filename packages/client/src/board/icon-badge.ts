import { Container, Graphics } from 'pixi.js';
import type { IconName } from './effect-icons.ts';
import { makeNumber } from './text.ts';

const R = 15;
const INK = 0xffffff;
const line = { width: 2.5, color: INK, cap: 'round', join: 'round' } as const;

const BACK: Record<IconName, number> = {
  guard: 0x5b6785,
  divine_shield: 0xb8860b,
  charge: 0xc2571a,
  rush: 0xb03a48,
  windfury: 0x2a8c82,
  stealth: 0x3d3f5c,
  lifesteal: 0xb83268,
  poisonous: 0x3f7d2c,
  spell_damage: 0x6d43c0,
  battlecry: 0x9a6b16,
  deathrattle: 0x2b2d3a,
  start_of_turn: 0x2f6fb0,
  end_of_turn: 0x2f6fb0,
  frozen: 0x2d83bd,
  silenced: 0x565b6b,
  duel: 0x8f2f2f,
  victory: 0xa88412,
  ranged: 0x2f7a4f,
  volley: 0x2f7a4f,
  on_enemy_attack: 0x4b3a2a,
  reloading: 0x6b6f7d,
};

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
  // Bubble around a dot.
  divine_shield: (g) => g.circle(0, 0, 8.5).stroke(line).circle(0, 0, 3.5).fill(INK),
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
  // Two gusts.
  windfury: (g) =>
    g
      .moveTo(-8, -2)
      .lineTo(3, -2)
      .quadraticCurveTo(8, -3, 6, -7)
      .quadraticCurveTo(3, -9, 1, -6)
      .moveTo(-8, 3)
      .lineTo(5, 3)
      .quadraticCurveTo(9, 5, 6, 8)
      .stroke(line),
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
  battlecry: (g) => g.poly([-3, -9, 3, -9, 1.5, 3, -1.5, 3]).fill(INK).circle(0, 7, 2.4).fill(INK),
  // Skull.
  deathrattle: (g) =>
    g
      .circle(0, -2, 8)
      .roundRect(-4.5, 3, 9, 6, 1.5)
      .fill(INK)
      .circle(-3, -2, 2)
      .circle(3, -2, 2)
      .fill(BACK.deathrattle),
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
  // Jagged jaws.
  on_enemy_attack: (g) =>
    g.poly([-9, -5, -5, 1, -2, -5, 1, 1, 4, -5, 7, 1, 9, -5, 9, 7, -9, 7]).fill(INK),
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
  const g = new Graphics().circle(0, 0, R).fill(BACK[name]).stroke({ width: 2.5, color: 0x10131c });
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

  constructor(maxWidth: number) {
    super();
    this.#maxWidth = maxWidth;
    this.eventMode = 'none';
  }

  set(names: readonly IconName[], spellDamage = 0): void {
    const key = `${names.join()}:${spellDamage}`;
    if (key === this.#key) return;
    this.#key = key;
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
}

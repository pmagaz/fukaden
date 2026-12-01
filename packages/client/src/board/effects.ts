import { gsap } from 'gsap';
import { Container, Graphics } from 'pixi.js';
import { dropOutline, sprayAt, type Spray } from './blood.ts';
import { COLORS } from './theme.ts';
import { DESIGN_WIDTH } from './layout.ts';
import { makeText } from './text.ts';
import { FONT } from './theme.ts';

/** Max particles alive per burst and overall (05-animations.md §4: capped and pooled). */
const BURST_CAP = 24;
const POOL_CAP = 160;

/** Size of all blood, against the numbers in `blood.ts`. */
const BLOOD_SCALE = 1.38;
const BLOOD_TONES = [COLORS.bloodDark, COLORS.blood, COLORS.bloodBright] as const;
/**
 * Pooled particle bursts, floating text and projectiles. Everything is a short GSAP timeline so
 * the animation queue can wait for it.
 */
export class Effects extends Container {
  readonly #pool: Graphics[] = [];
  #alive = 0;
  reducedMotion = false;

  constructor() {
    super();
    this.eventMode = 'none';
  }

  #take(): Graphics {
    const g = this.#pool.pop() ?? new Graphics().circle(0, 0, 6).fill(COLORS.white);
    g.visible = true;
    g.alpha = 1;
    g.scale.set(1);
    this.addChild(g);
    this.#alive += 1;
    return g;
  }

  #give(g: Graphics): void {
    g.visible = false;
    this.removeChild(g);
    this.#alive -= 1;
    if (this.#pool.length < POOL_CAP) this.#pool.push(g);
    else g.destroy();
  }

  /** Effects are built before they start; until then they stay out of sight. */
  #revealAtStart(view: Container, tl: gsap.core.Timeline): void {
    view.visible = false;
    tl.set(view, { visible: true }, 0);
  }

  /** Sparks / dust / embers flying out from a point. */
  burst(
    x: number,
    y: number,
    color: number,
    count = 12,
    spread = 90,
    duration = 0.5,
  ): gsap.core.Timeline {
    const tl = gsap.timeline();
    if (this.reducedMotion) return tl;
    const n = Math.min(count, BURST_CAP, Math.max(0, POOL_CAP - this.#alive));
    for (let i = 0; i < n; i++) {
      const g = this.#take();
      g.tint = color;
      g.position.set(x, y);
      this.#revealAtStart(g, tl);
      const angle = (Math.PI * 2 * i) / n + Math.random() * 0.6;
      const dist = spread * (0.5 + Math.random() * 0.5);
      tl.to(
        g,
        {
          x: x + Math.cos(angle) * dist,
          y: y + Math.sin(angle) * dist,
          alpha: 0,
          duration: duration * (0.7 + Math.random() * 0.3),
          ease: 'power2.out',
          onComplete: () => this.#give(g),
        },
        0,
      );
      tl.fromTo(g.scale, { x: 1.2, y: 1.2 }, { x: 0.3, y: 0.3, duration, ease: 'power1.in' }, 0);
    }
    return tl;
  }

  /** A number or word that pops up (or just appears) and fades (damage splash, heal, keyword labels). */
  floatText(
    x: number,
    y: number,
    text: string,
    color: number,
    size = 52,
    duration = 0.5,
    pop = true,
  ): gsap.core.Timeline {
    const t = makeText(text, {
      fontFamily: FONT,
      fontSize: size,
      fontWeight: '900',
      fill: color,
      stroke: { color: COLORS.black, width: 6 },
    });
    t.position.set(x, y);
    t.scale.set(pop ? 0.4 : 1);
    this.addChild(t);
    const tl = gsap.timeline({ onComplete: () => t.destroy() });
    this.#revealAtStart(t, tl);
    tl.to(t.scale, { x: 1, y: 1, duration: duration * 0.3, ease: 'back.out(3)' }, 0);
    tl.to(t, { y: y - 40, alpha: 0, duration: duration * 0.7, ease: 'power1.in' });
    return tl;
  }

  /** A splash disc behind a number (damage red, heal green). */
  splash(x: number, y: number, color: number, radius = 46, duration = 0.5): gsap.core.Timeline {
    const g = new Graphics().star(0, 0, 10, radius, radius * 0.6).fill(color);
    g.position.set(x, y);
    g.scale.set(0.2);
    // At the bottom: cuts, blood and the number are drawn over it.
    this.addChildAt(g, 0);
    const tl = gsap.timeline({ onComplete: () => g.destroy() });
    this.#revealAtStart(g, tl);
    tl.to(g.scale, { x: 1, y: 1, duration: duration * 0.25, ease: 'back.out(2)' }, 0);
    tl.to(g, { alpha: 0, duration: duration * 0.5 }, `+=${duration * 0.25}`);
    return tl;
  }

  /** Expanding ring (Omamori broken, impact flash). */
  ring(x: number, y: number, color: number, radius = 70, duration = 0.3): gsap.core.Timeline {
    const g = new Graphics().circle(0, 0, radius).stroke({ width: 8, color });
    g.position.set(x, y);
    g.scale.set(0.8);
    this.addChild(g);
    const tl = gsap.timeline({ onComplete: () => g.destroy() });
    this.#revealAtStart(g, tl);
    tl.to(g.scale, { x: 1.5, y: 1.5, duration, ease: 'power2.out' }, 0);
    tl.to(g, { alpha: 0, duration, ease: 'power1.in' }, 0);
    return tl;
  }

  #temp(g: Graphics, x: number, y: number): Graphics {
    g.position.set(x, y);
    this.addChild(g);
    return g;
  }

  /** How much of a cut's time its stroke takes; the rest is fading. */
  static readonly STROKE = 0.3;

  /** A bright cut: a thin blade-shaped streak drawn along `angle` (radians), then fading. */
  slash(
    x: number,
    y: number,
    angle: number,
    length: number,
    duration: number,
    color: number = COLORS.blade,
  ): gsap.core.Timeline {
    const h = length * 0.055;
    const g = this.#temp(
      new Graphics()
        .poly([-length / 2, 0, 0, -h * 1.9, length / 2, 0, 0, h * 1.9])
        .fill({ color: COLORS.bladeTrail, alpha: 0.55 })
        .poly([-length / 2, 0, 0, -h, length / 2, 0, 0, h])
        .fill(color),
      x,
      y,
    );
    g.rotation = angle;
    // Wipes in from the side the swing comes from.
    g.pivot.x = -length / 2;
    g.position.set(x - (Math.cos(angle) * length) / 2, y - (Math.sin(angle) * length) / 2);
    g.scale.set(0.02, 1);
    const tl = gsap.timeline({ onComplete: () => g.destroy() });
    this.#revealAtStart(g, tl);
    tl.to(g.scale, { x: 1, duration: duration * Effects.STROKE, ease: 'power3.out' }, 0);
    tl.to(g, { alpha: 0, duration: duration * 0.7, ease: 'power1.in' });
    tl.to(g.scale, { y: 0.2, duration: duration * 0.7 }, '<');
    return tl;
  }

  /** A glint of steel that runs across a circle, from the upper left to the lower right. */
  glint(x: number, y: number, radius: number, duration: number): gsap.core.Timeline {
    const tl = gsap.timeline();
    if (this.reducedMotion) return tl;
    const g = this.#temp(
      new Graphics().poly([-radius, 0, 0, -3, radius, 0, 0, 3]).fill(COLORS.white),
      x,
      y,
    );
    g.rotation = -Math.PI / 4;
    tl.eventCallback('onComplete', () => g.destroy());
    this.#revealAtStart(g, tl);
    const state = { t: -0.95 };
    const place = () => {
      const along = (state.t * radius) / Math.SQRT2;
      g.position.set(x + along, y + along);
      // As long as the circle is wide there.
      g.scale.x = Math.sqrt(1 - state.t ** 2);
    };
    place();
    tl.to(state, { t: 0.95, duration, ease: 'power1.inOut', onUpdate: place }, 0);
    return tl;
  }

  /**
   * The cut of a katana: a long curved stroke, drawn in `stroke`. It stays white for `hold`, then
   * turns red and drains away along its length in `fade`. It bulges down, to the left when it goes
   * to the right (`side` 1) and the other way round.
   */
  katana(
    x: number,
    y: number,
    angle: number,
    length: number,
    { stroke, hold, fade }: { stroke: number; hold: number; fade: number },
    side: 1 | -1,
  ): gsap.core.Timeline {
    const half = length / 2;
    const bow = -side * length * 0.1;
    const crescent = (g: Graphics, belly: number) =>
      g
        .moveTo(-half, 0)
        .quadraticCurveTo(0, -bow - belly, half, 0)
        .quadraticCurveTo(0, -bow + belly, -half, 0)
        .closePath();
    const g = this.#temp(new Graphics(), x, y);
    crescent(g, length * 0.05).fill({ color: COLORS.white, alpha: 0.35 });
    crescent(g, length * 0.022).fill(COLORS.white);
    g.rotation = angle;
    // Keeps the `end` of the stroke in place while it is scaled.
    const anchor = (end: 1 | -1) => {
      g.pivot.set(end * half, -bow / 2);
      g.position.set(x + Math.cos(angle) * end * half, y + Math.sin(angle) * end * half);
    };
    anchor(-1);
    g.scale.set(0.02, 1);
    const tl = gsap.timeline({ onComplete: () => g.destroy() });
    this.#revealAtStart(g, tl);
    tl.to(g.scale, { x: 1, duration: stroke, ease: 'power3.out' }, 0);
    tl.call(
      () => {
        anchor(1);
        g.tint = COLORS.blood;
      },
      [],
      stroke + hold,
    );
    tl.to(g.scale, { x: 0.02, y: 0.4, duration: fade, ease: 'power2.in' }, stroke + hold);
    tl.to(g, { alpha: 0, duration: fade, ease: 'power2.in' }, stroke + hold);
    return tl;
  }

  /** The drops of one spray flying from a point. */
  blood(x: number, y: number, spray: Spray, duration: number): gsap.core.Timeline {
    if (this.reducedMotion) return gsap.timeline();
    const g = this.#temp(new Graphics(), x, y);
    // Over the splash (just added at the bottom); under the cut, the arrow and the number.
    this.addChildAt(g, 1);
    g.scale.set(BLOOD_SCALE);
    const tl = gsap.timeline({ onComplete: () => g.destroy() });
    this.#revealAtStart(g, tl);
    const state = { t: 0 };
    tl.to(
      state,
      {
        t: 1,
        duration,
        ease: 'none',
        onUpdate: () => {
          if (g.destroyed) return;
          g.clear();
          for (const s of sprayAt(spray, state.t)) {
            g.poly(dropOutline(s)).fill(BLOOD_TONES[s.tone]);
          }
        },
      },
      0,
    );
    return tl;
  }

  /** Blades meeting: a crossing X of sparks. */
  clash(x: number, y: number, duration: number): gsap.core.Timeline {
    const tl = gsap.timeline();
    tl.add(this.slash(x, y, Math.PI / 4, 150, duration), 0);
    tl.add(this.slash(x, y, (Math.PI * 3) / 4, 150, duration), 0);
    for (const side of [0, Math.PI]) {
      tl.add(this.#slivers(x, y, side, COLORS.spark, 9, 130, duration), duration * 0.1);
    }
    return tl;
  }

  /** The smear of a heavy club that comes down at `angle`, with splinters where it lands. */
  blow(x: number, y: number, angle: number, duration: number): gsap.core.Timeline {
    const g = this.#temp(
      new Graphics()
        .moveTo(-90, 0)
        .quadraticCurveTo(0, -44, 60, 0)
        .quadraticCurveTo(0, 22, -90, 0)
        .fill({ color: COLORS.steel, alpha: 0.85 }),
      x,
      y,
    );
    g.rotation = angle;
    g.scale.set(0.2, 1);
    const tl = gsap.timeline({ onComplete: () => g.destroy() });
    this.#revealAtStart(g, tl);
    tl.to(g.scale, { x: 1, duration: duration * 0.25, ease: 'power3.out' }, 0);
    tl.to(g, { alpha: 0, duration: duration * 0.5, ease: 'power1.in' }, duration * 0.25);
    for (const side of [angle - 0.9, angle + 0.9]) {
      tl.add(this.#slivers(x, y, side, COLORS.paper, 6, 80, duration), duration * 0.15);
    }
    return tl;
  }

  /** The control point of a flight. */
  #bend(from: { x: number; y: number }, to: { x: number; y: number }, arc: number) {
    return {
      x: (from.x + to.x) / 2 + (arc > 0 ? arc * 0.6 : 0),
      y: (from.y + to.y) / 2 - arc,
    };
  }

  /** Moves `g` along a quadratic curve, pointing where it flies. `arc` lifts the middle. */
  #fly(
    g: Container,
    from: { x: number; y: number },
    to: { x: number; y: number },
    arc: number,
    duration: number,
    spin: boolean,
  ): gsap.core.Timeline {
    const { x: mx, y: my } = this.#bend(from, to, arc);
    const state = { t: 0 };
    const tl = gsap.timeline();
    const place = () => {
      const t = state.t;
      const u = 1 - t;
      g.position.set(
        u * u * from.x + 2 * u * t * mx + t * t * to.x,
        u * u * from.y + 2 * u * t * my + t * t * to.y,
      );
      if (spin) g.rotation = t * Math.PI * 6;
      else {
        g.rotation = Math.atan2(
          2 * u * (my - from.y) + 2 * t * (to.y - my),
          2 * u * (mx - from.x) + 2 * t * (to.x - mx),
        );
      }
    };
    place();
    g.visible = false;
    tl.set(g, { visible: true }, 0);
    tl.to(state, { t: 1, duration, ease: spin ? 'none' : 'power1.in', onUpdate: place }, 0);
    return tl;
  }

  /** An arrow whose tip is at its origin, pointing right. The head is buried when it lands. */
  #arrowShape(size: number): { arrow: Container; head: Graphics } {
    const l = 78 * size;
    const vane = (side: 1 | -1) => [
      ...[-l, 0, -l - 7 * size, side * 5 * size],
      ...[-l + 9 * size, side * 5 * size, -l + 17 * size, 0],
    ];
    const shaft = new Graphics()
      .moveTo(-l, 0)
      .lineTo(-8 * size, 0)
      .stroke({ width: 2.8 * size, color: COLORS.wood })
      .poly(vane(-1))
      .poly(vane(1))
      .fill(COLORS.text)
      .moveTo(-l - 4 * size, 0)
      .lineTo(-l + 17 * size, 0)
      .stroke({ width: 1.2 * size, color: COLORS.ink });
    const head = new Graphics()
      .poly([0, 0, -13 * size, -4 * size, -17 * size, 0, -13 * size, 4 * size])
      .fill(COLORS.steel)
      .stroke({ width: 1 * size, color: COLORS.ink });
    const arrow = new Container();
    arrow.addChild(shaft, head);
    return { arrow, head };
  }

  /** Thin slivers thrown out in a cone around `angle`. */
  #slivers(
    x: number,
    y: number,
    angle: number,
    color: number,
    count: number,
    reach: number,
    duration: number,
  ): gsap.core.Timeline {
    const tl = gsap.timeline();
    if (this.reducedMotion) return tl;
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - 0.5) * 1.5;
      const l = 5 + Math.random() * 11;
      const g = this.#temp(
        new Graphics().poly([-l, 0, 0, -1.1, l, 0, 0, 1.1]).fill(color),
        x + Math.cos(a) * 6,
        y + Math.sin(a) * 6,
      );
      g.rotation = a;
      this.#revealAtStart(g, tl);
      const dist = reach * (0.35 + Math.random() * 0.65);
      const time = duration * (0.6 + Math.random() * 0.4);
      tl.to(
        g,
        {
          x: x + Math.cos(a) * dist,
          y: y + Math.sin(a) * dist + 8,
          rotation: a + (Math.random() - 0.5) * 1.6,
          duration: time,
          ease: 'power3.out',
        },
        0,
      );
      tl.to(
        g,
        { alpha: 0, duration: time * 0.5, ease: 'power1.in', onComplete: () => g.destroy() },
        time * 0.5,
      );
    }
    return tl;
  }

  /** A weapon that goes right through its target and tears scraps out of its back. */
  #exit(g: Container, x: number, y: number, angle: number): gsap.core.Timeline {
    const tl = gsap.timeline();
    tl.add(this.#slivers(x, y, angle, COLORS.paper, 12, 95, 0.4), 0);
    tl.add(this.#slivers(x, y, angle + Math.PI, COLORS.paper, 4, 36, 0.3), 0);
    tl.to(
      g,
      {
        x: x + Math.cos(angle) * 210,
        y: y + Math.sin(angle) * 210,
        duration: 0.14,
        ease: 'power1.out',
      },
      0,
    );
    tl.to(g, { alpha: 0, duration: 0.07 }, 0.07);
    return tl;
  }

  /**
   * An arrow in flight. It bites in up to the shaft and quivers, then fades; `through`: it flies
   * on instead.
   */
  arrow(
    from: { x: number; y: number },
    to: { x: number; y: number },
    arc: number,
    duration: number,
    opts: { size?: number; stick?: boolean; through?: boolean } = {},
  ): gsap.core.Timeline {
    const { arrow: g, head } = this.#arrowShape(opts.size ?? 1);
    g.position.set(from.x, from.y);
    this.addChild(g);
    const tl = gsap.timeline({ onComplete: () => g.destroy({ children: true }) });
    tl.add(this.#fly(g, from, to, arc, duration, false));
    const bend = this.#bend(from, to, arc);
    const angle = Math.atan2(to.y - bend.y, to.x - bend.x);
    if (opts.through) {
      tl.add(this.#exit(g, to.x, to.y, angle), duration);
    } else if (opts.stick ?? true) {
      tl.set(head, { visible: false }, duration);
      tl.add(this.#slivers(to.x, to.y, angle + Math.PI, COLORS.wood, 7, 46, 0.3), duration);
      if (!this.reducedMotion) {
        tl.to(
          g,
          {
            keyframes: [0.07, -0.05, 0.03, -0.015, 0].map((r) => ({
              rotation: angle + r,
              duration: 0.045,
            })),
          },
          duration,
        );
      }
      tl.to(g, { alpha: 0, duration: 0.2 }, duration + 0.32);
    } else tl.set(g, { alpha: 0 }, duration);
    return tl;
  }

  /** A spinning thrown star with a sharp impact burst; it sticks briefly, then fades. */
  thrownStar(
    from: { x: number; y: number },
    to: { x: number; y: number },
    duration: number,
    through = false,
  ): gsap.core.Timeline {
    const g = this.#temp(
      new Graphics()
        .star(0, 0, 4, 22, 7)
        .fill(COLORS.steel)
        .stroke({ width: 2, color: COLORS.ink })
        .circle(0, 0, 4)
        .fill(COLORS.ink),
      from.x,
      from.y,
    );
    const tl = gsap.timeline({ onComplete: () => g.destroy() });
    tl.add(this.#fly(g, from, to, 0, duration, true));
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    if (!through) {
      tl.add(this.#slivers(to.x, to.y, angle + Math.PI, COLORS.starBurst, 7, 46, 0.3), duration);
    }
    if (through) tl.add(this.#exit(g, to.x, to.y, angle), duration);
    else tl.to(g, { alpha: 0, duration: 0.2 }, duration + 0.2);
    return tl;
  }

  /** A spear thrust along `angle`: it goes in within `duration`, stays a moment and is drawn out. */
  spear(x: number, y: number, angle: number, duration: number): gsap.core.Timeline {
    const HEAD = 34;
    const g = new Container();
    const shaft = new Graphics()
      .rect(-210, -3.5, 210 - HEAD + 4, 7)
      .fill(COLORS.wood)
      .stroke({ width: 2, color: COLORS.ink })
      .rect(-HEAD - 10, -5, 14, 10)
      .fill(COLORS.ink);
    const head = new Graphics()
      .poly([-HEAD, -3, -HEAD + 9, -8, 0, 0, -HEAD + 9, 8, -HEAD, 3])
      .fill(COLORS.steel)
      .stroke({ width: 2, color: COLORS.ink });
    g.addChild(shaft, head);
    g.rotation = angle;
    g.alpha = 0;
    const along = (d: number) => ({ x: x + Math.cos(angle) * d, y: y + Math.sin(angle) * d });
    const back = along(-60);
    const inside = along(HEAD - 6);
    g.position.copyFrom(back);
    this.addChild(g);
    const tl = gsap.timeline({ onComplete: () => g.destroy({ children: true }) });
    tl.to(g, { alpha: 1, duration: duration * 0.4 }, 0);
    tl.to(g, { ...inside, duration, ease: 'power3.in' }, 0);
    // The head is in the wound.
    tl.set(head, { visible: false }, duration);
    tl.add(this.#slivers(x, y, angle + Math.PI, COLORS.wood, 5, 40, 0.3), duration);
    tl.set(head, { visible: true }, duration + 0.14);
    tl.to(g, { ...back, duration: 0.16, ease: 'power2.out' }, duration + 0.14);
    tl.to(g, { alpha: 0, duration: 0.14 }, duration + 0.2);
    return tl;
  }

  /** Green drops running down from a hit. */
  drips(x: number, y: number, duration: number): gsap.core.Timeline {
    const tl = gsap.timeline();
    if (this.reducedMotion) return tl;
    for (let i = 0; i < 8; i++) {
      const g = this.#take();
      g.tint = COLORS.poison;
      const gx = x + (i - 3.5) * 11;
      g.position.set(gx, y - 10);
      g.alpha = 0;
      tl.set(g, { alpha: 1 }, i * 0.02);
      tl.fromTo(
        g.scale,
        { x: 0.5, y: 0.5 },
        { x: 1.1, y: 1.6, duration: duration * 0.4 },
        i * 0.02,
      );
      tl.to(
        g,
        {
          y: y + 40 + (i % 3) * 18,
          alpha: 0,
          duration,
          ease: 'power1.in',
          onComplete: () => this.#give(g),
        },
        i * 0.02,
      );
    }
    return tl;
  }

  /** Spikes bursting up from the floor. */
  spikes(x: number, y: number, duration: number): gsap.core.Timeline {
    const tl = gsap.timeline();
    for (let i = -2; i <= 2; i++) {
      const h = 78 - Math.abs(i) * 14;
      const g = this.#temp(
        new Graphics()
          .poly([-13, 0, 0, -h, 13, 0])
          .fill(COLORS.steel)
          .stroke({ width: 2, color: COLORS.ink }),
        x + i * 24,
        y,
      );
      g.scale.set(1, 0);
      tl.to(g.scale, { y: 1, duration: duration * 0.2, ease: 'back.out(2)' }, Math.abs(i) * 0.02);
      tl.to(
        g,
        { alpha: 0, duration: duration * 0.4, onComplete: () => g.destroy() },
        duration * 0.6,
      );
    }
    return tl;
  }

  /** A puff of smoke expanding from a point. */
  smoke(x: number, y: number, duration: number): gsap.core.Timeline {
    const tl = gsap.timeline();
    const count = this.reducedMotion ? 1 : 9;
    for (let i = 0; i < count; i++) {
      const g = this.#temp(new Graphics().circle(0, 0, 34).fill(COLORS.smoke), x, y);
      g.alpha = 0.75;
      g.scale.set(0.4);
      const angle = (Math.PI * 2 * i) / count;
      const d = count === 1 ? 0 : 55 + (i % 3) * 14;
      tl.to(
        g,
        {
          x: x + Math.cos(angle) * d,
          y: y + Math.sin(angle) * d * 0.8 - 15,
          alpha: 0,
          duration,
          ease: 'power2.out',
          onComplete: () => g.destroy(),
        },
        0,
      );
      tl.to(g.scale, { x: 1.5, y: 1.5, duration, ease: 'power2.out' }, 0);
    }
    return tl;
  }

  /** A handful of sand thrown in a spreading cloud. */
  sandThrow(
    from: { x: number; y: number },
    to: { x: number; y: number },
    duration = 0.35,
  ): gsap.core.Timeline {
    const tl = gsap.timeline();
    if (this.reducedMotion) return tl;
    for (let i = 0; i < 24; i++) {
      const g = this.#take();
      g.tint = COLORS.sand;
      g.scale.set(0.25 + Math.random() * 0.45);
      g.position.set(from.x, from.y);
      this.#revealAtStart(g, tl);
      tl.to(
        g,
        {
          x: to.x + (Math.random() - 0.5) * 130,
          y: to.y + (Math.random() - 0.5) * 110,
          duration: duration * (0.7 + Math.random() * 0.3),
          ease: 'power2.out',
        },
        0,
      );
      tl.to(
        g,
        { alpha: 0, duration: 0.2, onComplete: () => this.#give(g) },
        duration * (0.8 + Math.random() * 0.2),
      );
    }
    return tl;
  }

  /** A huge shadow closes over a point. */
  devour(x: number, y: number, duration: number): gsap.core.Timeline {
    const g = this.#temp(new Graphics().circle(0, 0, 130).fill(COLORS.black), x, y);
    g.alpha = 0;
    g.scale.set(1.8);
    const tl = gsap.timeline({ onComplete: () => g.destroy() });
    tl.to(g, { alpha: 0.85, duration: duration * 0.6 }, 0);
    tl.to(g.scale, { x: 0.7, y: 0.7, duration: duration * 0.7, ease: 'power3.in' }, 0);
    tl.to(g, { alpha: 0, duration: duration * 0.3 }, duration * 0.7);
    tl.add(this.burst(x, y, COLORS.dust, 16, 110, 0.4), duration * 0.7);
    return tl;
  }

  /** A dark mist that draws together. */
  curse(x: number, y: number, radius: number, duration: number): gsap.core.Timeline {
    const g = this.#temp(
      new Graphics()
        .circle(0, 0, radius)
        .fill({ color: COLORS.curse, alpha: 0.35 })
        .circle(0, 0, radius)
        .stroke({ width: 6, color: COLORS.curse }),
      x,
      y,
    );
    g.scale.set(1.4);
    const tl = gsap.timeline({ onComplete: () => g.destroy() });
    this.#revealAtStart(g, tl);
    tl.to(g.scale, { x: 0.3, y: 0.3, duration, ease: 'power2.in' }, 0);
    tl.to(g, { alpha: 0, duration: duration * 0.3 }, duration * 0.7);
    return tl;
  }

  /** A band of light sweeping across a row (Spotter). */
  sweep(y: number, width: number, height: number, duration: number): gsap.core.Timeline {
    const g = this.#temp(
      new Graphics().rect(-70, -height / 2, 140, height).fill({ color: COLORS.light, alpha: 0.45 }),
      0,
      y,
    );
    const centre = DESIGN_WIDTH / 2;
    const tl = gsap.timeline({ onComplete: () => g.destroy() });
    tl.fromTo(
      g,
      { x: centre - width / 2 },
      { x: centre + width / 2, duration, ease: 'sine.inOut' },
    );
    tl.to(g, { alpha: 0, duration: duration * 0.3 }, duration * 0.8);
    return tl;
  }

  /** A glowing orb travelling on a curved path (spells, hero power). */
  projectile(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    color: number,
    duration = 0.3,
  ): gsap.core.Timeline {
    const g = new Graphics()
      .circle(0, 0, 16)
      .fill(color)
      .circle(0, 0, 26)
      .fill({ color, alpha: 0.35 });
    g.position.set(fromX, fromY);
    this.addChild(g);
    const midX = (fromX + toX) / 2 + (toY - fromY) * 0.25;
    const midY = (fromY + toY) / 2 - Math.abs(toX - fromX) * 0.15 - 60;
    const state = { t: 0 };
    const tl = gsap.timeline({ onComplete: () => g.destroy() });
    tl.to(state, {
      t: 1,
      duration,
      ease: 'power2.in',
      onUpdate: () => {
        const t = state.t;
        const u = 1 - t;
        g.position.set(
          u * u * fromX + 2 * u * t * midX + t * t * toX,
          u * u * fromY + 2 * u * t * midY + t * t * toY,
        );
      },
    });
    tl.add(this.burst(toX, toY, color, 10, 60, 0.3));
    return tl;
  }
}

/** Short screen shake; skipped entirely with reduced motion. */
export function shake(
  target: Container,
  strength: number,
  reducedMotion: boolean,
): gsap.core.Timeline {
  const tl = gsap.timeline();
  if (reducedMotion) return tl;
  const { x, y } = target.position;
  for (let i = 0; i < 5; i++) {
    const s = strength * (1 - i / 5);
    tl.to(target, {
      x: x + (Math.random() - 0.5) * 2 * s,
      y: y + (Math.random() - 0.5) * 2 * s,
      duration: 0.03,
    });
  }
  tl.to(target, { x, y, duration: 0.04 });
  return tl;
}

const tweenTargets = (view: Container) => [view, view.scale, view.position];

/**
 * Removes a display object now and destroys it a moment later. Destroying synchronously is unsafe:
 * a timeline being fast-forwarded (skip) can still initialise a sibling tween on the view after a
 * `call()` removed it, and a destroyed Container throws on `x`. Detached views are harmless.
 */
export function destroyView(view: Container | null | undefined): void {
  if (!view || view.destroyed) return;
  gsap.killTweensOf(tweenTargets(view));
  view.removeFromParent();
  view.visible = false;
  setTimeout(() => {
    if (view.destroyed) return;
    gsap.killTweensOf(tweenTargets(view));
    view.destroy({ children: true });
  }, 1000);
}

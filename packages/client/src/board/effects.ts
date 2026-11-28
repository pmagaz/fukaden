import { gsap } from 'gsap';
import { Container, Graphics } from 'pixi.js';
import { makeText } from './text.ts';
import { FONT } from './theme.ts';

/** Max particles alive per burst and overall (05-animations.md §4: capped and pooled). */
const BURST_CAP = 24;
const POOL_CAP = 160;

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
    const g = this.#pool.pop() ?? new Graphics().circle(0, 0, 6).fill(0xffffff);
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

  /** A number or word that pops up and fades (damage splash, heal, keyword labels). */
  floatText(
    x: number,
    y: number,
    text: string,
    color: number,
    size = 52,
    duration = 0.5,
  ): gsap.core.Timeline {
    const t = makeText(text, {
      fontFamily: FONT,
      fontSize: size,
      fontWeight: '900',
      fill: color,
      stroke: { color: 0x000000, width: 6 },
    });
    t.position.set(x, y);
    t.scale.set(0.4);
    this.addChild(t);
    const tl = gsap.timeline({ onComplete: () => t.destroy() });
    tl.to(t.scale, { x: 1, y: 1, duration: duration * 0.3, ease: 'back.out(3)' });
    tl.to(t, { y: y - 40, alpha: 0, duration: duration * 0.7, ease: 'power1.in' });
    return tl;
  }

  /** A splash disc behind a number (damage red, heal green). */
  splash(x: number, y: number, color: number, radius = 46, duration = 0.5): gsap.core.Timeline {
    const g = new Graphics().star(0, 0, 10, radius, radius * 0.6).fill(color);
    g.position.set(x, y);
    g.scale.set(0.2);
    this.addChild(g);
    const tl = gsap.timeline({ onComplete: () => g.destroy() });
    tl.to(g.scale, { x: 1, y: 1, duration: duration * 0.25, ease: 'back.out(2)' });
    tl.to(g, { alpha: 0, duration: duration * 0.5 }, `+=${duration * 0.25}`);
    return tl;
  }

  /** Expanding ring (Divine Shield lost, impact flash). */
  ring(x: number, y: number, color: number, radius = 70, duration = 0.3): gsap.core.Timeline {
    const g = new Graphics().circle(0, 0, radius).stroke({ width: 8, color });
    g.position.set(x, y);
    g.scale.set(0.8);
    this.addChild(g);
    const tl = gsap.timeline({ onComplete: () => g.destroy() });
    tl.to(g.scale, { x: 1.5, y: 1.5, duration, ease: 'power2.out' }, 0);
    tl.to(g, { alpha: 0, duration, ease: 'power1.in' }, 0);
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

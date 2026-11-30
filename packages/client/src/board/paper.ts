/**
 * How a card that is carried bends: like a sheet of paper held in its middle, it lags behind the
 * hand, swings a little when the hand stops, and comes to rest flat. No drawing here (bent-card.ts).
 */

/** Bend of the trailing side at full speed, in radians per unit of length. */
const MAX_BEND = 0.0095;
/** The leading side gives way less. */
const LEADING = 0.45;
/** Speed (units per second) at which about three quarters of the full bend is reached. */
const FAST = 1500;
/** The sheet's own swing: how quick it is (radians per second), and how soon it dies out. */
const SWING = 15;
const DAMPING = 0.42;
/** Longest step that is simulated at once, and the longest that is made up for, in seconds. */
const STEP = 1 / 120;
const MAX_TIME = 1 / 20;
/** Below this the sheet counts as flat. */
const FLAT = MAX_BEND * 0.01;

/** Distance of the eye from the card. */
const EYE = 620;
/** Where the light comes from: above, to the left, and in front. */
const LIGHT = { x: -0.42, y: -0.5, z: 0.76 };

export class Paper {
  /** Points to the trailing side; its length is the bend. */
  x = 0;
  y = 0;
  #vx = 0;
  #vy = 0;

  /** Moves on by `dt` seconds while the card travels at this speed (units per second). */
  step(dt: number, speedX: number, speedY: number): void {
    const speed = Math.hypot(speedX, speedY);
    const pull = speed > 0 ? (-MAX_BEND * Math.tanh(speed / FAST)) / speed : 0;
    const [toX, toY] = [speedX * pull, speedY * pull];
    let left = Math.min(dt, MAX_TIME);
    while (left > 1e-6) {
      const t = Math.min(STEP, left);
      left -= t;
      this.#vx += ((toX - this.x) * SWING * SWING - 2 * DAMPING * SWING * this.#vx) * t;
      this.#vy += ((toY - this.y) * SWING * SWING - 2 * DAMPING * SWING * this.#vy) * t;
      this.x += this.#vx * t;
      this.y += this.#vy * t;
    }
  }

  /** Flat, and not swinging. */
  get resting(): boolean {
    return Math.hypot(this.x, this.y) < FLAT && Math.hypot(this.#vx, this.#vy) < FLAT * SWING;
  }
}

export interface PaperPoint {
  x: number;
  y: number;
  /** How much lighter (above 0) or darker (below 0) than a flat sheet. */
  light: number;
}

/** Where a point of the flat sheet, from its middle, is seen when the sheet is bent. */
export function bendPoint(
  x: number,
  y: number,
  bend: { x: number; y: number },
  out: PaperPoint,
): PaperPoint {
  const amount = Math.hypot(bend.x, bend.y);
  out.x = x;
  out.y = y;
  out.light = 0;
  if (amount < 1e-7) return out;
  const [dx, dy] = [bend.x / amount, bend.y / amount];
  const along = x * dx + y * dy;
  const k = along > 0 ? amount : amount * LEADING;
  const angle = along * k;
  // The sheet is rolled on a cylinder; both sides turn away from the eye.
  const rolled = Math.sin(angle) / k;
  const depth = (1 - Math.cos(angle)) / k;
  const near = EYE / (EYE + depth);
  out.x = (x + dx * (rolled - along)) * near;
  out.y = (y + dy * (rolled - along)) * near;
  out.light = Math.sin(angle) * (dx * LIGHT.x + dy * LIGHT.y) + (Math.cos(angle) - 1) * LIGHT.z;
  return out;
}

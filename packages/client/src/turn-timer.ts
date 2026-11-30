/** Seconds left at which the end of the turn is announced. */
const WARNINGS: ReadonlySet<number> = new Set([5, 3, 1]);

/** Is the end of the turn announced when the clock goes from `before` to `now`? */
export function warnsOfEnd(before: number | null, now: number | null): boolean {
  return now !== null && now !== before && WARNINGS.has(now);
}

/** Counts a turn down. Only time that `tick` is told about counts, so the caller decides on pauses. */
export class TurnTimer {
  readonly #limit: number;
  #turn: number | null = null;
  #left = 0;

  /** `limit` in seconds. */
  constructor(limit: number) {
    this.#limit = limit;
  }

  /** `turn`: number of the running turn, or null outside of turns. A new turn starts afresh. */
  setTurn(turn: number | null): void {
    if (turn === this.#turn) return;
    this.#turn = turn;
    this.#left = this.#limit;
  }

  /** Whole seconds left (1 until the time is really up), or null outside of turns. */
  get secondsLeft(): number | null {
    return this.#turn === null ? null : Math.ceil(this.#left);
  }

  /** Returns true once, when the turn's time runs out. */
  tick(seconds: number): boolean {
    if (this.#turn === null || this.#left <= 0) return false;
    this.#left = Math.max(0, this.#left - seconds);
    return this.#left === 0;
  }
}

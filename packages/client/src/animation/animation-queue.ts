import type { GameEvent, PlayerView } from '@card-game/engine';
import { gsap } from 'gsap';
import { buildTimeline, groupEvents } from './builders.ts';
import type { SceneApi, Timeline } from './scene-api.ts';

export interface Batch {
  events: GameEvent[];
  /** The player view after these events. */
  view: PlayerView;
}

export interface QueueOptions {
  scene: SceneApi;
  /** Called when playback starts (lock input) and when the queue drains (unlock, final view). */
  onBusy: (busy: boolean) => void;
  onIdle: (view: PlayerView) => void;
  getSpeed: () => number;
  /** Plays a timeline to the end; injectable for tests. */
  play?: (tl: Timeline) => Promise<void>;
  onError?: (error: unknown) => void;
  /** Called when an event's animation starts (sounds); not called while skipping. */
  onEventStart?: (event: GameEvent) => void;
}

const defaultPlay = (tl: Timeline) =>
  new Promise<void>((resolve) => {
    tl.eventCallback('onComplete', () => resolve());
    tl.play();
  });

/**
 * Plays engine events in order (05-animations.md §1). Input is locked while it plays; the lock is
 * released in a `finally`, so a failing builder or a skip can never leave the game stuck.
 */
export class AnimationQueue {
  readonly #opts: QueueOptions;
  readonly #pending: Batch[] = [];
  #current: Timeline | null = null;
  #running = false;
  #skipping = false;
  #disposed = false;

  constructor(options: QueueOptions) {
    this.#opts = options;
  }

  get busy(): boolean {
    return this.#running;
  }

  enqueue(batch: Batch): void {
    if (this.#disposed) return;
    this.#pending.push(batch);
    void this.#run();
  }

  /** Jumps to the end of everything queued and shows the final view. */
  skip(): void {
    this.#skipping = true;
    this.#current?.progress(1);
  }

  dispose(): void {
    this.#disposed = true;
    this.#pending.length = 0;
    this.#current?.kill();
  }

  async #run(): Promise<void> {
    if (this.#running) return;
    this.#running = true;
    this.#opts.onBusy(true);
    let lastView: PlayerView | null = null;
    try {
      while (this.#pending.length && !this.#disposed) {
        const batch = this.#pending.shift() as Batch;
        lastView = batch.view;
        if (this.#skipping) continue;
        for (const group of groupEvents(batch.events)) {
          if (this.#skipping || this.#disposed) break;
          const tl = gsap.timeline({ paused: true });
          for (const event of group) {
            try {
              tl.add(buildTimeline(event, this.#opts.scene), 0);
              const onStart = this.#opts.onEventStart;
              if (onStart) {
                tl.call(
                  () => {
                    if (!this.#skipping) onStart(event);
                  },
                  [],
                  0,
                );
              }
            } catch (error) {
              this.#opts.onError?.(error);
            }
          }
          tl.timeScale(this.#opts.getSpeed());
          this.#current = tl;
          await (this.#opts.play ?? defaultPlay)(tl);
          this.#current = null;
        }
      }
    } catch (error) {
      this.#opts.onError?.(error);
    } finally {
      this.#running = false;
      this.#skipping = false;
      this.#current = null;
      if (!this.#disposed) {
        if (lastView) this.#opts.onIdle(lastView);
        this.#opts.onBusy(false);
      }
    }
    // Batches added while finishing are picked up by a fresh run.
    if (this.#pending.length && !this.#disposed) void this.#run();
  }
}

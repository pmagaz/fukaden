import type { GameEvent, PlayerView } from '@card-game/engine';
import { gsap } from 'gsap';
import { lastSeq } from '../store/played-cards.ts';
import { buildTimeline, groupEvents } from './builders.ts';
import { IMPACT, LAUNCH, type SceneApi, type Timeline } from './scene-api.ts';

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
  /** Called with the number of the last event that has been played or skipped. */
  onShown?: (seq: number) => void;
  /** Called at an event's impact moment, or its start without one (sounds); not while skipping. */
  onEventImpact?: (event: GameEvent) => void;
  /** Called when an event's arrow or star sets off, if it has one; not while skipping. */
  onEventLaunch?: (event: GameEvent) => void;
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
        for (const group of groupEvents(batch.events)) {
          if (this.#skipping || this.#disposed) break;
          const tl = gsap.timeline({ paused: true });
          for (const event of group) {
            try {
              const built = buildTimeline(event, this.#opts.scene);
              tl.add(built, 0);
              const { onEventLaunch } = this.#opts;
              const launch = built.labels[LAUNCH];
              if (onEventLaunch && launch !== undefined) {
                tl.call(
                  () => {
                    if (!this.#skipping) onEventLaunch(event);
                  },
                  [],
                  launch,
                );
              }
              const onImpact = this.#opts.onEventImpact;
              if (onImpact) {
                tl.call(
                  () => {
                    if (!this.#skipping) onImpact(event);
                  },
                  [],
                  built.labels[IMPACT] ?? 0,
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
          if (!this.#disposed) this.#opts.onShown?.(lastSeq(group));
        }
        if (!this.#disposed && batch.events.length) this.#opts.onShown?.(lastSeq(batch.events));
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

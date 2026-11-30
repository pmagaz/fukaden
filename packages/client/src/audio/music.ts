import { settingsStore } from '../settings/settings-store.ts';

const URLS = import.meta.glob<string>('../../../../assets/sound/music*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});
const BY_FILE = new Map(Object.entries(URLS).map(([path, url]) => [path.split('/').at(-1), url]));

/**
 * Music of the match, in playing order: every match starts with the first track. The gains bring
 * the recordings to one level, below the sounds.
 */
export const TRACKS = [
  { file: 'music02.mp3', gain: 0.17 },
  { file: 'music.mp3', gain: 0.17 },
  { file: 'music03.mp3', gain: 0.24 },
] as const;

export const trackUrl = (file: string): string | undefined => BY_FILE.get(file);

/** Fade when the match is left, in milliseconds. */
const FADE_MS = 600;
const FADE_STEP_MS = 30;

/** Streams the tracks one after the other while a match is open (too long to decode up front). */
class MusicPlayer {
  #audio: HTMLAudioElement | null = null;
  #track = 0;
  #failed = 0;

  constructor() {
    settingsStore.subscribe(() => this.#apply());
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', () => this.#apply());
    // Where the browser refused to start without a gesture, the next one starts it.
    for (const type of ['pointerdown', 'keydown']) {
      document.addEventListener(type, () => this.#apply());
    }
  }

  start(): void {
    this.stop();
    this.#failed = 0;
    this.#open(0);
  }

  stop(): void {
    const audio = this.#audio;
    this.#audio = null;
    if (!audio) return;
    audio.onended = null;
    audio.onerror = null;
    const from = audio.volume;
    let left = audio.paused ? 0 : FADE_MS;
    const step = () => {
      left -= FADE_STEP_MS;
      if (left > 0) {
        audio.volume = (from * left) / FADE_MS;
        return;
      }
      clearInterval(timer);
      audio.pause();
      audio.removeAttribute('src');
    };
    const timer = setInterval(step, FADE_STEP_MS);
  }

  #open(track: number): void {
    this.#track = track % TRACKS.length;
    const url = trackUrl((TRACKS[this.#track] ?? TRACKS[0]).file);
    if (!url || typeof Audio === 'undefined') return;
    const audio = new Audio();
    audio.preload = 'none';
    audio.src = url;
    audio.onended = () => {
      this.#failed = 0;
      this.#open(this.#track + 1);
    };
    audio.onerror = () => {
      this.#failed += 1;
      if (this.#failed < TRACKS.length) this.#open(this.#track + 1);
      else this.#audio = null;
    };
    this.#audio = audio;
    this.#apply();
  }

  /** Plays or pauses the open track, as the settings and the tab ask for. */
  #apply(): void {
    const audio = this.#audio;
    if (!audio) return;
    const { music: on, volume } = settingsStore.getState();
    if (!on || volume <= 0 || document.hidden) {
      if (!audio.paused) audio.pause();
      return;
    }
    audio.volume = volume * (TRACKS[this.#track] ?? TRACKS[0]).gain;
    if (!audio.paused) return;
    // Refused without a gesture; tried again on the next one.
    void (async () => {
      try {
        await audio.play();
      } catch {
        // Silent until then.
      }
    })();
  }
}

export const music = new MusicPlayer();

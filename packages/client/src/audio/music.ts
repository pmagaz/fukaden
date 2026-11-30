import { settingsStore } from '../settings/settings-store.ts';
import { MATCH_TRACK, MENU_TRACK, TRACKS, type Song } from './tracks.ts';

const URLS = import.meta.glob<string>('../../../../assets/sound/music*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});
const BY_FILE = new Map(Object.entries(URLS).map(([path, url]) => [path.split('/').at(-1), url]));

export const trackUrl = (file: string): string | undefined => BY_FILE.get(file);

/** Fade when the menus or the match are left, in milliseconds. */
const FADE_MS = 600;
const FADE_STEP_MS = 30;

/**
 * Streams the music (too long to decode up front): one track in the menus, the tracks one after the
 * other during a match.
 */
class MusicPlayer {
  #audio: HTMLAudioElement | null = null;
  #track = 0;
  #failed = 0;
  #song: Song = 'all';
  #inMenus = false;
  /** A match that has not started its music yet. */
  #delayed: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    settingsStore.subscribe(() => {
      this.#choose(settingsStore.getState().song);
      this.#apply();
    });
    if (typeof document === 'undefined') return;
    // Where the browser refused to start without a gesture, the next one starts it.
    // A touch only counts as one when it ends.
    for (const type of ['pointerdown', 'pointerup', 'keydown']) {
      document.addEventListener(type, () => this.#apply());
    }
  }

  startMenus(): void {
    this.stop();
    this.#inMenus = true;
    this.#open(MENU_TRACK);
  }

  startMatch(delayMs: number): void {
    this.stop();
    this.#delayed = setTimeout(() => this.#startMatch(), delayMs);
  }

  #startMatch(): void {
    this.#failed = 0;
    this.#song = settingsStore.getState().song;
    const chosen = this.#chosen();
    this.#open(chosen < 0 ? MATCH_TRACK : chosen);
  }

  /** Number of the chosen track; -1 for all of them. */
  #chosen(): number {
    return TRACKS.findIndex((t) => t.file === this.#song);
  }

  /** Another song during a match starts at once; `all` plays on from the running one. */
  #choose(song: Song): void {
    if (this.#inMenus || song === this.#song) return;
    this.#song = song;
    const track = this.#chosen();
    if (!this.#audio || track < 0 || track === this.#track) return;
    this.stop();
    this.#failed = 0;
    this.#open(track);
  }

  stop(): void {
    clearTimeout(this.#delayed);
    this.#inMenus = false;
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
      const next = !this.#inMenus && this.#chosen() < 0;
      this.#open(next ? this.#track + 1 : this.#track);
    };
    audio.onerror = () => {
      this.#failed += 1;
      if (!this.#inMenus && this.#failed < TRACKS.length) this.#open(this.#track + 1);
      else this.#audio = null;
    };
    this.#audio = audio;
    this.#apply();
  }

  /** Plays or pauses the open track, as the settings ask for. */
  #apply(): void {
    const audio = this.#audio;
    if (!audio) return;
    const { music: on, volume } = settingsStore.getState();
    if (!on || volume <= 0) {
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

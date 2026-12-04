import { preloader } from '../preload/preloader.ts';
import { settingsStore } from '../settings/settings-store.ts';
import { MATCH_TRACKS, MENU_TRACK, TRACKS } from './tracks.ts';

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

/** One of the match tracks at random, never `last` again if there is another. */
export function pickMatchTrack(last: number | null, random: () => number = Math.random): number {
  const others = MATCH_TRACKS.filter((t) => t !== last);
  const from = others.length > 0 ? others : MATCH_TRACKS;
  return from[Math.floor(random() * from.length)] ?? MENU_TRACK;
}

/** The last match's song, kept across page loads so the next match plays another. */
const LAST_MATCH_KEY = 'card-game:last-match-track';

function readLastMatch(): number | null {
  try {
    const n = Number(localStorage.getItem(LAST_MATCH_KEY) ?? NaN);
    return MATCH_TRACKS.includes(n) ? n : null;
  } catch {
    return null;
  }
}

function saveLastMatch(track: number): void {
  try {
    localStorage.setItem(LAST_MATCH_KEY, String(track));
  } catch {
    // Without storage only this page load avoids repeats.
  }
}

/**
 * Streams the music (too long to decode up front): one track over and over in the menus; in a
 * match one of the others, drawn at random, over and over until the match ends.
 */
class MusicPlayer {
  #audio: HTMLAudioElement | null = null;
  #track = 0;
  #failed = 0;
  #inMenus = false;
  /** Chosen ahead, so the loading screen can load it. */
  #nextMatch = pickMatchTrack(readLastMatch());

  constructor() {
    settingsStore.subscribe(() => this.#apply());
    if (typeof document === 'undefined') return;
    // Where the browser refused to start without a gesture, the next one starts it.
    // A touch only counts as one when it ends.
    for (const type of ['pointerdown', 'pointerup', 'keydown']) {
      document.addEventListener(type, () => this.#apply());
    }
  }

  /** The track the next match opens with. */
  get nextMatchTrack(): number {
    return this.#nextMatch;
  }

  startMenus(): void {
    this.stop();
    this.#inMenus = true;
    this.#open(MENU_TRACK);
  }

  /**
   * Opens a match with `track` (by default `nextMatchTrack`), and draws the next match's at random
   * among the other songs, so two matches in a row never play the same one. The same track given
   * again (a remount) opens the same song.
   */
  startMatch(track: number = this.#nextMatch): void {
    this.stop();
    this.#failed = 0;
    this.#nextMatch = pickMatchTrack(track);
    saveLastMatch(track);
    this.#open(track);
  }

  stop(): void {
    this.#inMenus = false;
    const audio = this.#audio;
    this.#audio = null;
    if (!audio) return;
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
    this.#track = track;
    const url = trackUrl((TRACKS[track] ?? TRACKS[0]).file);
    if (!url || typeof Audio === 'undefined') return;
    const audio = new Audio();
    audio.preload = 'none';
    // Preloaded by the loading screens; streamed otherwise.
    audio.src = preloader.objectUrl(url) ?? url;
    // The song never changes during a match (nor in the menus).
    audio.loop = true;
    // Only a song that cannot be loaded at all gives way to another.
    audio.onerror = () => {
      this.#failed += 1;
      if (!this.#inMenus && this.#failed < MATCH_TRACKS.length) {
        this.#open(pickMatchTrack(this.#track));
      } else this.#audio = null;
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

import { CLASS_IDS, type ClassId } from '@card-game/engine';
import { createStore } from 'zustand/vanilla';
import { SONGS, type Song } from '../audio/tracks.ts';
import { CARD_BACK_IDS, type CardBackId } from '../card-backs.ts';
import { BOARD_IDS, type BoardId } from '../boards.ts';

export const SPEEDS = [0.5, 1, 1.5, 2] as const;
export type Speed = (typeof SPEEDS)[number];
export type BotLevelSetting = 'easy' | 'normal';

export interface Settings {
  speed: Speed;
  /** null = follow the operating system setting. */
  reducedMotion: boolean | null;
  /** Sound effects. */
  sound: boolean;
  music: boolean;
  /** What plays when the music is on. */
  song: Song;
  volume: number;
  difficulty: BotLevelSetting;
  /** Class of the computer; `random` picks one each game. */
  opponentClass: ClassId | 'random';
  board: BoardId;
  cardBack: CardBackId;
  /** The list of cards played is shown beside the board. */
  cardLog: boolean;
  /** Name shown to online opponents; blank = a guest name from the server. */
  nickname: string;
  /** Class picked last time for online games; null = classless. */
  onlineClass: ClassId | null;
}

export const DEFAULT_SETTINGS: Settings = {
  speed: 1,
  reducedMotion: null,
  sound: true,
  music: true,
  song: 'all',
  volume: 0.7,
  difficulty: 'normal',
  opponentClass: 'random',
  board: 'forest',
  cardBack: 'three-paths',
  cardLog: true,
  nickname: '',
  onlineClass: 'ninja',
};

const KEY = 'card-game.settings.v1';

/** Browser storage can be missing or throw (private mode, blocked cookies); never let that break the game. */
function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function parseSettings(raw: unknown): Settings {
  const s: Settings = { ...DEFAULT_SETTINGS };
  if (typeof raw !== 'object' || raw === null) return s;
  const r = raw as Record<string, unknown>;
  if (SPEEDS.includes(r['speed'] as Speed)) s.speed = r['speed'] as Speed;
  if (typeof r['reducedMotion'] === 'boolean' || r['reducedMotion'] === null) {
    s.reducedMotion = r['reducedMotion'] as boolean | null;
  }
  if (typeof r['sound'] === 'boolean') s.sound = r['sound'];
  // Music used to follow the sound: whoever had silenced the game keeps it silent.
  s.music = typeof r['music'] === 'boolean' ? r['music'] : s.sound;
  const song = SONGS.find((x) => x === r['song']);
  if (song) s.song = song;
  if (typeof r['volume'] === 'number' && r['volume'] >= 0 && r['volume'] <= 1)
    s.volume = r['volume'];
  if (r['difficulty'] === 'easy' || r['difficulty'] === 'normal') s.difficulty = r['difficulty'];
  const opponent = r['opponentClass'];
  if (opponent === 'random') s.opponentClass = opponent;
  const known = CLASS_IDS.find((c) => c === opponent);
  if (known) s.opponentClass = known;
  const board = BOARD_IDS.find((b) => b === r['board']);
  if (board) s.board = board;
  const cardBack = CARD_BACK_IDS.find((b) => b === r['cardBack']);
  if (cardBack) s.cardBack = cardBack;
  if (typeof r['cardLog'] === 'boolean') s.cardLog = r['cardLog'];
  if (typeof r['nickname'] === 'string') s.nickname = r['nickname'].slice(0, 16);
  if (r['onlineClass'] === null) s.onlineClass = null;
  const onlineClass = CLASS_IDS.find((c) => c === r['onlineClass']);
  if (onlineClass) s.onlineClass = onlineClass;
  return s;
}

export function loadSettings(storage: Storage | null = safeStorage()): Settings {
  try {
    const text = storage?.getItem(KEY);
    return parseSettings(text ? JSON.parse(text) : null);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings, storage: Storage | null = safeStorage()): void {
  try {
    storage?.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage full or blocked: settings simply do not persist.
  }
}

export const settingsStore = createStore<Settings>()(() => loadSettings());
settingsStore.subscribe((s) => saveSettings(s));

export function prefersReducedMotion(): boolean {
  const s = settingsStore.getState();
  if (s.reducedMotion !== null) return s.reducedMotion;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, loadSettings, parseSettings, saveSettings } from './settings-store.ts';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

describe('settings', () => {
  it('round-trips through storage', () => {
    const storage = memoryStorage();
    saveSettings(
      { ...DEFAULT_SETTINGS, speed: 2, reducedMotion: true, board: 'night', song: 'music03.mp3' },
      storage,
    );
    expect(loadSettings(storage)).toMatchObject({
      speed: 2,
      reducedMotion: true,
      board: 'night',
      song: 'music03.mp3',
    });
  });

  it('keeps the music silent for players who silenced the game before it had its own setting', () => {
    expect(parseSettings({ sound: false }).music).toBe(false);
    expect(parseSettings({ sound: true }).music).toBe(true);
    expect(parseSettings({ sound: true, music: false })).toMatchObject({
      sound: true,
      music: false,
    });
  });

  it('falls back to defaults on bad data or broken storage', () => {
    expect(
      parseSettings({
        speed: 7,
        volume: 3,
        difficulty: 'hard',
        board: 'moon',
        cardBack: 'plain',
        song: 'x.mp3',
      }),
    ).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
    const broken = memoryStorage();
    broken.getItem = () => {
      throw new Error('blocked');
    };
    broken.setItem = () => {
      throw new Error('full');
    };
    expect(loadSettings(broken)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(DEFAULT_SETTINGS, broken)).not.toThrow();
  });
});

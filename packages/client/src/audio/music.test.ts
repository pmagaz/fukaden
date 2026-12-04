import { afterEach, describe, expect, it, vi } from 'vitest';
import { settingsStore } from '../settings/settings-store.ts';
import { music } from './music.ts';

vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue();
const play = vi.mocked(HTMLMediaElement.prototype.play);

/** The file of the track playing now. */
const playing = () => {
  const audio = play.mock.contexts.at(-1) as HTMLAudioElement | undefined;
  return audio?.src.split('/').at(-1);
};
const current = () => play.mock.contexts.at(-1) as HTMLAudioElement;

afterEach(() => music.stop());

describe('music', () => {
  it('plays Song 1 over and over in the menus', () => {
    settingsStore.setState({ music: true, volume: 0.7 });
    music.startMenus();
    expect(playing()).toBe('music02.mp3');
    expect(current().loop).toBe(true);
  });

  it('plays Song 2 or 3 for a whole match, never the same in two matches in a row', () => {
    settingsStore.setState({ music: true, volume: 0.7 });
    const random = vi.spyOn(Math, 'random');
    const opened = new Set<string | undefined>();
    for (const r of [0, 0.99, 0.2, 0.7]) {
      // What the next match opens with is drawn as this one starts.
      random.mockReturnValue(r);
      const track = music.nextMatchTrack;
      music.startMatch(track);
      const first = playing();
      opened.add(first);
      expect(['music.mp3', 'music03.mp3']).toContain(first);
      // The next match plays the other song.
      expect(music.nextMatchTrack).toBe(first === 'music.mp3' ? 2 : 1);
      expect(localStorage.getItem('card-game:last-match-track')).toBe(String(track));
      // A remount (React StrictMode) opens the same song, the one that was preloaded.
      music.startMatch(track);
      expect(playing()).toBe(first);
      // It repeats itself; nothing else follows.
      expect(current().loop).toBe(true);
      expect(current().onended).toBeNull();
    }
    expect(opened).toEqual(new Set(['music.mp3', 'music03.mp3']));
    random.mockRestore();
  });
});

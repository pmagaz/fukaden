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
    current().onended?.(new Event('ended'));
    expect(playing()).toBe('music02.mp3');
  });

  it('opens each match with Song 2 or 3 at random, then alternates', () => {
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
      expect(music.nextMatchTrack).toBe(r < 0.5 ? 1 : 2);
      // A remount (React StrictMode) opens the same song, the one that was preloaded.
      music.startMatch(track);
      expect(playing()).toBe(first);
      // The other song follows, then the first again.
      current().onended?.(new Event('ended'));
      expect(playing()).not.toBe(first);
      expect(['music.mp3', 'music03.mp3']).toContain(playing());
      current().onended?.(new Event('ended'));
      expect(playing()).toBe(first);
    }
    expect(opened).toEqual(new Set(['music.mp3', 'music03.mp3']));
    random.mockRestore();
  });
});

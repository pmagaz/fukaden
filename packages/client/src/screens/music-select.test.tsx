import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, settingsStore } from '../settings/settings-store.ts';
import { MusicSelect } from './music-select.tsx';

beforeEach(() => settingsStore.setState(DEFAULT_SETTINGS));
afterEach(cleanup);

describe('MusicSelect', () => {
  it('turns the music off and chooses songs, leaving the sound alone', () => {
    render(<MusicSelect />);
    const select = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Music' });
    const pick = (value: string) => {
      fireEvent.change(select, { target: { value } });
      expect(select.value).toBe(value);
    };
    pick('music03.mp3');
    expect(settingsStore.getState()).toMatchObject({ music: true, song: 'music03.mp3' });
    pick('off');
    expect(settingsStore.getState()).toMatchObject({ music: false, sound: true });
    pick('all');
    expect(settingsStore.getState()).toMatchObject({ music: true, song: 'all' });
  });
});

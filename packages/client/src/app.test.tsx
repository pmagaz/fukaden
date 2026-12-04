import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './app.tsx';
import { BoardChoice } from './screens/class-choices.tsx';
import { sounds } from './audio/sound.ts';
import { settingsStore } from './settings/settings-store.ts';

// jsdom has no WebGL; the real canvas is covered by the Playwright smoke test.
vi.mock('./board/board-stage.tsx', () => ({
  BoardStage: () => <div data-testid="board-stage" />,
}));

// Nor can it play music.
vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue();

afterEach(cleanup);

const play = vi.mocked(HTMLMediaElement.prototype.play);
const lastPlayed = () => (play.mock.contexts.at(-1) as HTMLAudioElement | undefined)?.src;

describe('App', () => {
  it('fades the menu background to the other picture on the screens the menu buttons open', () => {
    render(<App />);
    const shown = () =>
      [...screen.getByTestId('menu-backdrop').children].map(
        (p) => (p as HTMLElement).dataset['shown'],
      );
    expect(shown()).toEqual(['true', 'false']);
    fireEvent.click(screen.getByRole('button', { name: 'Challenges' }));
    expect(shown()).toEqual(['false', 'true']);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(shown()).toEqual(['true', 'false']);
  });

  it('plays Song 1 in the menus, and Song 2 or 3 from the starting hand on', async () => {
    settingsStore.setState({ sound: true, music: true });
    play.mockClear();
    render(<App />);
    expect(lastPlayed()).toContain('music02');
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));
    expect(play).toHaveBeenCalledTimes(1);

    const ninja = screen.getByRole('button', { name: 'Play Ninja' });
    expect(ninja.dataset['sound']).toBe('select');
    play.mockClear();
    fireEvent.click(ninja);
    expect(lastPlayed()).toMatch(/\/music(03)?\.mp3$/);
    // The button of the starting hand does not start it over.
    const audio = play.mock.contexts.at(-1) as HTMLAudioElement;
    vi.spyOn(audio, 'paused', 'get').mockReturnValue(false);
    play.mockClear();
    fireEvent.click(await screen.findByRole('button', { name: 'Keep and start' }));
    expect(play).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Main menu' }));
    expect(lastPlayed()).toContain('music02');
  });

  it('opens the game screen from the main menu', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play Ninja' }));
    expect(screen.getByTestId('game-screen')).toBeTruthy();
    expect(await screen.findByTestId('board-stage')).toBeTruthy();
  });

  it('returns to the menu', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play Ninja' }));
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    // The menu can be closed again without leaving.
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Main menu' }));
    expect(screen.getByRole('heading', { name: 'Fukaden' })).toBeTruthy();
  });

  it('offers the three classes with their hero power and remembers the computer class', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));
    for (const [cls, power] of [
      ['Ninja', 'Vanish'],
      ['Ronin', 'Katana Strike'],
      ['Archer', 'Long Shot'],
    ]) {
      const panel = screen.getByRole('button', { name: `Play ${cls}` });
      expect(panel.textContent).toContain(power);
      const art = panel.querySelector<HTMLElement>('.class-panel__power-art');
      expect(art?.style.backgroundPosition).toMatch(/^[\d.]+% [\d.]+%$/);
    }
    fireEvent.click(screen.getByRole('radio', { name: 'Archer' }));
    expect(settingsStore.getState().opponentClass).toBe('archer');
    fireEvent.click(screen.getByRole('radio', { name: 'Random' }));
    expect(settingsStore.getState().opponentClass).toBe('random');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { name: 'Fukaden' })).toBeTruthy();
  });

  it('leads from a challenge over the boss and the class to the fight', async () => {
    localStorage.removeItem('card-game.boss-records.v1');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Challenges' }));
    for (const [name, power, health] of [
      ['Hakuro', 'Sand in the Eyes', '40 Health'],
      ['Oyama', 'Devour', '50 Health'],
      ['Akane', 'Fox Fire', '35 Health'],
    ] as const) {
      const panel = screen.getByRole('button', { name: `Fight ${name}` });
      expect(panel.textContent).toContain(power);
      expect(panel.textContent).toContain(health);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Fight Oyama' }));
    expect(screen.getByRole('heading').textContent).toContain('Oyama, the Living Mountain');
    expect(screen.queryByText('Computer plays')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fight Akane' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play Ninja' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Keep and start' }));
    expect(await screen.findByText(/The moon is red tonight/)).toBeTruthy();
  });

  it('makes no sound when the mouse comes over a class', () => {
    const played = vi.spyOn(sounds, 'play');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));
    const panel = screen.getByRole('button', { name: 'Play Ronin' });
    fireEvent.pointerEnter(panel, { pointerType: 'mouse' });
    expect(played).not.toHaveBeenCalled();
    played.mockRestore();
  });

  it('remembers the chosen board (the choice is hidden from the screens for now)', () => {
    render(<BoardChoice />);
    fireEvent.click(screen.getByRole('radio', { name: 'Night' }));
    expect(settingsStore.getState().board).toBe('night');
    expect(JSON.parse(localStorage.getItem('card-game.settings.v1') ?? '{}').board).toBe('night');
    fireEvent.click(screen.getByRole('radio', { name: 'Forest' }));
    expect(settingsStore.getState().board).toBe('forest');
  });

  it('remembers the chosen card back', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Ink Circle' }));
    expect(settingsStore.getState().cardBack).toBe('ink-circle');
    fireEvent.click(screen.getByRole('radio', { name: 'Three Paths' }));
    expect(settingsStore.getState().cardBack).toBe('three-paths');
  });

  it('changes and keeps settings', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.click(screen.getByRole('radio', { name: '2×' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Sound effects' }));
    expect(settingsStore.getState().speed).toBe(2);
    expect(settingsStore.getState().sound).toBe(false);
    expect(JSON.parse(localStorage.getItem('card-game.settings.v1') ?? '{}').speed).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { name: 'Fukaden' })).toBeTruthy();
  });

  it('silences the sound during a game', () => {
    settingsStore.setState({ sound: true });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play Ninja' }));
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sound: on' }));
    expect(settingsStore.getState().sound).toBe(false);
    expect(JSON.parse(localStorage.getItem('card-game.settings.v1') ?? '{}').sound).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Sound: off' }));
    expect(settingsStore.getState().sound).toBe(true);
  });

  it('turns the music off during a game and keeps the sound', () => {
    settingsStore.setState({ sound: true, music: true });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));
    play.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Play Ninja' }));
    expect(play).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Music: on' }));
    expect(settingsStore.getState()).toMatchObject({ sound: true, music: false });
    play.mockClear();
    fireEvent.pointerDown(document.body);
    expect(play).not.toHaveBeenCalled();

    // The music does not depend on the sound either.
    fireEvent.click(screen.getByRole('button', { name: 'Sound: on' }));
    fireEvent.click(screen.getByRole('button', { name: 'Music: off' }));
    expect(settingsStore.getState()).toMatchObject({ sound: false, music: true });
    expect(play).toHaveBeenCalled();
    settingsStore.setState({ sound: true });
  });

  it('remembers the chosen difficulty', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('radio', { name: 'Easy' }));
    expect(settingsStore.getState().difficulty).toBe('easy');
    fireEvent.click(screen.getByRole('radio', { name: 'Normal' }));
    expect(settingsStore.getState().difficulty).toBe('normal');
  });
});

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './app.tsx';

// jsdom has no WebGL; the real canvas is covered by the Playwright smoke test.
vi.mock('./board/board-stage.tsx', () => ({
  BoardStage: () => <div data-testid="board-stage" />,
}));

afterEach(cleanup);

describe('App', () => {
  it('opens the game screen from the main menu', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Play vs Computer' }));
    expect(screen.getByTestId('game-screen')).toBeTruthy();
    expect(await screen.findByTestId('board-stage')).toBeTruthy();
  });

  it('returns to the menu', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Play vs Computer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    expect(screen.getByRole('heading', { name: 'Card Game' })).toBeTruthy();
  });
});

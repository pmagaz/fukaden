import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sounds } from '../audio/sound.ts';
import { StartOverlay } from './start-overlay.tsx';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const wait = () => act(() => vi.advanceTimersByTime(1000));

describe('StartOverlay', () => {
  it('asks for a click only while the browser blocks sound', () => {
    const blocked = vi.spyOn(sounds, 'blocked', 'get').mockReturnValue(false);
    render(<StartOverlay />);
    wait();
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();

    blocked.mockReturnValue(true);
    render(<StartOverlay />);
    wait();
    fireEvent.click(screen.getByRole('button', { name: 'Click to start' }));
    expect(screen.queryByRole('button')).toBeNull();
  });
});

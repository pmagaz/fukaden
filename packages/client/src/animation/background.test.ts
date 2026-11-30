import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { animateWhenHidden } from './background.ts';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('animateWhenHidden', () => {
  it('drives the animations by a timer while the page is hidden, and only then', () => {
    const doc = Object.assign(new EventTarget(), { hidden: false });
    const ticker = { tick: vi.fn(), lagSmoothing: vi.fn() };
    animateWhenHidden(doc as unknown as Document, ticker);
    const show = (visible: boolean) => {
      doc.hidden = !visible;
      doc.dispatchEvent(new Event('visibilitychange'));
    };
    vi.advanceTimersByTime(1000);
    expect(ticker.tick).not.toHaveBeenCalled();

    show(false);
    expect(ticker.lagSmoothing).toHaveBeenLastCalledWith(0);
    vi.advanceTimersByTime(1000);
    const ticks = ticker.tick.mock.calls.length;
    expect(ticks).toBeGreaterThan(20);

    show(true);
    expect(ticker.lagSmoothing).toHaveBeenLastCalledWith(500, 33);
    vi.advanceTimersByTime(1000);
    expect(ticker.tick).toHaveBeenCalledTimes(ticks);
  });
});

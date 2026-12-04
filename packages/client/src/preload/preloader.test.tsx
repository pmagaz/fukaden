import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Preload } from '../screens/loading-screen.tsx';
import { Preloader } from './preloader.ts';

afterEach(cleanup);

/** A response that arrives in two halves, the second when `finish` is called. */
function slowFile(bytes: number) {
  let finish = () => {};
  const half = new Uint8Array(bytes / 2);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(half);
      finish = () => {
        controller.enqueue(half);
        controller.close();
      };
    },
  });
  const response = new Response(body, {
    headers: { 'content-length': String(bytes), 'content-type': 'audio/mpeg' },
  });
  return { response, finish: () => finish() };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('Preloader', () => {
  it('reports progress by weight as the bytes come in, and keeps sounds', async () => {
    const song = slowFile(1000);
    const fetch = vi.fn(async (url: string | URL | Request) =>
      String(url) === '/song.mp3' ? song.response : new Response('x'),
    );
    const p = new Preloader({
      fetch: fetch as typeof globalThis.fetch,
      loadImage: async () => ({}),
    });
    const keys = p.load([{ url: '/song.mp3', keep: true, weight: 3 }, { url: '/a.webp' }]);
    expect(p.progress(keys)).toBe(0);
    await tick();
    // The picture is in, and half of the song.
    expect(p.progress(keys)).toBeCloseTo((1 + 3 * 0.5) / 4);
    song.finish();
    const blob = await p.blob('/song.mp3');
    expect(p.progress(keys)).toBe(1);
    expect(blob?.size).toBe(1000);
    expect(blob?.type).toBe('audio/mpeg');
  });

  it('loads each file once, whoever asks for it; pictures as images, sounds as bytes', async () => {
    const fetch = vi.fn(async () => new Response('x'));
    const loadImage = vi.fn(async (url: string) => ({ url }));
    const p = new Preloader({ fetch: fetch as typeof globalThis.fetch, loadImage });
    p.load([{ url: '/a.webp' }, { url: '/b.webp' }, { url: '/c.mp3', keep: true }]);
    p.load([{ url: '/a.webp' }]);
    await p.blob('/c.mp3');
    expect(loadImage.mock.calls).toEqual([['/a.webp'], ['/b.webp']]);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('counts a file that failed as loaded, so the game still starts', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetch = vi.fn(async () => new Response('', { status: 404 }));
    const p = new Preloader({ fetch: fetch as typeof globalThis.fetch });
    const code = vi.fn(() => Promise.reject(new Error('offline')));
    const keys = p.load([
      { url: '/gone.mp3', keep: true },
      { key: 'board', load: code },
    ]);
    expect(await p.blob('/gone.mp3')).toBeNull();
    await tick();
    expect(p.progress(keys)).toBe(1);
    expect(p.objectUrl('/gone.mp3')).toBeNull();
  });
});

describe('Preload', () => {
  it('shows a progress bar until everything is loaded, then the screen', async () => {
    const song = slowFile(1000);
    const p = new Preloader({ fetch: (async () => song.response) as typeof globalThis.fetch });
    render(
      <Preload preloader={p} assets={[{ url: '/song.mp3', keep: true }]} title="Loading…">
        <p>Main menu</p>
      </Preload>,
    );
    expect(screen.getByRole('progressbar', { name: 'Loading…' })).toBeTruthy();
    await act(tick);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('50');
    await act(async () => {
      song.finish();
      await p.blob('/song.mp3');
    });
    expect(screen.getByText('Main menu')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('shows the screen at once when everything is already loaded', () => {
    const p = new Preloader({ skip: true });
    render(
      <Preload preloader={p} assets={[{ url: '/a.webp' }]} title="Loading…">
        <p>Main menu</p>
      </Preload>,
    );
    expect(screen.getByText('Main menu')).toBeTruthy();
  });
});

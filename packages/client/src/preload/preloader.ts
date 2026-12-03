/**
 * Loads what the next screens need before they are shown, with the progress for a loading bar.
 * Every file is fetched once, whatever screen asks for it: pictures end up in the browser's cache,
 * sounds and music are kept, as the players take them from here.
 */
export type Asset =
  /** A picture (warms the cache) or a sound (`keep`: its bytes are kept for the players). */
  | { url: string; keep?: boolean; weight?: number }
  /** A chunk of code, such as the board. */
  | { key: string; load: () => Promise<unknown>; weight?: number };

interface Entry {
  /** 0 to 1. */
  fraction: number;
  done: boolean;
  blob: Blob | null;
  promise: Promise<void>;
}

export interface PreloaderOptions {
  fetch?: typeof fetch;
  /** Everything counts as loaded at once and nothing is fetched (unit tests). */
  skip?: boolean;
}

const keyOf = (asset: Asset): string => ('url' in asset ? asset.url : asset.key);

export class Preloader {
  readonly #entries = new Map<string, Entry>();
  readonly #weights = new Map<string, number>();
  readonly #objectUrls = new Map<string, string>();
  readonly #listeners = new Set<() => void>();
  readonly #fetch: typeof fetch;
  readonly #skip: boolean;

  constructor({ fetch: f = (...args) => fetch(...args), skip = false }: PreloaderOptions = {}) {
    this.#fetch = f;
    this.#skip = skip;
  }

  /** Starts loading what is not loaded or loading yet; returns the keys, for `progress`. */
  load(assets: readonly Asset[]): string[] {
    return assets.map((asset) => {
      const key = keyOf(asset);
      this.#weights.set(key, asset.weight ?? this.#weights.get(key) ?? 1);
      if (!this.#entries.has(key)) this.#start(key, asset);
      return key;
    });
  }

  /** How much of these is loaded, 0 to 1; a file that failed counts as loaded. */
  progress(keys: readonly string[]): number {
    let total = 0;
    let loaded = 0;
    for (const key of keys) {
      const weight = this.#weights.get(key) ?? 1;
      const entry = this.#entries.get(key);
      total += weight;
      loaded += weight * (entry?.done ? 1 : (entry?.fraction ?? 0));
    }
    return total === 0 ? 1 : loaded / total;
  }

  /** Called whenever any progress is made. */
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** The bytes of a sound, loading it if needed; null if it could not be loaded. */
  async blob(url: string): Promise<Blob | null> {
    this.load([{ url, keep: true }]);
    const entry = this.#entries.get(url);
    await entry?.promise;
    return entry?.blob ?? null;
  }

  /** An address for a kept file that needs no download; null when it is not loaded. */
  objectUrl(url: string): string | null {
    const made = this.#objectUrls.get(url);
    if (made) return made;
    const blob = this.#entries.get(url)?.blob;
    if (!blob || typeof URL.createObjectURL !== 'function') return null;
    const objectUrl = URL.createObjectURL(blob);
    this.#objectUrls.set(url, objectUrl);
    return objectUrl;
  }

  #start(key: string, asset: Asset): void {
    const entry: Entry = {
      fraction: 0,
      done: this.#skip,
      blob: null,
      promise: Promise.resolve(),
    };
    this.#entries.set(key, entry);
    if (this.#skip) return;
    const run =
      'url' in asset ? this.#fetchFile(asset.url, entry, asset.keep ?? false) : asset.load();
    entry.promise = run
      .catch((error: unknown) => console.warn(`preload failed: ${key}`, error))
      .finally(() => {
        entry.done = true;
        this.#emit();
      })
      .then(() => {});
  }

  async #fetchFile(url: string, entry: Entry, keep: boolean): Promise<void> {
    const response = await this.#fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const size = Number(response.headers.get('content-length')) || 0;
    const type = response.headers.get('content-type') ?? '';
    if (!response.body || !size) {
      const blob = await response.blob();
      if (keep) entry.blob = blob;
      return;
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (keep) chunks.push(value);
      received += value.length;
      entry.fraction = Math.min(1, received / size);
      this.#emit();
    }
    if (keep) entry.blob = new Blob(chunks as BlobPart[], { type });
  }

  #emit(): void {
    for (const listener of this.#listeners) listener();
  }
}

/** The one the game uses. Unit tests load nothing, so their screens are there at once. */
export const preloader = new Preloader({ skip: import.meta.env.MODE === 'test' });

import type { ClassId } from '@card-game/engine';

// Must not import PixiJS: the screens use it before the board is loaded.

const URLS = import.meta.glob<string>('../../../assets/webp/heroes/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});
const BY_FILE = new Map(Object.entries(URLS).map(([path, url]) => [path.split('/').at(-1), url]));

/** Portraits in /assets/webp/heroes (made by `pnpm images heroes`), one per class; null in classless mode. */
export function heroArtUrl(cls: ClassId | null): string | null {
  return cls === null ? null : (BY_FILE.get(`${cls}.webp`) ?? null);
}

/** The circle of a portrait shown on the board, as fractions of the picture's width. */
export const HERO_CROP: Record<ClassId, { x: number; y: number; r: number }> = {
  ninja: { x: 0.507, y: 0.62, r: 0.45 },
  ronin: { x: 0.54, y: 0.6, r: 0.45 },
  archer: { x: 0.5, y: 0.63, r: 0.45 },
};

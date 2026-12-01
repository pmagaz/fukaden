import { bossFolder, gameData, isBoss, type HeroId } from './game-data.ts';

// Must not import PixiJS: the screens use it before the board is loaded.

// Made by `pnpm images heroes` and `pnpm images bosses`; every class and boss has a folder.
const URLS = import.meta.glob<string>('../../../assets/webp/{heroes,bosses}/*/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});
const BY_FILE = new Map(
  Object.entries(URLS).map(([path, url]) => [path.split('/').slice(-2).join('/'), url]),
);

const picture = (id: HeroId, file: string): string | null =>
  BY_FILE.get(`${isBoss(id) ? bossFolder(id) : id}/${file}.webp`) ?? null;

/** The portrait of a class or boss; null in classless mode. */
export function heroArtUrl(id: HeroId | null): string | null {
  return id === null ? null : picture(id, 'portrait');
}

/** The picture of a hero power. */
export function powerArtUrl(id: HeroId | null): string | null {
  return id === null ? null : picture(id, 'power');
}

/** The class or boss a hero power belongs to; null for the classless one. */
export function powerOwner(powerId: string): HeroId | null {
  return [...gameData.classes, ...gameData.bosses].find((c) => c.heroPower === powerId)?.id ?? null;
}

/** A circle of a picture, as fractions of the picture's width. */
export interface Crop {
  x: number;
  y: number;
  r: number;
}

/** The part of a portrait shown on the board. */
export const HERO_CROP: Record<HeroId, Crop> = {
  ninja: { x: 0.507, y: 0.62, r: 0.45 },
  ronin: { x: 0.54, y: 0.6, r: 0.45 },
  archer: { x: 0.47, y: 0.5, r: 0.36 },
  old_fox: { x: 0.5, y: 0.55, r: 0.42 },
  mountain: { x: 0.5, y: 0.52, r: 0.43 },
  witch: { x: 0.5, y: 0.55, r: 0.41 },
};

/** How the class screen frames a portrait, as fractions of the picture's width. */
interface PanelFrame {
  /** Top of the head: hood, hair or topknot, without loose strands. */
  headTop: number;
  zoom: number;
  /** The point that stays in place when zoomed. */
  x: number;
}

export const PANEL_FRAME: Record<HeroId, PanelFrame> = {
  ninja: { headTop: 0.137, zoom: 1, x: 0.5 },
  ronin: { headTop: 0.091, zoom: 1, x: 0.5 },
  // The head is smaller than in the others.
  archer: { headTop: 0.158, zoom: 1.3, x: 0.42 },
  old_fox: { headTop: 0.172, zoom: 1.15, x: 0.5 },
  mountain: { headTop: 0.14, zoom: 1, x: 0.5 },
  witch: { headTop: 0.172, zoom: 1.15, x: 0.5 },
};

/** Space above every head on the class screen, as a fraction of the frame's width. */
const HEAD_SPACE = 0.038;

/** Place of a portrait in its frame, as fractions of the frame's width. */
export function panelPlace(id: HeroId): { width: number; left: number; top: number } {
  const { headTop, zoom, x } = PANEL_FRAME[id];
  return { width: zoom, left: x * (1 - zoom), top: HEAD_SPACE - headTop * zoom };
}

/** The part of a hero power's picture shown on the board and the class screen. */
export const POWER_CROP: Record<HeroId, Crop> = {
  ninja: { x: 0.5, y: 0.67, r: 0.5 },
  ronin: { x: 0.5, y: 0.63, r: 0.5 },
  archer: { x: 0.5, y: 0.63, r: 0.38 },
  old_fox: { x: 0.5, y: 0.6, r: 0.5 },
  mountain: { x: 0.49, y: 0.68, r: 0.42 },
  witch: { x: 0.5, y: 0.63, r: 0.38 },
};

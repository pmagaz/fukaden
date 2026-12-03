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

/** Every portrait and hero power picture, for the menus. */
export const HERO_ART_URLS: readonly string[] = [...BY_FILE.values()];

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

/** Where the face is in a portrait, whose middle it is in. */
interface Face {
  /** Height of the eyes, as a fraction of the picture's width. */
  eyes: number;
  /** Makes the faces equally large: 1, or more for a smaller face. */
  zoom: number;
}

export const FACES: Record<HeroId, Face> = {
  ninja: { eyes: 0.487, zoom: 1 },
  ronin: { eyes: 0.54, zoom: 1 },
  // The eyes are at 0.487; a little higher in the frame, as the head is less tall than the others.
  archer: { eyes: 0.512, zoom: 1.05 },
  old_fox: { eyes: 0.465, zoom: 1.12 },
  mountain: { eyes: 0.415, zoom: 1.08 },
  witch: { eyes: 0.46, zoom: 1.15 },
};

/** The part of a portrait shown on the board: equal faces, with the eyes a little above the middle. */
export function heroCrop(id: HeroId): Crop {
  const { eyes, zoom } = FACES[id];
  return { x: 0.5, y: eyes + 0.02 / zoom, r: 0.45 / zoom };
}

/** Height of the eyes on the class screen, as a fraction of the frame's width. */
const EYE_LINE = 0.425;

/** Place of a portrait in its frame, as fractions of the frame's width. */
export function panelPlace(id: HeroId): { width: number; left: number; top: number } {
  const { eyes, zoom } = FACES[id];
  return { width: zoom, left: 0.5 * (1 - zoom), top: EYE_LINE - eyes * zoom };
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

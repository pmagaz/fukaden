import type { ClassId } from '@card-game/engine';
import { gameData } from './game-data.ts';

// Must not import PixiJS: the screens use it before the board is loaded.

// Made by `pnpm images heroes`; every class has a folder.
const URLS = import.meta.glob<string>('../../../assets/webp/heroes/*/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});
const BY_FILE = new Map(
  Object.entries(URLS).map(([path, url]) => [path.split('/').slice(-2).join('/'), url]),
);

/** The class portrait; null in classless mode. */
export function heroArtUrl(cls: ClassId | null): string | null {
  return cls === null ? null : (BY_FILE.get(`${cls}/portrait.webp`) ?? null);
}

/** The picture of a class's hero power. */
export function powerArtUrl(cls: ClassId | null): string | null {
  return cls === null ? null : (BY_FILE.get(`${cls}/power.webp`) ?? null);
}

/** The class a hero power belongs to; null for the classless one. */
export function powerClass(powerId: string): ClassId | null {
  return gameData.classes.find((c) => c.heroPower === powerId)?.id ?? null;
}

/** A circle of a picture, as fractions of the picture's width. */
export interface Crop {
  x: number;
  y: number;
  r: number;
}

/** The part of a portrait shown on the board. */
export const HERO_CROP: Record<ClassId, Crop> = {
  ninja: { x: 0.507, y: 0.62, r: 0.45 },
  ronin: { x: 0.54, y: 0.6, r: 0.45 },
  archer: { x: 0.47, y: 0.5, r: 0.36 },
};

/** How the class screen frames a portrait whose head is smaller than in the others. */
export const PANEL_FRAME: Partial<Record<ClassId, { zoom: number; x: string; y: string }>> = {
  // From the top of the hair; the face in the middle.
  archer: { zoom: 1.3, x: '42%', y: '14%' },
};

/** The part of a hero power's picture shown on the board and the class screen. */
export const POWER_CROP: Record<ClassId, Crop> = {
  ninja: { x: 0.53, y: 0.67, r: 0.47 },
  ronin: { x: 0.48, y: 0.63, r: 0.47 },
  archer: { x: 0.5, y: 0.63, r: 0.34 },
};

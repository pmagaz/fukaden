import type { BossId, CardDefinition, ClassId } from '@card-game/engine';
import { bossFolder } from './game-data.ts';

// Must not import PixiJS: kept next to the other pictures of the game.

// Made by `pnpm images`. A picture has the name of its card
// (Kunai Runner is `kunai-runner`), in the folder of the card's class and type.
const URLS = import.meta.glob<string>(
  '../../../assets/webp/{heroes/*,bosses/*,neutral}/{minions,spells,traps}/*.webp',
  { eager: true, query: '?url', import: 'default' },
);
const BY_FILE = new Map(
  Object.entries(URLS).map(([path, url]) => [path.split('/').slice(-3).join('/'), url]),
);

/** Every picture there is, as `ninja/minions/kunai-runner.webp`. */
export const CARD_ART_FILES: readonly string[] = [...BY_FILE.keys()];

export function cardArtFile(card: CardDefinition): string {
  const folder = card.boss ? bossFolder(card.boss) : (card.class ?? 'neutral');
  return `${folder}/${card.type}s/${card.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.webp`;
}

/** The picture of a card; null when it has none yet. */
export function cardArtUrl(card: CardDefinition): string | null {
  return BY_FILE.get(cardArtFile(card)) ?? null;
}

/** The pictures a match needs: those of its classes and bosses and the neutral ones. */
export function matchArtUrls(
  classes: readonly (ClassId | null)[],
  bosses: readonly (BossId | null)[] = [],
): string[] {
  const folders = new Set<string>([
    'neutral',
    ...classes.filter((c) => c !== null),
    ...bosses.filter((b) => b !== null).map(bossFolder),
  ]);
  return [...BY_FILE]
    .filter(([file]) => folders.has(file.split('/')[0] ?? ''))
    .map(([, url]) => url);
}

/** What has to be seen of a picture, as fractions of its width. */
export interface Focus {
  x: number;
  y: number;
  /** Width of the part that is shown. */
  w: number;
}

const MINION: Focus = { x: 0.5, y: 0.34, w: 0.92 };
const OBJECT: Focus = { x: 0.5, y: 0.65, w: 0.9 };

/** For a minion the face, for a spell or Trap the middle of the object. */
const FOCUS: Readonly<Record<string, Focus>> = {
  kunai_runner: { x: 0.52, y: 0.34, w: 0.99 },
  shadow_initiate: { x: 0.5, y: 0.34, w: 0.83 },
  smoke_sentinel: { x: 0.5, y: 0.32, w: 0.87 },
  venomblade: { x: 0.58, y: 0.3, w: 0.87 },
  trap_master: { x: 0.52, y: 0.32, w: 0.99 },
  shinobi_elite: { x: 0.52, y: 0.24, w: 0.92 },
  ninja_star: { x: 0.47, y: 0.69, w: 0.86 },
  smoke_bomb: { x: 0.56, y: 0.61, w: 0.86 },
  venom_coat: { x: 0.52, y: 0.4, w: 0.96 },
  caltrops: { x: 0.5, y: 0.62, w: 0.96 },
  feint: { x: 0.48, y: 0.42, w: 0.86 },
  blade_challenger: { x: 0.5, y: 0.28, w: 0.99 },
  iron_retainer: { x: 0.5, y: 0.28, w: 0.92 },
  shoulder_throw: { x: 0.53, y: 0.46, w: 0.92 },
};

/** Where the focus of a minion lies in the shown part, from the top. */
const FACE_AT = 0.42;

/** The part of a picture that fills a box of the given shape, as fractions of its width. */
export function cardArtCrop(
  card: CardDefinition,
  box: { w: number; h: number },
  picture: { width: number; height: number },
): { x: number; y: number; w: number; h: number } {
  const focus = FOCUS[card.id] ?? (card.type === 'minion' ? MINION : OBJECT);
  const full = picture.height / picture.width;
  const w = Math.min(focus.w, 1, (full * box.w) / box.h);
  const h = (w * box.h) / box.w;
  const inside = (v: number, max: number) => Math.min(Math.max(0, v), Math.max(0, max));
  return {
    x: inside(focus.x - w / 2, 1 - w),
    y: inside(focus.y - h * (card.type === 'minion' ? FACE_AT : 0.5), full - h),
    w,
    h,
  };
}

import type { BossId, ClassId } from '@card-game/engine';
import { MENU_TRACK, TRACKS } from '../audio/tracks.ts';
import { SAMPLES, sampleUrl } from '../audio/samples.ts';
import { music as player, trackUrl } from '../audio/music.ts';
import { BOARDS } from '../boards.ts';
import { BUTTON_ART } from '../button-art.ts';
import { CARD_BACKS } from '../card-backs.ts';
import { matchArtUrls } from '../card-art.ts';
import { HERO_ART_URLS } from '../hero-art.ts';
import { MENU_BACKGROUNDS } from '../menu-background.ts';
import { settingsStore } from '../settings/settings-store.ts';
import type { Asset } from './preloader.ts';

// Weights for the loading bar, about how long each takes compared with a picture.
const MUSIC_WEIGHT = 12;
const SOUND_WEIGHT = 0.3;
const BOARD_CODE_WEIGHT = 4;

/** Music only when it will be heard. */
function music(track: number): Asset[] {
  const { music: on, volume } = settingsStore.getState();
  const url = trackUrl((TRACKS[track] ?? TRACKS[0]).file);
  return on && volume > 0 && url ? [{ url, keep: true, weight: MUSIC_WEIGHT }] : [];
}

/** The track a match opens with; by default the next one, chosen ahead at random. */
const matchMusic = (track = player.nextMatchTrack): Asset[] => music(track);

const pictures = (urls: readonly string[]): Asset[] => urls.map((url) => ({ url }));

/** Before the main menu: its music, every sound, and the pictures of all the menus (with both
 * backgrounds: the menu fades from one to the other). */
export function menuAssets(): Asset[] {
  const sounds = Object.values(SAMPLES)
    .map(sampleUrl)
    .filter((url) => url !== undefined)
    .map((url): Asset => ({ url, keep: true, weight: SOUND_WEIGHT }));
  return [
    ...music(MENU_TRACK),
    ...sounds,
    ...pictures([
      ...MENU_BACKGROUNDS,
      BUTTON_ART.url,
      ...HERO_ART_URLS,
      ...Object.values(BOARDS).map((b) => b.url),
      ...Object.values(CARD_BACKS).map((b) => b.url),
    ]),
  ];
}

/** The board's code (PixiJS), loaded with the game screen. */
const boardCode: Asset = {
  key: 'board-stage',
  load: () => import('../board/board-stage.tsx'),
  weight: BOARD_CODE_WEIGHT,
};

/** While a class is being chosen: the match music, the board, and a boss's cards. */
export function classScreenAssets(boss: BossId | null): Asset[] {
  return [...matchMusic(), boardCode, ...(boss ? pictures(matchArtUrls([], [boss])) : [])];
}

/** Everything a match needs before it starts: its music, the board and the cards of both sides. */
export function matchAssets(
  classes: readonly (ClassId | null)[],
  bosses: readonly (BossId | null)[],
  track?: number,
): Asset[] {
  return [
    ...matchMusic(track),
    boardCode,
    ...pictures([
      BOARDS[settingsStore.getState().board].url,
      BUTTON_ART.url,
      ...Object.values(CARD_BACKS).map((b) => b.url),
      ...matchArtUrls(classes, bosses),
    ]),
  ];
}

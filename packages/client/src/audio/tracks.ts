/**
 * The music, in playing order. The gains bring the recordings to one level, below the sounds.
 */
export const TRACKS = [
  { file: 'music02.mp3', name: 'Song 1', gain: 0.17 },
  { file: 'music.mp3', name: 'Song 2', gain: 0.17 },
  { file: 'music03.mp3', name: 'Song 3', gain: 0.24 },
] as const;

/** Plays over and over in the menus, whatever song is chosen for the match. */
export const MENU_TRACK = 0;

/** Opens every match, unless the player has chosen one; the others follow. */
export const MATCH_TRACK = 2;

/** A track, named after its file, that plays over and over, or all of them in turn. */
export type Song = (typeof TRACKS)[number]['file'] | 'all';

export const SONGS: readonly Song[] = ['all', ...TRACKS.map((t) => t.file)];

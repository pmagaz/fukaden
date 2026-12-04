/**
 * The music. The gains bring the recordings to one level, below the sounds.
 */
export const TRACKS = [
  { file: 'music02.mp3', name: 'Song 1', gain: 0.17 },
  { file: 'music.mp3', name: 'Song 2', gain: 0.17 },
  { file: 'music03.mp3', name: 'Song 3', gain: 0.24 },
] as const;

/** Plays over and over in the menus. */
export const MENU_TRACK = 0;

/** A match plays one of these, drawn at random, for the whole match. */
export const MATCH_TRACKS: readonly number[] = [1, 2];

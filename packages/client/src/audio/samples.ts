/** Recorded sounds in /assets/sound, by file name; a new file there only needs a row in SAMPLES. */
const URLS = import.meta.glob<string>('../../../../assets/sound/*.{mp3,wav}', {
  eager: true,
  query: '?url',
  import: 'default',
});
const BY_FILE = new Map(Object.entries(URLS).map(([path, url]) => [path.split('/').at(-1), url]));

export interface Sample {
  file: string;
  /** Evens out how loud the recordings are. */
  gain: number;
  /** Silence at the start that is left out, in seconds, so hits sound on time. */
  skip: number;
}

const s = (file: string, gain: number, skip = 0): Sample => ({ file, gain, skip });

/**
 * Every sound of the game. No recording is used twice (test enforced), so moments without one of
 * their own are silent. `sword-attack.mp3` and `punch02.mp3` are copies of `hero-katana.mp3` and
 * `card-on-deck.mp3`, so nothing uses them.
 */
export const SAMPLES = {
  // Menus
  intro: s('intro.mp3', 0.35),
  classChosen: s('mode-selection.mp3', 0.6, 0.25),
  rivalChosen: s('class-selection.mp3', 1.6, 0.08),
  // Cards
  play: s('playing-card.mp3', 2.2, 0.25),
  land: s('card-on-deck.wav', 0.6, 0.12),
  coin: s('coin-pickup.mp3', 0.5),
  trap: s('ninja-star 2.mp3', 0.8, 0.05),
  endTurn: s('card-on-deck.mp3', 0.6, 0.18),
  // Fights
  heroKatana: s('hero-katana.mp3', 0.8),
  slash: s('sword-slice.mp3', 0.9, 0.15),
  slashHeavy: s('sword-slice-heavy.mp3', 0.8, 0.29),
  stab: s('sword-stab.mp3', 0.65, 0.15),
  clash: s('sword-hit.mp3', 0.35),
  arrow: s('arrow.mp3', 0.7, 0.12),
  star: s('ninja-star.mp3', 0.7, 0.03),
  damage: s('punch.mp3', 0.55, 0.09),
  damageHeavy: s('impact.mp3', 0.5, 0.03),
  bloodHero: s('blood.mp3', 1.3, 0.27),
  bloodMinion: s('blood02.mp3', 0.3, 0.02),
} as const satisfies Record<string, Sample>;

export type SoundName = keyof typeof SAMPLES;

export const isSoundName = (name: string): name is SoundName => Object.hasOwn(SAMPLES, name);

export const sampleUrl = (sample: Sample): string | undefined => BY_FILE.get(sample.file);

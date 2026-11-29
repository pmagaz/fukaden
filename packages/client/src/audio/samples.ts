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
  /** Speed and pitch: below 1 is slower and lower. */
  rate: number;
  /** Faded out after this many seconds; null = played to the end. */
  length: number | null;
}

const s = (
  file: string,
  gain: number,
  skip = 0,
  { rate = 1, length = null }: { rate?: number; length?: number | null } = {},
): Sample => ({ file, gain, skip, rate, length });

/**
 * Every sound of the game. Several recordings of one sound take turns. Sounds without a recording
 * of their own borrow the closest one, at another pitch or cut short.
 */
export const SAMPLES = {
  // Menus
  intro: [s('intro.mp3', 0.35)],
  classChosen: [s('mode-selection.mp3', 0.6, 0.25)],
  rivalChosen: [s('class-selection.mp3', 1.6, 0.08, { length: 1.2 })],
  click: [s('playing-card.mp3', 1.2, 0.35, { rate: 1.3 })],
  // Cards
  draw: [s('playing-card.mp3', 1.4, 0.25)],
  play: [s('playing-card.mp3', 2.2, 0.25)],
  summon: [s('card-on-deck.wav', 0.6, 0.12)],
  burn: [s('playing-card.mp3', 2.2, 0.25, { rate: 0.55 })],
  coin: [s('coin-pickup.mp3', 0.5)],
  spell: [s('class-selection.mp3', 1.4, 0.08, { rate: 1.2, length: 0.7 })],
  trapSet: [s('card-on-deck.wav', 0.4, 0.12)],
  trap: [s('sword-stab.mp3', 0.5, 0.15, { rate: 0.85, length: 0.6 })],
  // Swings
  attack: [s('playing-card.mp3', 1.8, 0.25, { rate: 0.75 })],
  // The Ronin's alone. sword-attack.mp3 is the same recording, so nothing uses that file.
  heroKatana: [s('hero-katana.mp3', 0.8)],
  smoke: [s('playing-card.mp3', 2, 0.2, { rate: 0.45 })],
  // Hits
  slash: [s('sword-slice.mp3', 0.9, 0.15)],
  slashHeavy: [s('sword-slice-heavy.mp3', 0.8, 0.29)],
  stab: [s('sword-stab.mp3', 0.65, 0.15)],
  clash: [s('sword-hit.mp3', 0.35)],
  arrow: [s('arrow.mp3', 0.7, 0.12)],
  star: [s('ninja-star.mp3', 0.7, 0.03), s('ninja-star 2.mp3', 0.8, 0.05)],
  damage: [s('punch.mp3', 0.55, 0.09), s('punch02.mp3', 0.7, 0.16)],
  damageHeavy: [s('impact.mp3', 0.5, 0.03)],
  bloodHero: [s('blood.mp3', 1.3, 0.27)],
  bloodMinion: [s('blood02.mp3', 0.3, 0.02)],
  death: [s('impact.mp3', 0.35, 0.03, { rate: 0.7 })],
  // States
  shield: [s('sword-hit.mp3', 0.25, 0, { rate: 1.5 })],
  freeze: [s('ninja-star 2.mp3', 0.5, 0.05, { rate: 1.5 })],
  silence: [s('sword-hit.mp3', 0.2, 0, { rate: 0.6 })],
  heal: [s('coin-pickup.mp3', 0.25, 0, { rate: 0.75, length: 0.6 })],
  // Moments
  endTurn: [s('card-on-deck.mp3', 0.6, 0.18)],
  turnStart: [s('class-selection.mp3', 1.2, 0.08, { length: 0.8 })],
  victory: [s('mode-selection.mp3', 0.4, 0.25, { rate: 1.2, length: 0.9 })],
  win: [s('intro.mp3', 0.35)],
  lose: [s('intro.mp3', 0.35, 0, { rate: 0.7, length: 4 })],
} as const satisfies Record<string, readonly Sample[]>;

export type SoundName = keyof typeof SAMPLES;

export const isSoundName = (name: string): name is SoundName => Object.hasOwn(SAMPLES, name);

export const sampleUrl = (sample: Sample): string | undefined => BY_FILE.get(sample.file);

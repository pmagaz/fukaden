/** Recorded sounds in /assets/sound, each named after its event (`cardPlayed` is `card-played`). */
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
 * their own are silent. `sword-attack.mp3` is a copy of `hero-katana.mp3`, and
 * `card-on-deck.mp3` and `punch02.mp3` are one and the same punch: nothing uses them.
 */
export const SAMPLES = {
  // Menus
  intro: s('intro.mp3', 0.35),
  classChosen: s('class-chosen.mp3', 0.6, 0.25),
  gameStarted: s('game-started.mp3', 1.6, 0.08),
  // Cards
  cardPlayed: s('card-played.mp3', 2.2, 0.25),
  cardLanded: s('card-landed.wav', 1),
  coinPlayed: s('coin-played.mp3', 0.5),
  trapTriggered: s('trap-triggered.mp3', 0.8, 0.05),
  endTurn: s('end-turn.mp3', 0.6, 0.02),
  // Fights
  heroKatana: s('hero-katana.mp3', 0.8),
  bladeHit: s('blade-hit.mp3', 0.9, 0.15),
  bladeHitHeavy: s('blade-hit-heavy.mp3', 0.8, 0.29),
  poisonHit: s('poison-hit.mp3', 0.65, 0.15),
  duel: s('duel.mp3', 0.35),
  arrowHit: s('arrow-hit.mp3', 0.7, 0.12),
  starHit: s('star-hit.mp3', 0.7, 0.03),
  blowHit: s('blow-hit.mp3', 0.55, 0.09),
  blowHitHeavy: s('blow-hit-heavy.mp3', 0.5, 0.03),
  bloodHero: s('blood-hero.mp3', 1.3, 0.27),
  bloodMinion: s('blood-minion.mp3', 0.3, 0.02),
} as const satisfies Record<string, Sample>;

export type SoundName = keyof typeof SAMPLES;

export const isSoundName = (name: string): name is SoundName => Object.hasOwn(SAMPLES, name);

export const sampleUrl = (sample: Sample): string | undefined => BY_FILE.get(sample.file);

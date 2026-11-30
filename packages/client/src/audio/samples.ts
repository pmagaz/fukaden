/** Recorded sounds (the music: music.ts) in /assets/sound, each named after its event (`cardPlayed` is `card-played`). */
const URLS = import.meta.glob<string>(
  ['../../../../assets/sound/*.{mp3,wav}', '!**/music*.mp3', '!**/arrrow-cloth.mp3'],
  { eager: true, query: '?url', import: 'default' },
);
const BY_FILE = new Map(Object.entries(URLS).map(([path, url]) => [path.split('/').at(-1), url]));

export interface Sample {
  file: string;
  /** Evens out how loud the recordings are. */
  gain: number;
  /** Silence at the start that is left out, in seconds, so hits sound on time. */
  skip: number;
  /** Faded out by this many seconds after it starts; null = played to the end. */
  length: number | null;
}

const s = (file: string, gain: number, skip = 0, length: number | null = null): Sample => ({
  file,
  gain,
  skip,
  length,
});

/**
 * Every sound of the game. No recording is used twice (test enforced), so moments without one of
 * their own are silent. Not used: `sword-attack.mp3` (copy of `hero-katana.mp3`), `punch02.mp3`
 * (copy of `card-on-deck.mp3`), `card-on-deck.wav` and `intro.mp3` (dropped by the owner).
 */
export const SAMPLES = {
  // Menus
  /** Opens the first screen too. */
  playVsComputer: s('play-vs-computer.mp3', 0.6, 0.25),
  classChosen: s('class-chosen.mp3', 0.5),
  gameStarted: s('game-started.mp3', 1.6, 0.08),
  // Cards (`cardPlayed` also for drawing, grabbing a card from the hand, choosing one of the
  // starting hand, and the rival's cards leaving the hand)
  cardPlayed: s('card-played.mp3', 0.75, 0.25),
  cardOnDeck: s('card-on-deck.mp3', 0.8, 0.1),
  trapTriggered: s('trap-triggered.mp3', 0.8, 0.05),
  endTurn: s('end-turn.mp3', 0.28, 0.02),
  // Fights
  // The recording holds two whooshes; only the second is used. It ends as the blade lands, where
  // `katanaImpact` takes over, or `bladeHit` if the minion survives.
  heroKatana: s('hero-katana.mp3', 0.8, 0.14, 0.27),
  katanaImpact: s('katana-impact.mp3', 0.8, 0.29),
  bladeHit: s('blade-hit.mp3', 0.9, 0.08),
  bladeHitHeavy: s('blade-hit-heavy.mp3', 0.9, 0.15),
  poisonHit: s('poison-hit.mp3', 0.65, 0.15),
  duel: s('duel.mp3', 0.35),
  arrowLaunched: s('arrow-launched.mp3', 0.7, 0.12),
  starLaunched: s('star-launched.mp3', 0.5, 0.13),
  /**
   * An arrow or a thrown star lands, or a spear goes in. The first hit of the long, quiet
   * `arrrow-cloth.mp3`, which is why it is turned up this much.
   */
  impact: s('impact.mp3', 8, 0.24, 0.24),
  blowHit: s('blow-hit.mp3', 0.55, 0.09),
  bloodHero: s('blood-hero.mp3', 1.3, 0.27),
  bloodMinion: s('blood-minion.mp3', 0.3, 0.02),
} as const satisfies Record<string, Sample>;

export type SoundName = keyof typeof SAMPLES;

export const isSoundName = (name: string): name is SoundName => Object.hasOwn(SAMPLES, name);

export const sampleUrl = (sample: Sample): string | undefined => BY_FILE.get(sample.file);

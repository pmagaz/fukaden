/**
 * Recorded sounds (the music: music.ts) in /assets/sound, each named after its event (`cardPlayed`
 * is `card-played`). Those of a fight say who (hero or minion, and the class if it is only one),
 * the weapon, and the moment: swing or launch, impact, blood.
 */
const URLS = import.meta.glob<string>(
  ['../../../../assets/sound/*.{mp3,wav}', '!**/music*.mp3', '!**/archer-arrow-cloth.mp3'],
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
 * their own are silent. Not used: `sword-attack.mp3` (copy of `hero-ronin-katana-swing.mp3`),
 * `punch02.mp3` (copy of `card-on-deck.mp3`), and, dropped by the owner, `card-on-deck.wav`,
 * `intro.mp3`, `play-vs-computer.mp3` and `class-chosen.mp3`.
 */
export const SAMPLES = {
  // Menus
  /** The mouse comes over a class. */
  choose: s('choose.mp3', 0.35, 1.07, 0.42),
  /** A button or option of the menus, and the hero power. */
  select: s('select.mp3', 1, 0.035),
  /** A class is chosen. */
  percussion: s('percussion.mp3', 0.6, 0.2),
  gameStarted: s('game-started.mp3', 1.6, 0.08),
  // Cards (`cardPlayed` also for drawing, grabbing a card from the hand, choosing one of the
  // starting hand, and the rival's cards leaving the hand)
  cardPlayed: s('card-played.mp3', 0.75, 0.25),
  cardOnDeck: s('card-on-deck.mp3', 0.8, 0.1),
  trapTriggered: s('trap-triggered.mp3', 0.8, 0.05),
  endTurn: s('end-turn.mp3', 0.28, 0.02),
  // Fights
  // The recording holds two whooshes; only the second is used. It ends as the blade lands, where
  // `heroRoninKatanaImpact` takes over, or `minionBladeImpactLight` if the minion survives.
  heroRoninKatanaSwing: s('hero-ronin-katana-swing.mp3', 0.8, 0.14, 0.27),
  heroRoninKatanaImpact: s('hero-ronin-katana-impact.mp3', 0.8, 0.29),
  heroNinjaVanish: s('hero-ninja-vanish.mp3', 0.9, 0.05),
  minionBladeImpactLight: s('minion-blade-impact-light.mp3', 0.9, 0.08),
  minionBladeImpactHeavy: s('minion-blade-impact-heavy.mp3', 0.9, 0.15),
  minionBladeImpactHeavy2: s('minion-blade-impact-heavy2.mp3', 0.58, 0.15),
  minionPoisonImpact: s('minion-poison-impact.mp3', 0.65, 0.15),
  /** Two blades meet (a fight); `duel` is the call to one. */
  bladeClash: s('blade-clash.mp3', 0.65, 0.02),
  duel: s('duel.mp3', 0.35),
  archerArrowLaunch: s('archer-arrow-launch.mp3', 0.7, 0.12),
  ninjaStarLaunch: s('ninja-star-launch.mp3', 0.5, 0.13),
  /**
   * An arrow or a thrown star lands, or a spear goes in. The first hit of the long, quiet
   * `archer-arrow-cloth.mp3`, which is why it is turned up this much.
   */
  archerArrowImpact: s('archer-arrow-impact.mp3', 8, 0.24, 0.24),
  minionBlowImpact: s('minion-blow-impact.mp3', 0.55, 0.09),
  heroBlood: s('hero-blood.mp3', 1.04, 0.27),
  minionBloodLight: s('minion-blood-light.mp3', 1.04, 0.02),
  minionBloodHeavy: s('minion-blood-heavy.mp3', 0.24, 0.02),
} as const satisfies Record<string, Sample>;

export type SoundName = keyof typeof SAMPLES;

/** Sounds heard so often that they have more than one recording (the others end in a number). */
const VARIANTS: Partial<Record<SoundName, readonly SoundName[]>> = {
  minionBladeImpactHeavy: ['minionBladeImpactHeavy', 'minionBladeImpactHeavy2'],
};

/** One of the recordings of a sound, never the `last` one again if there is another. */
export function pickVariant(
  name: SoundName,
  last: SoundName | undefined,
  random = Math.random,
): SoundName {
  const others = (VARIANTS[name] ?? [name]).filter((v) => v !== last);
  return others[Math.floor(random() * others.length)] ?? name;
}

export const isSoundName = (name: string): name is SoundName => Object.hasOwn(SAMPLES, name);

export const sampleUrl = (sample: Sample): string | undefined => BY_FILE.get(sample.file);

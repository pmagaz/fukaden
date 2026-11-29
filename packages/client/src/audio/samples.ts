import type { SoundName } from './synth.ts';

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

/** Several recordings of one sound take turns. */
export const SAMPLES: Partial<Record<SoundName, readonly Sample[]>> = {
  intro: [s('intro.mp3', 0.35)],
  modeSelection: [s('mode-selection.mp3', 0.6, 0.25)],
  classSelection: [s('class-selection.mp3', 1.6, 0.08)],
  draw: [s('playing-card.mp3', 1.4, 0.25)],
  play: [s('playing-card.mp3', 2.2, 0.25)],
  summon: [s('card-on-deck.wav', 0.4, 0.1)],
  coin: [s('coin-pickup.mp3', 0.5)],
  swordAttack: [s('sword-attack.mp3', 0.6)],
  heroKatana: [s('hero-katana.mp3', 0.8)],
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
};

export const sampleUrl = (sample: Sample): string | undefined => BY_FILE.get(sample.file);

/** Files in /assets/sound that no sound uses. */
export function unusedFiles(): string[] {
  const used = new Set(Object.values(SAMPLES).flatMap((list) => list.map((x) => x.file)));
  return [...BY_FILE.keys()].filter((f): f is string => f !== undefined && !used.has(f));
}

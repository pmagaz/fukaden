import { COIN_CARD_ID, type FxStyle, type GameEvent, type PlayerId } from '@card-game/engine';
import { gameData } from '../game-data.ts';
import { settingsStore } from '../settings/settings-store.ts';
import { SAMPLES, sampleUrl } from './samples.ts';
import { RECIPES, type SoundName } from './synth.ts';

/** Never play the same sound more than once per this many seconds (area effects hit many targets). */
const MIN_GAP = 0.05;

/** Stands in while the recording is not loaded. */
const STAND_IN: Partial<Record<SoundName, SoundName>> = {
  modeSelection: 'click',
  classSelection: 'click',
  coin: 'spell',
  swordAttack: 'attack',
  heroKatana: 'attack',
  slashHeavy: 'slash',
  stab: 'slash',
  damageHeavy: 'damage',
};

const FADE_IN = 0.01;

/**
 * Plays recordings (samples.ts) or synthesised sounds at the volume from settings. The audio
 * context is created on the first user gesture (browsers block audio before one); until then, and
 * when sound is off, calls do nothing.
 */
class SoundPlayer {
  #ctx: AudioContext | null = null;
  #master: GainNode | null = null;
  readonly #last = new Map<SoundName, number>();
  readonly #buffers = new Map<string, AudioBuffer>();
  /** Whose turn it is among several recordings of one sound. */
  readonly #turn = new Map<SoundName, number>();
  #introWanted = false;
  #introPlayed = false;
  #intro: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

  /** Call from a user gesture. Safe to call often. */
  unlock(): void {
    try {
      if (!this.#ctx) {
        const Ctor = window.AudioContext;
        if (!Ctor) return;
        this.#ctx = new Ctor();
        this.#master = this.#ctx.createGain();
        this.#master.connect(this.#ctx.destination);
        this.#load(this.#ctx);
      }
      if (this.#ctx.state === 'suspended') {
        void this.#ctx.resume().then(
          () => this.#tryIntro(),
          () => {},
        );
      }
    } catch {
      this.#ctx = null;
    }
  }

  #load(ctx: AudioContext): void {
    const samples = new Map(
      Object.values(SAMPLES).flatMap((list) => list.map((x) => [x.file, x] as const)),
    );
    for (const sample of samples.values()) {
      const url = sampleUrl(sample);
      if (!url) continue;
      void (async () => {
        try {
          const response = await fetch(url);
          if (!response.ok) return;
          const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
          this.#buffers.set(sample.file, buffer);
          if (SAMPLES.intro?.includes(sample)) this.#tryIntro();
        } catch {
          // The synthesised sound stands in.
        }
      })();
    }
  }

  play(name: SoundName): void {
    const ctx = this.#ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - (this.#last.get(name) ?? -1) < MIN_GAP) return;
    this.#last.set(name, now);
    try {
      if (this.#playSample(ctx, name)) return;
      const recipe = RECIPES[name] ?? RECIPES[STAND_IN[name] ?? name];
      if (recipe && this.#master) recipe(ctx, this.#master, now + 0.005);
    } catch {
      // A failing sound must never break the game.
    }
  }

  /** The intro plays once per visit, on the menu, as soon as the browser allows sound. */
  startIntro(): void {
    this.#introWanted = true;
    this.#tryIntro();
  }

  stopIntro(): void {
    this.#introWanted = false;
    const playing = this.#intro;
    const ctx = this.#ctx;
    this.#intro = null;
    if (!playing || !ctx) return;
    try {
      const now = ctx.currentTime;
      playing.gain.gain.cancelScheduledValues(now);
      playing.gain.gain.setTargetAtTime(0, now, 0.15);
      playing.source.stop(now + 1);
    } catch {
      // Already over.
    }
  }

  #tryIntro(): void {
    if (!this.#introWanted || this.#introPlayed) return;
    const ctx = this.#ready();
    if (!ctx) return;
    try {
      this.#intro = this.#playSample(ctx, 'intro');
      this.#introPlayed = this.#intro !== null;
    } catch {
      // Silent menu.
    }
  }

  /** The running context with the volume set, or null when nothing may sound. */
  #ready(): AudioContext | null {
    const { sound, volume } = settingsStore.getState();
    const ctx = this.#ctx;
    if (!sound || volume <= 0 || !ctx || !this.#master || ctx.state !== 'running') return null;
    this.#master.gain.value = volume;
    return ctx;
  }

  #playSample(
    ctx: AudioContext,
    name: SoundName,
  ): { source: AudioBufferSourceNode; gain: GainNode } | null {
    const list = SAMPLES[name];
    if (!list?.length || !this.#master) return null;
    const turn = this.#turn.get(name) ?? 0;
    const sample = list[turn % list.length];
    const buffer = sample && this.#buffers.get(sample.file);
    if (!buffer) return null;
    this.#turn.set(name, turn + 1);
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    // Cutting in after the silence must not click.
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(sample.gain, now + FADE_IN);
    gain.connect(this.#master);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    source.onended = () => gain.disconnect();
    source.start(now, sample.skip);
    return { source, gain };
  }
}

export const sounds = new SoundPlayer();

/** What the sounds need to know about the board. */
export interface SoundScene {
  hitStyle: (source: number | null) => FxStyle;
  /** Who draws blood with this hit. */
  bleeds: (source: number | null) => 'hero' | 'minion' | null;
}

/** Hits from this much damage on, and kills, sound heavier. */
const HEAVY = 3;

const isBlade = (style: FxStyle) => /^slash|^double_cut$|^poison$/.test(style);

/** The sound of a hit matches the weapon that made it (13-classes.md §11.6). */
function hitSound(style: FxStyle, heavy: boolean): SoundName {
  if (style === 'clash') return 'clash';
  if (style === 'poison') return 'stab';
  if (isBlade(style)) return heavy ? 'slashHeavy' : 'slash';
  if (style.startsWith('arrow')) return 'arrow';
  if (style === 'thrown_star') return 'star';
  return heavy ? 'damageHeavy' : 'damage';
}

function mainSound(
  event: GameEvent,
  me: PlayerId,
  scene: SoundScene = { hitStyle: () => 'blunt', bleeds: () => null },
): SoundName | null {
  switch (event.type) {
    case 'CardDrawn':
    case 'CardGenerated':
      return event.cardId === COIN_CARD_ID ? 'coin' : 'draw';
    case 'CardBurned':
    case 'FatigueDamage':
      return 'burn';
    case 'CardPlayed':
      // The player's own minion is already over the board; its only sound is the landing.
      return event.player === me && gameData.db[event.cardId ?? '']?.type === 'minion'
        ? null
        : 'play';
    case 'MinionSummoned':
      return 'summon';
    case 'SpellCast':
      return event.cardId === COIN_CARD_ID ? 'coin' : 'spell';
    case 'HeroPowerUsed':
      // A strike sounds when the blade is swung.
      return gameData.powerDb[event.powerId]?.strike ? null : 'heroPower';
    case 'AttackDeclared':
      if (scene.bleeds(event.attacker) === 'hero') return 'heroKatana';
      return isBlade(scene.hitStyle(event.attacker)) ? 'swordAttack' : 'attack';
    case 'DamageDealt':
      return hitSound(
        scene.hitStyle(event.source),
        event.amount >= HEAVY || event.healthAfter <= 0,
      );
    case 'TrapAttached':
      return 'trapSet';
    case 'TrapTriggered':
      return 'trap';
    case 'FightStarted':
      return 'clash';
    case 'ChallengeChanged':
      return event.challenger === null ? null : 'clash';
    case 'VictoryTriggered':
      return 'victory';
    case 'MinionReturnedToHand':
      return 'play';
    case 'AttackRedirected':
      return 'attack';
    case 'KeywordChanged':
      return event.keyword === 'stealth' && event.gained ? 'smoke' : null;
    case 'Healed':
      return 'heal';
    case 'OmamoriBroken':
      return 'shield';
    case 'MinionDied':
      return 'death';
    case 'Frozen':
      return 'freeze';
    case 'Silenced':
      return 'silence';
    case 'TurnStarted':
      return event.player === me ? 'turnStart' : null;
    case 'GameOver':
      if (event.result === 'draw') return null;
      return event.winner === me ? 'win' : 'lose';
    default:
      return null;
  }
}

/** The sounds an engine event makes, from the local player's point of view. */
export function soundsFor(event: GameEvent, me: PlayerId, scene?: SoundScene): SoundName[] {
  const main = mainSound(event, me, scene);
  const names = main ? [main] : [];
  if (event.type === 'DamageDealt' && event.amount > 0) {
    const by = scene?.bleeds(event.source);
    if (by) names.push(by === 'hero' ? 'bloodHero' : 'bloodMinion');
  }
  return names;
}

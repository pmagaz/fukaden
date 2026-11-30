import { KATANA, KATANA_BLOOD, KATANA_KILL_BLOOD, KATANA_WHOLE } from '../board/katana.ts';
import type { FxStyle, GameEvent, PlayerId } from '@card-game/engine';
import { gameData } from '../game-data.ts';
import { settingsStore } from '../settings/settings-store.ts';
import { pickVariant, SAMPLES, sampleUrl, type Sample, type SoundName } from './samples.ts';

/** Never play the same sound more than once per this many seconds (area effects hit many targets). */
const MIN_GAP = 0.05;

/** Heard on the first screen, and again when a game is started from it. */
const INTRO: SoundName = 'playVsComputer';

const FADE_IN = 0.01;
const FADE_OUT = 0.05;

/**
 * Plays the recordings (samples.ts) at the volume from settings. Browsers
 * block audio before the first user gesture; until then, and when sound is off, calls do nothing.
 */
class SoundPlayer {
  #ctx: AudioContext | null = null;
  #master: GainNode | null = null;
  readonly #last = new Map<SoundName, number>();
  /** The recording heard last, of the sounds that have several. */
  readonly #variant = new Map<SoundName, SoundName>();
  readonly #buffers = new Map<string, AudioBuffer>();
  #introWanted = false;
  #introPlayed = false;
  #introSounding = false;

  /** Loads the recordings; call once at startup, so they are ready when sound is allowed. */
  prepare(): void {
    try {
      if (!this.#ctx) {
        const Ctor = window.AudioContext;
        if (!Ctor) return;
        this.#ctx = new Ctor();
        this.#master = this.#ctx.createGain();
        this.#master.connect(this.#ctx.destination);
        // Silences what is already playing, too.
        settingsStore.subscribe(() => this.#applyVolume());
        this.#ctx.addEventListener('statechange', () => this.#tryIntro());
        this.#load(this.#ctx);
      }
    } catch {
      this.#ctx = null;
    }
  }

  /** Is the browser still waiting for a click or key press before it allows sound? */
  get blocked(): boolean {
    const { sound, volume } = settingsStore.getState();
    return sound && volume > 0 && this.#ctx?.state === 'suspended';
  }

  /** Call from a user gesture. Safe to call often. */
  unlock(): void {
    this.prepare();
    const ctx = this.#ctx;
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {
      // Stays silent.
    }
  }

  #load(ctx: AudioContext): void {
    for (const sample of Object.values(SAMPLES)) {
      const url = sampleUrl(sample);
      if (!url) continue;
      void (async () => {
        try {
          const response = await fetch(url);
          if (!response.ok) return;
          const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
          this.#buffers.set(sample.file, buffer);
          this.#tryIntro();
        } catch {
          // That sound stays silent.
        }
      })();
    }
  }

  /** `delay` in seconds. */
  play(name: SoundName, delay = 0): void {
    const ctx = this.#ready();
    if (!ctx) return;
    // Not on top of itself.
    if (name === INTRO && this.#introSounding) return;
    const now = ctx.currentTime;
    if (now - (this.#last.get(name) ?? -1) < MIN_GAP) return;
    this.#last.set(name, now);
    try {
      const variant = pickVariant(name, this.#variant.get(name));
      this.#variant.set(name, variant);
      this.#playSample(ctx, variant, delay);
    } catch {
      // A failing sound must never break the game.
    }
  }

  /** The intro plays once per visit, on the menu, as soon as the browser allows sound. */
  startIntro(): void {
    this.#introWanted = true;
    this.#tryIntro();
  }

  /** The menu was left: an intro that has not started yet stays out, one that has plays on. */
  leaveMenu(): void {
    this.#introWanted = false;
  }

  #tryIntro(): void {
    if (!this.#introWanted || this.#introPlayed) return;
    const ctx = this.#ready();
    if (!ctx) return;
    try {
      const source = this.#playSample(ctx, INTRO);
      if (!source) return;
      this.#introPlayed = true;
      this.#introSounding = true;
      source.addEventListener('ended', () => {
        this.#introSounding = false;
      });
    } catch {
      // Silent menu.
    }
  }

  /** The running context with the volume set, or null when nothing may sound. */
  #ready(): AudioContext | null {
    const { sound, volume } = settingsStore.getState();
    const ctx = this.#ctx;
    if (!sound || volume <= 0 || !ctx || !this.#master || ctx.state !== 'running') return null;
    this.#applyVolume();
    return ctx;
  }

  #applyVolume(): void {
    const { sound, volume } = settingsStore.getState();
    if (this.#master) this.#master.gain.value = sound ? volume : 0;
  }

  #playSample(ctx: AudioContext, name: SoundName, delay = 0): AudioBufferSourceNode | null {
    const sample: Sample = SAMPLES[name];
    if (!this.#master) return null;
    const buffer = this.#buffers.get(sample.file);
    if (!buffer) return null;
    const now = ctx.currentTime + delay;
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
    if (sample.length !== null) {
      const end = now + sample.length;
      gain.gain.setValueAtTime(sample.gain, end - FADE_OUT);
      gain.gain.linearRampToValueAtTime(0, end);
      source.stop(end);
    }
    // Shows in the browser console (level Verbose) which file was heard.
    if (import.meta.env.DEV) console.debug(`sound: ${name} = ${sample.file}`);
    return source;
  }
}

export const sounds = new SoundPlayer();

/** What the sounds need to know about the board. */
export interface SoundScene {
  /** The player at this screen. */
  readonly me: PlayerId;
  hitStyle: (source: number | null) => FxStyle;
  isHero: (uid: number) => boolean;
  /** Does this source hit with an arrow or thrown star? */
  flies: (source: number) => boolean;
  /** Who draws blood with this hit. */
  bleeds: (source: number | null) => 'hero' | 'minion' | null;
  /** Whose attack the Omamori of this character has just absorbed; null: it was not an attack. */
  wardedFrom: (uid: number) => number | null;
}

/** Hits from this much damage on, and kills, sound heavier. */
const HEAVY = 3;

const isHeavy = (hit: { amount: number; healthAfter: number }) =>
  hit.amount >= HEAVY || hit.healthAfter <= 0;

const isBlade = (style: FxStyle) => /^slash|^double_cut$|^clash$/.test(style);

/** The sound of a hit matches the weapon that made it (13-classes.md §11.6). */
function hitSound(style: FxStyle, heavy: boolean): SoundName {
  if (style === 'poison') return 'minionPoisonImpact';
  // A spear goes in as an arrow does; it must not ring like a sword.
  if (style === 'thrust') return 'archerArrowImpact';
  if (isBlade(style)) return heavy ? 'minionBladeImpactHeavy' : 'minionBladeImpactLight';
  // A thrown-star minion that attacks has its blade in hand.
  if (style === 'thrown_star') return 'minionBladeImpactLight';
  return 'minionBlowImpact';
}

/** Arrows, thrown stars and the Ronin's katana: an impact, then blood. */
function strikesHard(source: number | null, scene: SoundScene): boolean {
  if (source === null) return false;
  return scene.flies(source) || (scene.isHero(source) && isBlade(scene.hitStyle(source)));
}

function mainSound(
  event: GameEvent,
  scene: SoundScene = {
    me: 0,
    hitStyle: () => 'blunt',
    isHero: () => false,
    flies: () => false,
    bleeds: () => null,
    wardedFrom: () => null,
  },
): SoundName | null {
  switch (event.type) {
    case 'CardPlayed':
      // The rival's cards are heard leaving the hand. The player's own minion was heard when it was
      // grabbed, and is heard again when it lands.
      if (event.player !== scene.me) return 'cardPlayed';
      return gameData.db[event.cardId ?? '']?.type === 'minion' ? null : 'cardPlayed';
    case 'TurnStarted':
      // With the banner. The rival's turn was heard when the player pressed the button.
      return event.player === scene.me ? 'endTurn' : null;
    case 'CardDrawn':
      return 'cardPlayed';
    case 'MinionSummoned':
    case 'TrapAttached':
      return 'cardOnDeck';
    case 'AttackDeclared':
      // A minion's weapon is heard when it hits.
      return scene.isHero(event.attacker) ? 'heroRoninKatanaSwing' : null;
    case 'DamageDealt':
      if (strikesHard(event.source, scene)) {
        if (event.source !== null && scene.flies(event.source)) return 'archerArrowImpact';
        // A minion that survives the katana is only cut.
        const survives = event.healthAfter > 0 && !scene.isHero(event.target);
        return survives ? 'minionBladeImpactLight' : 'heroRoninKatanaImpact';
      }
      return hitSound(scene.hitStyle(event.source), isHeavy(event));
    case 'OmamoriBroken': {
      // The attack does no damage but is heard, as a light hit.
      const attacker = scene.wardedFrom(event.uid);
      if (attacker === null) return null;
      return scene.flies(attacker)
        ? 'archerArrowImpact'
        : hitSound(scene.hitStyle(attacker), false);
    }
    case 'HeroPowerUsed':
      // The others are heard by their hits.
      return event.powerId === 'vanish' ? 'heroNinjaVanish' : null;
    case 'TrapTriggered':
      return 'trapTriggered';
    case 'FightStarted':
      return 'bladeClash';
    case 'ChallengeChanged':
      return event.challenger === null ? null : 'duel';
    default:
      return null;
  }
}

/** The sounds an engine event makes. */
export function soundsFor(event: GameEvent, scene?: SoundScene): SoundName[] {
  const main = mainSound(event, scene);
  const names = main ? [main] : [];
  // A spear's impact is a soft thud in cloth: the blow behind it makes it a hit.
  let hitter: number | null = null;
  if (event.type === 'DamageDealt') hitter = event.source;
  else if (event.type === 'OmamoriBroken') hitter = scene?.wardedFrom(event.uid) ?? null;
  if (scene && hitter !== null && scene.hitStyle(hitter) === 'thrust')
    names.push('minionBlowImpact');
  if (event.type === 'DamageDealt' && event.amount > 0) {
    const by = scene?.bleeds(event.source);
    if (by === 'hero') names.push('heroBlood');
    else if (by) names.push(isHeavy(event) ? 'minionBloodHeavy' : 'minionBloodLight');
  }
  return names;
}

const BLOOD: ReadonlySet<SoundName> = new Set([
  'heroBlood',
  'minionBloodLight',
  'minionBloodHeavy',
]);

/** These hits strike first; their blood follows at once. */
const BLOOD_AFTER_IMPACT = 0.12;

/** How long after the hit a sound of `soundsFor` plays, in seconds. */
export function soundDelay(name: SoundName, event: GameEvent, scene: SoundScene): number {
  if (!BLOOD.has(name)) return 0;
  if (event.type !== 'DamageDealt') return 0;
  // A spear's short impact would drown in its own blood.
  if (scene.hitStyle(event.source) === 'thrust') return BLOOD_AFTER_IMPACT;
  if (!strikesHard(event.source, scene)) return 0;
  if (event.source === null || scene.flies(event.source)) return BLOOD_AFTER_IMPACT;
  // The katana's blood waits for the release; a killed minion bleeds when it comes apart.
  const splits = event.healthAfter <= 0 && !scene.isHero(event.target);
  return KATANA.hold + (splits ? KATANA_WHOLE + KATANA_KILL_BLOOD : KATANA_BLOOD);
}

/** The sound of an arrow or star that sets off; its hit sounds when it lands. */
export function launchSound(event: GameEvent, scene: SoundScene): SoundName | null {
  let source: number | null = null;
  if (event.type === 'DamageDealt') source = event.source;
  else if (event.type === 'OmamoriBroken') source = scene.wardedFrom(event.uid);
  if (source === null || !scene.flies(source)) return null;
  return scene.hitStyle(source) === 'thrown_star' ? 'ninjaStarLaunch' : 'archerArrowLaunch';
}

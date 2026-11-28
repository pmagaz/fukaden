import type { FxStyle, GameEvent, PlayerId } from '@card-game/engine';
import { gameData } from '../game-data.ts';
import { settingsStore } from '../settings/settings-store.ts';
import { RECIPES, type SoundName } from './synth.ts';

/** Never play the same sound more than once per this many seconds (area effects hit many targets). */
const MIN_GAP = 0.05;

/**
 * Plays synthesised sounds at the volume from settings. The audio context is created on the first
 * user gesture (browsers block audio before one); until then, and when sound is off, calls do
 * nothing.
 */
class SoundPlayer {
  #ctx: AudioContext | null = null;
  #master: GainNode | null = null;
  readonly #last = new Map<SoundName, number>();

  /** Call from a user gesture. Safe to call often. */
  unlock(): void {
    try {
      if (!this.#ctx) {
        const Ctor = window.AudioContext;
        if (!Ctor) return;
        this.#ctx = new Ctor();
        this.#master = this.#ctx.createGain();
        this.#master.connect(this.#ctx.destination);
      }
      if (this.#ctx.state === 'suspended') void this.#ctx.resume();
    } catch {
      this.#ctx = null;
    }
  }

  play(name: SoundName): void {
    const { sound, volume } = settingsStore.getState();
    const ctx = this.#ctx;
    if (!sound || volume <= 0 || !ctx || !this.#master || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - (this.#last.get(name) ?? -1) < MIN_GAP) return;
    this.#last.set(name, now);
    this.#master.gain.value = volume;
    try {
      RECIPES[name](ctx, this.#master, now + 0.005);
    } catch {
      // A failing sound must never break the game.
    }
  }
}

export const sounds = new SoundPlayer();

/** The sound of a hit matches the weapon that made it (13-classes.md §11.6). */
function hitSound(style: FxStyle): SoundName {
  if (style.startsWith('slash') || style === 'double_cut' || style === 'clash') return 'slash';
  if (style.startsWith('arrow')) return 'arrow';
  if (style === 'thrown_star') return 'star';
  return 'damage';
}

/** Which sound an engine event makes, from the local player's point of view. */
export function soundFor(
  event: GameEvent,
  me: PlayerId,
  hitStyle: (source: number | null) => FxStyle = () => 'blunt',
): SoundName | null {
  switch (event.type) {
    case 'CardDrawn':
    case 'CardGenerated':
      return 'draw';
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
      return 'spell';
    case 'HeroPowerUsed':
      return 'heroPower';
    case 'AttackDeclared':
      return 'attack';
    case 'DamageDealt':
      return hitSound(hitStyle(event.source));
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

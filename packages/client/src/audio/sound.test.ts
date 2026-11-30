import type { FxStyle, GameEvent } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { trackUrl } from './music.ts';
import { SAMPLES, sampleUrl } from './samples.ts';
import { launchSound, soundDelay, soundsFor, sounds, type SoundScene } from './sound.ts';
import { TRACKS } from './tracks.ts';

const soundFor = (event: GameEvent, scene?: SoundScene) => soundsFor(event, scene)[0] ?? null;
const ev = (body: Record<string, unknown>) => ({ seq: 1, ...body }) as GameEvent;

describe('sounds', () => {
  it('maps events to sounds', () => {
    expect(soundFor(ev({ type: 'MinionSummoned' }))).toBe('cardOnDeck');
    expect(soundFor(ev({ type: 'CardPlayed', player: 0, cardId: 'raider' }))).toBeNull();
    expect(soundFor(ev({ type: 'CardPlayed', player: 1, cardId: 'raider' }))).toBe('cardPlayed');
    expect(soundFor(ev({ type: 'CardPlayed', player: 0, cardId: 'bolt' }))).toBe('cardPlayed');
    expect(soundFor(ev({ type: 'CardDrawn', player: 0, cardId: 'raider' }))).toBe('cardPlayed');
    expect(soundFor(ev({ type: 'CardDrawn', player: 1, cardId: null }))).toBe('cardPlayed');
    expect(soundFor(ev({ type: 'CardGenerated', player: 0, cardId: 'the_coin' }))).toBeNull();
    expect(soundFor(ev({ type: 'TurnStarted', player: 0 }))).toBe('endTurn');
    expect(soundFor(ev({ type: 'TurnStarted', player: 1 }))).toBeNull();
    expect(soundFor(ev({ type: 'GameOver', result: 'win', winner: 0 }))).toBeNull();
  });

  it('matches the hit sound to the weapon', () => {
    const hit = (style: FxStyle, amount = 1, healthAfter = 5) =>
      soundFor(ev({ type: 'DamageDealt', source: 5, amount, healthAfter }), {
        me: 0,
        hitStyle: () => style,
        isHero: () => false,
        flies: () => false,
        bleeds: () => null,
        wardedFrom: () => null,
      });
    expect(hit('slash_vertical', 3)).toBe('bladeHitHeavy');
    expect(hit('slash_vertical', 1, 0)).toBe('bladeHitHeavy');
    expect(hit('poison')).toBe('poisonHit');
    expect(hit('clash')).toBe('bladeHit');
    expect(hit('thrust')).toBe('impact');
    expect(hit('thrust', 5, 0)).toBe('impact');
    expect(hit('blunt', 4)).toBe('blowHit');
    expect(hit('slash_vertical')).toBe('bladeHit');
    expect(hit('double_cut')).toBe('bladeHit');
    expect(hit('thrown_star')).toBe('bladeHit');
    expect(hit('blunt')).toBe('blowHit');
    expect(soundFor(ev({ type: 'TrapTriggered' }))).toBe('trapTriggered');
    expect(soundFor(ev({ type: 'FightStarted' }))).toBe('duel');
  });

  it('sounds an arrow or star twice: when it sets off and when it lands', () => {
    const scene = (style: FxStyle, flies: boolean): SoundScene => ({
      me: 0,
      hitStyle: () => style,
      isHero: () => false,
      flies: () => flies,
      bleeds: () => null,
      wardedFrom: () => null,
    });
    const hit = ev({ type: 'DamageDealt', source: 5, amount: 1, healthAfter: 5 });
    expect(launchSound(hit, scene('arrow_rain', true))).toBe('arrowLaunched');
    expect(launchSound(hit, scene('thrown_star', true))).toBe('starLaunched');
    expect(soundsFor(hit, scene('arrow', true))).toEqual(['impact']);
    expect(soundsFor(hit, scene('thrown_star', true))).toEqual(['impact']);
    expect(launchSound(hit, scene('blunt', false))).toBeNull();
    // Blood comes after the impact.
    const arrow: SoundScene = { ...scene('arrow', true), bleeds: () => 'minion' };
    expect(soundsFor(hit, arrow)).toEqual(['impact', 'bloodMinion']);
    expect(soundDelay('impact', hit, arrow)).toBe(0);
    expect(soundDelay('bloodMinion', hit, arrow)).toBeGreaterThan(0);
    expect(SAMPLES.impact.file).toBe('impact.mp3');
  });

  it('adds blood to hits that draw it, and a blade to a swing', () => {
    const scene = (by: 'hero' | 'minion' | null): SoundScene => ({
      me: 0,
      hitStyle: () => 'slash_diagonal',
      isHero: () => by === 'hero',
      flies: () => false,
      bleeds: () => by,
      wardedFrom: () => null,
    });
    const hit = ev({ type: 'DamageDealt', source: 5, amount: 1, healthAfter: 5 });
    expect(soundsFor(hit, scene('hero'))).toEqual(['katanaImpact', 'bloodHero']);
    expect(soundDelay('bloodHero', hit, scene('hero'))).toBeGreaterThan(0);
    // A killed minion bleeds later, when it comes apart; a hero does not.
    const strike = { ...scene('hero'), isHero: (uid: number) => uid === 5 };
    const kill = ev({ type: 'DamageDealt', source: 5, target: 6, amount: 1, healthAfter: 0 });
    expect(soundDelay('bloodHero', kill, strike)).toBeGreaterThan(
      soundDelay('bloodHero', hit, strike),
    );
    // The katana's own impact is for kills and for heroes; a minion that survives is only cut.
    expect(soundsFor(kill, strike)).toEqual(['katanaImpact', 'bloodHero']);
    const cut = ev({ type: 'DamageDealt', source: 5, target: 6, amount: 4, healthAfter: 1 });
    expect(soundsFor(cut, strike)).toEqual(['bladeHit', 'bloodHero']);
    expect(soundsFor(hit, scene('minion'))).toEqual(['bladeHit', 'bloodMinion']);
    expect(soundsFor(hit, scene(null))).toEqual(['bladeHit']);
    const swing = ev({ type: 'AttackDeclared', attacker: 5, defender: 6 });
    expect(soundsFor(swing, scene('hero'))).toEqual(['heroKatana']);
    expect(soundsFor(swing, scene('minion'))).toEqual([]);
    expect(soundFor(ev({ type: 'HeroPowerUsed', powerId: 'katana_strike' }))).toBeNull();
    expect(soundFor(ev({ type: 'CardPlayed', player: 0, cardId: 'the_coin' }))).toBe('cardPlayed');
  });

  it('sounds an attack that an Omamori absorbs as a light hit, and no other broken Omamori', () => {
    const scene = (style: FxStyle, flies = false, attacker: number | null = 5): SoundScene => ({
      me: 0,
      hitStyle: () => style,
      isHero: () => false,
      flies: () => flies,
      bleeds: () => 'minion',
      wardedFrom: () => attacker,
    });
    const broken = ev({ type: 'OmamoriBroken', uid: 6 });
    expect(soundsFor(broken, scene('slash_vertical'))).toEqual(['bladeHit']);
    expect(soundsFor(broken, scene('thrust'))).toEqual(['impact', 'blowHit']);
    expect(soundsFor(broken, scene('blunt'))).toEqual(['blowHit']);
    expect(launchSound(broken, scene('blunt'))).toBeNull();
    expect(soundsFor(broken, scene('arrow', true))).toEqual(['impact']);
    expect(launchSound(broken, scene('arrow', true))).toBe('arrowLaunched');
    expect(soundsFor(broken, scene('magic', false, null))).toEqual([]);
    expect(launchSound(broken, scene('arrow', true, null))).toBeNull();
  });

  it('lets the impact of a spear be heard before its blood', () => {
    const scene: SoundScene = {
      me: 0,
      hitStyle: () => 'thrust',
      isHero: () => false,
      flies: () => false,
      bleeds: () => 'minion',
      wardedFrom: () => null,
    };
    const hit = ev({ type: 'DamageDealt', source: 5, amount: 2, healthAfter: 1 });
    expect(soundsFor(hit, scene)).toEqual(['impact', 'blowHit', 'bloodMinion']);
    expect(soundDelay('blowHit', hit, scene)).toBe(0);
    expect(soundDelay('impact', hit, scene)).toBe(0);
    expect(soundDelay('bloodMinion', hit, scene)).toBeGreaterThan(0);
  });

  it('finds every recording and uses none twice, not even as a copy under another name', () => {
    const files = Object.values(SAMPLES).map((sample) => sample.file);
    for (const sample of Object.values(SAMPLES)) expect(sampleUrl(sample)).toBeTruthy();
    for (const [name, sample] of Object.entries(SAMPLES)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(sample.file.replace(/\.\w+$/, '')).toBe(kebab);
    }
    expect(new Set(files).size).toBe(files.length);
    expect(files).not.toContain('sword-attack.mp3');
    expect(files).not.toContain('punch02.mp3');
    expect(SAMPLES.cardOnDeck.file).toBe('card-on-deck.mp3');
  });

  it('opens every match with music02.mp3 and finds all tracks', () => {
    expect(TRACKS.map((t) => t.file)).toEqual(['music02.mp3', 'music.mp3', 'music03.mp3']);
    for (const t of TRACKS) expect(trackUrl(t.file)).toBeTruthy();
  });

  it('does nothing without an audio context (jsdom) instead of throwing', () => {
    sounds.unlock();
    expect(() => sounds.play('blowHit')).not.toThrow();
  });
});

import type { FxStyle, GameEvent } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { SAMPLES, sampleUrl, type Sample } from './samples.ts';
import { soundsFor, sounds, type SoundScene } from './sound.ts';

const soundFor = (event: GameEvent, me: 0 | 1, scene?: SoundScene) =>
  soundsFor(event, me, scene)[0] ?? null;
const ev = (body: Record<string, unknown>) => ({ seq: 1, ...body }) as GameEvent;

describe('sounds', () => {
  it('maps events to sounds from the local player point of view', () => {
    expect(soundFor(ev({ type: 'MinionSummoned' }), 0)).toBe('summon');
    expect(soundFor(ev({ type: 'CardPlayed', player: 0, cardId: 'raider' }), 0)).toBeNull();
    expect(soundFor(ev({ type: 'CardPlayed', player: 1, cardId: 'raider' }), 0)).toBe('play');
    expect(soundFor(ev({ type: 'CardPlayed', player: 0, cardId: 'bolt' }), 0)).toBe('play');
    expect(soundFor(ev({ type: 'TurnStarted', player: 0 }), 0)).toBe('turnStart');
    expect(soundFor(ev({ type: 'TurnStarted', player: 1 }), 0)).toBeNull();
    expect(soundFor(ev({ type: 'GameOver', result: 'win', winner: 0 }), 0)).toBe('win');
    expect(soundFor(ev({ type: 'GameOver', result: 'win', winner: 1 }), 0)).toBe('lose');
    expect(soundFor(ev({ type: 'GameOver', result: 'draw', winner: null }), 0)).toBeNull();
  });

  it('matches the hit sound to the weapon', () => {
    const hit = (style: FxStyle, amount = 1, healthAfter = 5) =>
      soundFor(ev({ type: 'DamageDealt', source: 5, amount, healthAfter }), 0, {
        hitStyle: () => style,
        bleeds: () => null,
      });
    expect(hit('slash_vertical', 3)).toBe('slashHeavy');
    expect(hit('slash_vertical', 1, 0)).toBe('slashHeavy');
    expect(hit('poison')).toBe('stab');
    expect(hit('clash')).toBe('clash');
    expect(hit('blunt', 4)).toBe('damageHeavy');
    expect(hit('slash_vertical')).toBe('slash');
    expect(hit('double_cut')).toBe('slash');
    expect(hit('arrow_rain')).toBe('arrow');
    expect(hit('thrown_star')).toBe('star');
    expect(hit('blunt')).toBe('damage');
    expect(soundFor(ev({ type: 'TrapTriggered' }), 0)).toBe('trap');
    expect(soundFor(ev({ type: 'FightStarted' }), 0)).toBe('clash');
  });

  it('adds blood to hits that draw it, and a blade to a swing', () => {
    const scene = (by: 'hero' | 'minion' | null): SoundScene => ({
      hitStyle: () => 'slash_diagonal',
      bleeds: () => by,
    });
    const hit = ev({ type: 'DamageDealt', source: 5, amount: 1, healthAfter: 5 });
    expect(soundsFor(hit, 0, scene('hero'))).toEqual(['slash', 'bloodHero']);
    expect(soundsFor(hit, 0, scene('minion'))).toEqual(['slash', 'bloodMinion']);
    expect(soundsFor(hit, 0, scene(null))).toEqual(['slash']);
    const swing = ev({ type: 'AttackDeclared', attacker: 5, defender: 6 });
    expect(soundsFor(swing, 0, scene('hero'))).toEqual(['heroKatana']);
    expect(soundsFor(swing, 0, scene('minion'))).toEqual([]);
    expect(soundFor(ev({ type: 'HeroPowerUsed', powerId: 'katana_strike' }), 0)).toBeNull();
    expect(soundFor(ev({ type: 'SpellCast', cardId: 'the_coin' }), 0)).toBe('coin');
  });

  it('keeps the katana recording for the Ronin hero', () => {
    const users = Object.entries<readonly Sample[]>(SAMPLES)
      .filter(([, list]) => list.some((x) => /hero-katana|sword-attack/.test(x.file)))
      .map(([name]) => name);
    expect(users).toEqual(['heroKatana']);
  });

  it('finds every recording', () => {
    for (const list of Object.values<readonly Sample[]>(SAMPLES))
      for (const sample of list) expect(sampleUrl(sample), sample.file).toBeTruthy();
  });

  it('does nothing without an audio context (jsdom) instead of throwing', () => {
    sounds.unlock();
    expect(() => sounds.play('damage')).not.toThrow();
  });
});

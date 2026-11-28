import { EVENT_TYPES, type FxStyle, type GameEvent } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { soundFor, sounds } from './sound.ts';
import { RECIPES } from './synth.ts';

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
    const hit = (style: FxStyle) =>
      soundFor(ev({ type: 'DamageDealt', source: 5 }), 0, () => style);
    expect(hit('slash_vertical')).toBe('slash');
    expect(hit('double_cut')).toBe('slash');
    expect(hit('arrow_rain')).toBe('arrow');
    expect(hit('thrown_star')).toBe('star');
    expect(hit('blunt')).toBe('damage');
    expect(soundFor(ev({ type: 'TrapTriggered' }), 0)).toBe('trap');
    expect(soundFor(ev({ type: 'FightStarted' }), 0)).toBe('clash');
  });

  it('only names sounds that have a recipe', () => {
    for (const type of EVENT_TYPES) {
      const name = soundFor(ev({ type, player: 0, result: 'win', winner: 0 }), 0);
      if (name) expect(RECIPES[name]).toBeTypeOf('function');
    }
  });

  it('does nothing without an audio context (jsdom) instead of throwing', () => {
    sounds.unlock();
    expect(() => sounds.play('damage')).not.toThrow();
  });
});

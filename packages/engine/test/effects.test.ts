import { describe, expect, it } from 'vitest';
import type { CardDefinition, Effect, GameState } from '../src/types.ts';
import { act, blank, get, hero, put, types } from './helpers.ts';

/** Registers a one-off spell in the game's card table and puts it in player 0's hand. */
function spell(s: GameState, effects: Effect[], extra: Partial<CardDefinition> = {}) {
  const id = `fx_${Object.keys(s.cards).length}`;
  s.cards = {
    ...s.cards,
    [id]: {
      id,
      name: id,
      type: 'spell',
      cost: 0,
      keywords: [],
      text: '',
      effects,
      collectible: false,
      targeting: 'none',
      ...extra,
    },
  };
  return put(s, 0, id);
}

const cast = (s: GameState, uid: number, target?: number) =>
  act(
    s,
    target === undefined
      ? { type: 'PlayCard', player: 0, uid }
      : { type: 'PlayCard', player: 0, uid, target },
  );

const dmg = (target: NonNullable<Effect['target']>, amount = 1): Effect => ({
  trigger: 'on_cast',
  action: { type: 'damage', amount },
  target,
});

describe('effect interpreter: target selectors (04-cards.md §3)', () => {
  it('friendly_hero and enemy_hero', () => {
    const s = blank();
    const c = spell(s, [dmg('friendly_hero', 2), dmg('enemy_hero', 3)]);
    const r = cast(s, c.uid);
    expect([hero(r.state, 0).health, hero(r.state, 1).health]).toEqual([28, 27]);
  });

  it('all_friendly_minions, all_minions and all_enemies', () => {
    const s = blank();
    const mine = put(s, 0, 'bulwark', 'board');
    const theirs = put(s, 1, 'bulwark', 'board');
    const r = cast(
      s,
      spell(s, [dmg('all_friendly_minions'), dmg('all_minions'), dmg('all_enemies')]).uid,
    );
    expect(get(r.state, mine.uid).health).toBe(3);
    expect(get(r.state, theirs.uid).health).toBe(3);
    expect(hero(r.state, 1).health).toBe(29);
    expect(hero(r.state, 0).health).toBe(30);
  });

  it('random_enemy_minion and random_enemy_character are seeded and skip nothing alive', () => {
    const s = blank();
    put(s, 1, 'bulwark', 'board');
    put(s, 1, 'bulwark', 'board');
    const c = spell(s, [dmg('random_enemy_minion', 2), dmg('random_enemy_character', 1)]);
    const a = cast(s, c.uid);
    const b = cast(s, c.uid);
    expect(a.events).toEqual(b.events);
    const hits = a.events.filter((e) => e.type === 'DamageDealt');
    expect(hits).toHaveLength(2);
  });

  it('random selectors do nothing when there is nothing to hit', () => {
    const s = blank();
    const r = cast(s, spell(s, [dmg('random_enemy_minion', 2)]).uid);
    expect(types(r.events)).not.toContain('DamageDealt');
  });

  it('chosen fizzles if the target already left play', () => {
    const s = blank();
    const m = put(s, 1, 'recruit', 'board');
    const c = spell(
      s,
      [
        { trigger: 'on_cast', action: { type: 'destroy' }, target: 'chosen' },
        { trigger: 'on_cast', action: { type: 'damage', amount: 1 }, target: 'chosen' },
      ],
      { targeting: 'required', validTargets: 'any_minion' },
    );
    const r = cast(s, c.uid, m.uid);
    // Destroy only marks the minion; it is still in play, so the second effect still hits.
    expect(types(r.events)).toContain('DamageDealt');
    expect(get(r.state, m.uid).zone).toBe('graveyard');
  });

  it('self and adjacent_minions from a minion trigger', () => {
    const s = blank();
    s.cards = {
      ...s.cards,
      fx_flank: {
        id: 'fx_flank',
        name: 'Flank',
        type: 'minion',
        cost: 0,
        attack: 1,
        health: 5,
        keywords: [],
        text: '',
        effects: [
          {
            trigger: 'battlecry',
            action: { type: 'buff', attack: 1, health: 1 },
            target: 'adjacent_minions',
          },
          { trigger: 'battlecry', action: { type: 'damage', amount: 1 }, target: 'self' },
          { trigger: 'battlecry', action: { type: 'summon', cardId: 'recruit' } },
        ],
        collectible: false,
        targeting: 'none',
      },
    };
    const left = put(s, 0, 'recruit', 'board');
    const right = put(s, 0, 'recruit', 'board');
    const far = put(s, 0, 'recruit', 'board');
    const flank = put(s, 0, 'fx_flank');
    const r = act(s, { type: 'PlayCard', player: 0, uid: flank.uid, position: 1 });
    expect(get(r.state, left.uid).attack).toBe(2);
    expect(get(r.state, right.uid).attack).toBe(2);
    expect(get(r.state, far.uid).attack).toBe(1);
    expect(get(r.state, flank.uid).health).toBe(4);
    // A summon from a Battlecry lands to the right of the minion.
    const board = r.state.players[0].board;
    expect(board.indexOf(flank.uid) + 1).toBe(
      board.findIndex((u) => get(r.state, u).cardId === 'recruit' && u > far.uid),
    );
  });
});

describe('effect interpreter: actions', () => {
  it('give_keyword, freeze and silence', () => {
    const s = blank();
    const m = put(s, 1, 'champion', 'board');
    const c = spell(
      s,
      [
        { trigger: 'on_cast', action: { type: 'buff', attack: 1, health: 1 }, target: 'chosen' },
        {
          trigger: 'on_cast',
          action: { type: 'give_keyword', keyword: 'charge' },
          target: 'chosen',
        },
        { trigger: 'on_cast', action: { type: 'freeze' }, target: 'chosen' },
        { trigger: 'on_cast', action: { type: 'silence' }, target: 'chosen' },
      ],
      { targeting: 'required', validTargets: 'any_minion' },
    );
    const r = cast(s, c.uid, m.uid);
    const after = get(r.state, m.uid);
    expect(types(r.events)).toEqual([
      'ManaChanged',
      'CardPlayed',
      'SpellCast',
      'StatsChanged',
      'KeywordChanged',
      'Frozen',
      'Silenced',
      'StatsChanged',
    ]);
    expect(after.keywords).toEqual([]);
    expect([after.attack, after.health, after.maxHealth]).toEqual([4, 4, 4]);
    expect(after.silenced).toBe(true);
    expect(after.frozen).toBe(true);
  });

  it('destroy does nothing to heroes', () => {
    const s = blank();
    const c = spell(s, [{ trigger: 'on_cast', action: { type: 'destroy' }, target: 'enemy_hero' }]);
    const r = cast(s, c.uid);
    expect(r.state.phase).toBe('playing');
  });

  it('spell damage adds to every spell damage instance', () => {
    const s = blank();
    const a = put(s, 0, 'recruit', 'board');
    a.keywords.push('spell_damage');
    a.spellDamage = 1;
    const b = put(s, 0, 'recruit', 'board');
    b.keywords.push('spell_damage');
    b.spellDamage = 1;
    const enemy = put(s, 1, 'colossus', 'board');
    const r = cast(s, spell(s, [dmg('all_enemy_minions', 2)]).uid);
    expect(get(r.state, enemy.uid).health).toBe(4);
  });
});

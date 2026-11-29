import { describe, expect, it } from 'vitest';
import { summonByEffect } from '../src/mechanics.ts';
import { act, blank, expectError, get, hero, put, types } from './helpers.ts';

describe('attacking (rules §6)', () => {
  it('deals damage both ways at the same time', () => {
    const s = blank();
    const a = put(s, 0, 'raider', 'board');
    const d = put(s, 1, 'sentry', 'board');
    const r = act(s, { type: 'Attack', player: 0, attacker: a.uid, defender: d.uid });
    expect(types(r.events)).toEqual([
      'AttackDeclared',
      'DamageDealt',
      'DamageDealt',
      'MinionDied',
      'MinionDied',
    ]);
    expect(get(r.state, a.uid).zone).toBe('graveyard');
    expect(get(r.state, d.uid).zone).toBe('graveyard');
  });

  it('can attack the enemy hero, which deals no damage back', () => {
    const s = blank();
    const a = put(s, 0, 'raider', 'board');
    const r = act(s, { type: 'Attack', player: 0, attacker: a.uid, defender: 1 });
    expect(hero(r.state, 1).health).toBe(27);
    expect(get(r.state, a.uid).health).toBe(2);
    expect(types(r.events)).toEqual(['AttackDeclared', 'DamageDealt']);
  });

  it('allows one attack per turn', () => {
    const s = blank();
    const a = put(s, 0, 'raider', 'board');
    const r = act(s, { type: 'Attack', player: 0, attacker: a.uid, defender: 1 });
    expectError(
      r.state,
      { type: 'Attack', player: 0, attacker: a.uid, defender: 1 },
      'CANNOT_ATTACK',
    );
  });

  it('summoning sick minions cannot attack', () => {
    const s = blank();
    const a = put(s, 0, 'raider', 'board', { ready: false });
    expectError(s, { type: 'Attack', player: 0, attacker: a.uid, defender: 1 }, 'CANNOT_ATTACK');
  });

  it('0-attack minions, heroes and frozen minions cannot attack', () => {
    const s = blank();
    const wall = put(s, 0, 'wall_guard', 'board');
    const frozen = put(s, 0, 'raider', 'board');
    frozen.frozen = true;
    expectError(s, { type: 'Attack', player: 0, attacker: wall.uid, defender: 1 }, 'CANNOT_ATTACK');
    expectError(s, { type: 'Attack', player: 0, attacker: 0, defender: 1 }, 'CANNOT_ATTACK');
    expectError(
      s,
      { type: 'Attack', player: 0, attacker: frozen.uid, defender: 1 },
      'CANNOT_ATTACK',
    );
  });

  it('cannot attack with enemy minions or attack friendly characters', () => {
    const s = blank();
    const a = put(s, 0, 'raider', 'board');
    const e = put(s, 1, 'raider', 'board');
    expectError(s, { type: 'Attack', player: 0, attacker: e.uid, defender: 1 }, 'CANNOT_ATTACK');
    expectError(s, { type: 'Attack', player: 0, attacker: a.uid, defender: 0 }, 'INVALID_TARGET');
    expectError(s, { type: 'Attack', player: 0, attacker: a.uid, defender: 999 }, 'UNKNOWN_ENTITY');
  });

  it('must attack a Guard minion first', () => {
    const s = blank();
    const a = put(s, 0, 'raider', 'board');
    const plain = put(s, 1, 'recruit', 'board');
    const guard = put(s, 1, 'sentry', 'board');
    expectError(
      s,
      { type: 'Attack', player: 0, attacker: a.uid, defender: 1 },
      'MUST_ATTACK_GUARD',
    );
    expectError(
      s,
      { type: 'Attack', player: 0, attacker: a.uid, defender: plain.uid },
      'MUST_ATTACK_GUARD',
    );
    act(s, { type: 'Attack', player: 0, attacker: a.uid, defender: guard.uid });
  });

  it('Charge attacks anything the turn it is played', () => {
    const s = blank();
    const c = put(s, 0, 'charger');
    const r = act(s, { type: 'PlayCard', player: 0, uid: c.uid, position: 0 });
    const r2 = act(r.state, { type: 'Attack', player: 0, attacker: c.uid, defender: 1 });
    expect(hero(r2.state, 1).health).toBe(27);
  });

  it('Rush attacks minions but not heroes the turn it is played, then attacks normally', () => {
    const s = blank();
    const q = put(s, 0, 'quickblade');
    const enemy = put(s, 1, 'wall_guard', 'board');
    enemy.keywords = [];
    let r = act(s, { type: 'PlayCard', player: 0, uid: q.uid, position: 0 });
    expectError(
      r.state,
      { type: 'Attack', player: 0, attacker: q.uid, defender: 1 },
      'INVALID_TARGET',
    );
    act(r.state, { type: 'Attack', player: 0, attacker: q.uid, defender: enemy.uid });
    r = act(r.state, { type: 'EndTurn', player: 0 });
    r = act(r.state, { type: 'EndTurn', player: 1 });
    act(r.state, { type: 'Attack', player: 0, attacker: q.uid, defender: 1 });
  });
});

describe('damage and healing (rules §8)', () => {
  it('Omamori absorbs one damage instance completely', () => {
    const s = blank();
    const a = put(s, 0, 'brute', 'board');
    const d = put(s, 1, 'shieldling', 'board');
    let r = act(s, { type: 'Attack', player: 0, attacker: a.uid, defender: d.uid });
    expect(get(r.state, d.uid).health).toBe(1);
    expect(get(r.state, d.uid).keywords).not.toContain('omamori');
    expect(types(r.events)).toContain('OmamoriBroken');
    const bolt = put(r.state, 0, 'bolt');
    r = act(r.state, { type: 'PlayCard', player: 0, uid: bolt.uid, target: d.uid });
    expect(get(r.state, d.uid).zone).toBe('graveyard');
  });

  it('healing never goes above max health and does nothing at full health', () => {
    const s = blank();
    hero(s, 0).health = 29;
    const medic = put(s, 0, 'field_medic');
    const r = act(s, { type: 'PlayCard', player: 0, uid: medic.uid, position: 0, target: 0 });
    expect(hero(r.state, 0).health).toBe(30);
    expect(r.events.find((e) => e.type === 'Healed')).toMatchObject({ amount: 1, healthAfter: 30 });
    const medic2 = put(r.state, 0, 'field_medic');
    const r2 = act(r.state, {
      type: 'PlayCard',
      player: 0,
      uid: medic2.uid,
      position: 0,
      target: 0,
    });
    expect(types(r2.events)).not.toContain('Healed');
  });

  it('destroy ignores Omamori', () => {
    const s = blank();
    const champ = put(s, 1, 'champion', 'board');
    const purge = put(s, 0, 'purge');
    const r = act(s, { type: 'PlayCard', player: 0, uid: purge.uid, target: champ.uid });
    expect(get(r.state, champ.uid).zone).toBe('graveyard');
  });

  it('area damage hits every target before one death check', () => {
    const s = blank();
    const minions = [
      put(s, 1, 'scout', 'board'),
      put(s, 1, 'raider', 'board'),
      put(s, 1, 'sentry', 'board'),
    ];
    const barrage = put(s, 0, 'barrage');
    const r = act(s, { type: 'PlayCard', player: 0, uid: barrage.uid });
    expect(types(r.events)).toEqual([
      'SpiritChanged',
      'CardPlayed',
      'SpellCast',
      'DamageDealt',
      'DamageDealt',
      'DamageDealt',
      'MinionDied',
      'MinionDied',
    ]);
    expect(r.state.players[1].board).toEqual([minions[2]?.uid]);
  });
});

describe('death check (rules §9)', () => {
  it('removes simultaneous deaths in play order and resolves Last Breaths in that order', () => {
    const s = blank();
    const m1 = put(s, 1, 'martyr', 'board');
    const filler = put(s, 1, 'colossus', 'board');
    const m2 = put(s, 1, 'martyr', 'board');
    const barrage = put(s, 0, 'barrage');
    const r = act(s, { type: 'PlayCard', player: 0, uid: barrage.uid });
    const deaths = r.events
      .filter((e) => e.type === 'MinionDied')
      .map((e) => (e.type === 'MinionDied' ? e.uid : 0));
    expect(deaths).toEqual([m1.uid, m2.uid]);
    const board = r.state.players[1].board.map((uid) => get(r.state, uid).cardId);
    // Each Recruit appears where its Martyr stood.
    expect(board).toEqual(['recruit', 'colossus', 'recruit']);
    expect(r.state.players[1].board[1]).toBe(filler.uid);
  });

  it('repeats until nothing new dies (Bomber chain)', () => {
    const s = blank();
    const bomberA = put(s, 0, 'bomber', 'board');
    const bomberB = put(s, 1, 'bomber', 'board');
    bomberB.health = 2;
    const scoutA = put(s, 0, 'scout', 'board');
    bomberA.health = 2;
    const spark = put(s, 0, 'spark');
    // Kill bomber B → its Last Breath deals 2 to all of A's minions → bomber A and scout die
    // → bomber A's Last Breath hits B's side (now empty).
    const r = act(s, { type: 'PlayCard', player: 0, uid: spark.uid, target: bomberB.uid });
    expect(get(r.state, bomberA.uid).zone).toBe('graveyard');
    expect(get(r.state, scoutA.uid).zone).toBe('graveyard');
    expect(types(r.events).filter((t) => t === 'LastBreathTriggered')).toHaveLength(2);
  });

  it('a summon fails silently on a full board', () => {
    const s = blank();
    for (let i = 0; i < 7; i++) put(s, 1, 'colossus', 'board');
    const ctx = { state: s, events: [] };
    expect(summonByEffect(ctx, 1, 'recruit', 0)).toBeNull();
    expect(ctx.events).toEqual([]);
    expect(s.players[1].board).toHaveLength(7);
  });

  it('a Last Breath summon lands where the minion stood', () => {
    const s = blank();
    put(s, 1, 'colossus', 'board');
    const martyr = put(s, 1, 'martyr', 'board');
    put(s, 1, 'colossus', 'board');
    const bolt = put(s, 0, 'bolt');
    const r = act(s, { type: 'PlayCard', player: 0, uid: bolt.uid, target: martyr.uid });
    const board = r.state.players[1].board.map((uid) => get(r.state, uid).cardId);
    expect(board).toEqual(['colossus', 'recruit', 'colossus']);
    expect(r.events.find((e) => e.type === 'MinionSummoned')).toMatchObject({ position: 1 });
  });

  it('both heroes dead is a draw', () => {
    const s = blank();
    hero(s, 0).health = 5;
    hero(s, 1).health = 5;
    const doom = put(s, 0, 'test_cataclysm');
    const r = act(s, { type: 'PlayCard', player: 0, uid: doom.uid });
    expect(r.state.result).toEqual({ status: 'draw' });
    expect(r.events.at(-1)).toMatchObject({ type: 'GameOver', result: 'draw', winner: null });
  });

  it('a dead hero ends the game and no more actions are accepted', () => {
    const s = blank();
    hero(s, 1).health = 3;
    const bolt = put(s, 0, 'bolt');
    const r = act(s, { type: 'PlayCard', player: 0, uid: bolt.uid, target: 1 });
    expect(r.state.result).toEqual({ status: 'win', winner: 0 });
    expect(types(r.events).at(-1)).toBe('GameOver');
    expectError(r.state, { type: 'EndTurn', player: 0 }, 'GAME_OVER');
    expectError(r.state, { type: 'Concede', player: 1 }, 'GAME_OVER');
  });
});

describe('hero power (rules §7) and concede', () => {
  it('Jab deals 1 damage for 2 spirit, once per turn', () => {
    const s = blank({ spirit: 4 });
    const r = act(s, { type: 'HeroPower', player: 0, target: 1 });
    expect(hero(r.state, 1).health).toBe(29);
    expect(r.state.players[0].spirit).toBe(2);
    expect(types(r.events)).toEqual(['SpiritChanged', 'HeroPowerUsed', 'DamageDealt']);
    expectError(r.state, { type: 'HeroPower', player: 0, target: 1 }, 'HERO_POWER_USED');
  });

  it('needs spirit and a valid target', () => {
    expectError(
      blank({ spirit: 1 }),
      { type: 'HeroPower', player: 0, target: 1 },
      'NOT_ENOUGH_SPIRIT',
    );
    expectError(blank(), { type: 'HeroPower', player: 0 }, 'TARGET_REQUIRED');
    expectError(blank(), { type: 'HeroPower', player: 0, target: 9999 }, 'UNKNOWN_ENTITY');
  });

  it('is not a spell: Spell Damage does not apply', () => {
    const s = blank();
    const m = put(s, 0, 'recruit', 'board');
    m.keywords.push('spell_damage');
    m.spellDamage = 2;
    const r = act(s, { type: 'HeroPower', player: 0, target: 1 });
    expect(hero(r.state, 1).health).toBe(29);
  });

  it('concede makes the opponent win, from either player at any time', () => {
    const s = blank();
    const r = act(s, { type: 'Concede', player: 1 });
    expect(r.state.result).toEqual({ status: 'win', winner: 0 });
  });
});

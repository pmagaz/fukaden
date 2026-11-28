import { describe, expect, it } from 'vitest';
import { act, blank, expectError, get, hero, put, types } from './helpers.ts';

describe('playing minions (rules §5.1, §5.2)', () => {
  it('pays energy, places the minion at the chosen position and shifts the others', () => {
    const s = blank({ energy: 5 });
    const a = put(s, 0, 'recruit', 'board');
    const b = put(s, 0, 'scout', 'board');
    const c = put(s, 0, 'raider');
    const r = act(s, { type: 'PlayCard', player: 0, uid: c.uid, position: 1 });
    expect(r.state.players[0].board).toEqual([a.uid, c.uid, b.uid]);
    expect(r.state.players[0].energy).toBe(3);
    expect(get(r.state, c.uid).summoningSick).toBe(true);
    expect(types(r.events)).toEqual(['EnergyChanged', 'CardPlayed', 'MinionSummoned']);
  });

  it('Charge and Rush minions are not summoning sick', () => {
    const s = blank();
    const charger = put(s, 0, 'charger');
    const rush = put(s, 0, 'quickblade');
    let r = act(s, { type: 'PlayCard', player: 0, uid: charger.uid, position: 0 });
    r = act(r.state, { type: 'PlayCard', player: 0, uid: rush.uid, position: 0 });
    expect(get(r.state, charger.uid).summoningSick).toBe(false);
    expect(get(r.state, rush.uid).summoningSick).toBe(false);
  });

  it('assigns increasing play order', () => {
    const s = blank();
    const a = put(s, 0, 'recruit');
    const b = put(s, 0, 'recruit');
    let r = act(s, { type: 'PlayCard', player: 0, uid: a.uid, position: 0 });
    r = act(r.state, { type: 'PlayCard', player: 0, uid: b.uid, position: 0 });
    expect(get(r.state, b.uid).playOrder).toBeGreaterThan(get(r.state, a.uid).playOrder ?? 0);
  });

  it('rejects a minion when the board is full', () => {
    const s = blank();
    for (let i = 0; i < 7; i++) put(s, 0, 'recruit', 'board');
    const c = put(s, 0, 'recruit');
    expectError(s, { type: 'PlayCard', player: 0, uid: c.uid, position: 0 }, 'BOARD_FULL');
  });

  it('rejects bad positions', () => {
    const s = blank();
    const c = put(s, 0, 'recruit');
    expectError(s, { type: 'PlayCard', player: 0, uid: c.uid }, 'INVALID_POSITION');
    expectError(s, { type: 'PlayCard', player: 0, uid: c.uid, position: 1 }, 'INVALID_POSITION');
    expectError(s, { type: 'PlayCard', player: 0, uid: c.uid, position: -1 }, 'INVALID_POSITION');
  });

  it('rejects cards that cost too much', () => {
    const s = blank({ energy: 1 });
    const c = put(s, 0, 'raider');
    expectError(s, { type: 'PlayCard', player: 0, uid: c.uid, position: 0 }, 'NOT_ENOUGH_ENERGY');
  });

  it('rejects cards not in hand', () => {
    const s = blank();
    const enemy = put(s, 1, 'recruit');
    const onBoard = put(s, 0, 'recruit', 'board');
    expectError(
      s,
      { type: 'PlayCard', player: 0, uid: enemy.uid, position: 0 },
      'CARD_NOT_IN_HAND',
    );
    expectError(
      s,
      { type: 'PlayCard', player: 0, uid: onBoard.uid, position: 0 },
      'CARD_NOT_IN_HAND',
    );
    expectError(s, { type: 'PlayCard', player: 0, uid: 9999, position: 0 }, 'UNKNOWN_ENTITY');
  });
});

describe('targeted Kiai (optional_if_any)', () => {
  it('needs a target when one exists and applies it', () => {
    const s = blank();
    const caller = put(s, 0, 'spark_caller');
    const enemy = put(s, 1, 'scout', 'board');
    expectError(
      s,
      { type: 'PlayCard', player: 0, uid: caller.uid, position: 0 },
      'TARGET_REQUIRED',
    );
    const r = act(s, {
      type: 'PlayCard',
      player: 0,
      uid: caller.uid,
      position: 0,
      target: enemy.uid,
    });
    expect(get(r.state, enemy.uid).zone).toBe('graveyard');
    expect(types(r.events)).toEqual([
      'EnergyChanged',
      'CardPlayed',
      'MinionSummoned',
      'KiaiTriggered',
      'DamageDealt',
      'MinionDied',
    ]);
  });

  it('cannot target itself', () => {
    const s = blank();
    const caller = put(s, 0, 'spark_caller');
    expectError(
      s,
      { type: 'PlayCard', player: 0, uid: caller.uid, position: 0, target: caller.uid },
      'INVALID_TARGET',
    );
  });

  it('heroes are valid targets for "any character"', () => {
    const s = blank();
    const caller = put(s, 0, 'spark_caller');
    const r = act(s, { type: 'PlayCard', player: 0, uid: caller.uid, position: 0, target: 1 });
    expect(hero(r.state, 1).health).toBe(29);
  });

  it('a minion summoned by an effect gets no Kiai', () => {
    const s = blank();
    const martyr = put(s, 0, 'martyr', 'board');
    const bolt = put(s, 0, 'bolt');
    const r = act(s, { type: 'PlayCard', player: 0, uid: bolt.uid, target: martyr.uid });
    expect(types(r.events)).not.toContain('KiaiTriggered');
    expect(r.events.find((e) => e.type === 'MinionSummoned')).toMatchObject({ source: 'effect' });
  });
});

describe('spells (rules §5.3)', () => {
  it('requires a target and moves to the graveyard after resolving', () => {
    const s = blank();
    const bolt = put(s, 0, 'bolt');
    expectError(s, { type: 'PlayCard', player: 0, uid: bolt.uid }, 'TARGET_REQUIRED');
    const r = act(s, { type: 'PlayCard', player: 0, uid: bolt.uid, target: 1 });
    expect(hero(r.state, 1).health).toBe(27);
    expect(get(r.state, bolt.uid).zone).toBe('graveyard');
    expect(r.state.players[0].graveyard).toContain(bolt.uid);
    expect(types(r.events)).toEqual(['EnergyChanged', 'CardPlayed', 'SpellCast', 'DamageDealt']);
  });

  it('cannot be played when no valid target exists', () => {
    const s = blank();
    const spark = put(s, 0, 'spark');
    expectError(s, { type: 'PlayCard', player: 0, uid: spark.uid }, 'TARGET_REQUIRED');
  });

  it('rejects targets outside its filter', () => {
    const s = blank();
    const spark = put(s, 0, 'spark');
    put(s, 1, 'recruit', 'board');
    expectError(s, { type: 'PlayCard', player: 0, uid: spark.uid, target: 1 }, 'INVALID_TARGET');
  });

  it('rejects a target for an untargeted spell and a position for any spell', () => {
    const s = blank();
    const insight = put(s, 0, 'insight');
    expectError(s, { type: 'PlayCard', player: 0, uid: insight.uid, target: 1 }, 'INVALID_TARGET');
    expectError(
      s,
      { type: 'PlayCard', player: 0, uid: insight.uid, position: 0 },
      'INVALID_POSITION',
    );
  });

  it('The Coin gives 1 energy this turn only, capped at 10 (rules §5.4, Q-1)', () => {
    const s = blank({ energy: 3 });
    const coin = put(s, 0, 'the_coin');
    let r = act(s, { type: 'PlayCard', player: 0, uid: coin.uid });
    expect(r.state.players[0].energy).toBe(4);
    expect(r.state.players[0].maxEnergy).toBe(3);
    const full = blank({ energy: 10 });
    const coin2 = put(full, 0, 'the_coin');
    r = act(full, { type: 'PlayCard', player: 0, uid: coin2.uid });
    expect(r.state.players[0].energy).toBe(10);
  });
});

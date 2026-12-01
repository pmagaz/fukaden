import { describe, expect, it } from 'vitest';
import { getLegalActions } from '../src/legal-actions.ts';
import type { GameState } from '../src/types.ts';
import {
  act,
  blank,
  CARDS,
  emptyDeck,
  expectError,
  get,
  hero,
  put,
  TEST_CARDS,
  types,
} from './helpers.ts';

const tested = new Set<string>();
const card = (id: string, fn: () => void) => {
  tested.add(id);
  it(id, fn);
};

const vanillaStats = (s: GameState, id: string, atk: number, hp: number) => {
  const c = put(s, 0, id);
  const r = act(s, { type: 'PlayCard', player: 0, uid: c.uid, position: 0 });
  const m = get(r.state, c.uid);
  expect([m.attack, m.health, m.maxHealth]).toEqual([atk, hp, hp]);
  return r;
};

describe('MVP cards (04-cards.md §4)', () => {
  card('recruit', () => {
    vanillaStats(blank(), 'recruit', 1, 2);
  });
  card('scout', () => {
    const s = blank();
    const scout = put(s, 0, 'scout', 'board');
    const enemy = put(s, 1, 'scout', 'board');
    const r = act(s, { type: 'Attack', player: 0, attacker: scout.uid, defender: enemy.uid });
    expect(r.state.players[0].board).toEqual([]);
    expect(r.state.players[1].board).toEqual([]);
  });
  card('shieldling', () => {
    const s = blank();
    const sh = put(s, 0, 'shieldling', 'board');
    const enemy = put(s, 1, 'raider', 'board');
    const r = act(s, { type: 'Attack', player: 0, attacker: sh.uid, defender: enemy.uid });
    expect(get(r.state, sh.uid).zone).toBe('board');
    expect(get(r.state, sh.uid).keywords).toEqual([]);
  });
  card('wall_guard', () => {
    const s = blank();
    const wall = put(s, 0, 'wall_guard', 'board');
    const raider = put(s, 1, 'raider', 'board');
    s.activePlayer = 1;
    expectError(
      s,
      { type: 'Attack', player: 1, attacker: raider.uid, defender: 0 },
      'MUST_ATTACK_GUARD',
    );
    expectError(s, { type: 'Attack', player: 0, attacker: wall.uid, defender: 1 }, 'NOT_YOUR_TURN');
    s.activePlayer = 0;
    expectError(s, { type: 'Attack', player: 0, attacker: wall.uid, defender: 1 }, 'CANNOT_ATTACK');
  });
  card('raider', () => {
    vanillaStats(blank(), 'raider', 3, 2);
  });
  card('sentry', () => {
    const r = vanillaStats(blank(), 'sentry', 2, 3);
    expect(get(r.state, r.state.players[0].board[0] as number).keywords).toEqual(['guard']);
  });
  card('spark_caller', () => {
    // Heroes are always valid "any character" targets, so Spark Caller always needs a target.
    const s = blank();
    const c = put(s, 0, 'spark_caller');
    const r = act(s, { type: 'PlayCard', player: 0, uid: c.uid, position: 0, target: 1 });
    expect(hero(r.state, 1).health).toBe(29);
  });
  card('quickblade', () => {
    const s = blank();
    const q = put(s, 0, 'quickblade');
    const enemy = put(s, 1, 'raider', 'board');
    let r = act(s, { type: 'PlayCard', player: 0, uid: q.uid, position: 0 });
    const attacks = getLegalActions(r.state, 0).filter((a) => a.type === 'Attack');
    expect(attacks).toEqual([{ type: 'Attack', player: 0, attacker: q.uid, defender: enemy.uid }]);
    r = act(r.state, attacks[0] as never);
    expect(get(r.state, enemy.uid).zone).toBe('graveyard');
  });
  card('martyr', () => {
    const s = blank();
    for (let i = 0; i < 6; i++) put(s, 0, 'recruit', 'board');
    const martyr = put(s, 0, 'martyr');
    // Martyr can still be played as the 7th minion; its Last Breath replaces it with a Recruit.
    let r = act(s, { type: 'PlayCard', player: 0, uid: martyr.uid, position: 3 });
    expect(r.state.players[0].board).toHaveLength(7);
    const bolt = put(r.state, 0, 'bolt');
    r = act(r.state, { type: 'PlayCard', player: 0, uid: bolt.uid, target: martyr.uid });
    expect(r.state.players[0].board).toHaveLength(7);
    expect(get(r.state, r.state.players[0].board[3] as number).cardId).toBe('recruit');
    expect(types(r.events)).toContain('LastBreathTriggered');
  });
  card('field_medic', () => {
    const s = blank();
    const wounded = put(s, 0, 'bulwark', 'board');
    wounded.health = 1;
    const medic = put(s, 0, 'field_medic');
    const r = act(s, {
      type: 'PlayCard',
      player: 0,
      uid: medic.uid,
      position: 0,
      target: wounded.uid,
    });
    expect(get(r.state, wounded.uid).health).toBe(4);
  });
  card('charger', () => {
    const s = blank();
    const c = put(s, 0, 'charger');
    let r = act(s, { type: 'PlayCard', player: 0, uid: c.uid, position: 0 });
    r = act(r.state, { type: 'Attack', player: 0, attacker: c.uid, defender: 1 });
    expect(hero(r.state, 1).health).toBe(27);
  });
  card('scholar', () => {
    // Edge case: a full hand of 10 that includes Scholar. Playing it frees a slot, so the draw fits.
    const s = blank();
    for (let i = 0; i < 9; i++) put(s, 0, 'recruit');
    const scholar = put(s, 0, 'scholar');
    let r = act(s, { type: 'PlayCard', player: 0, uid: scholar.uid, position: 0 });
    expect(r.state.players[0].hand).toHaveLength(10);
    expect(types(r.events)).toContain('CardDrawn');
    expect(types(r.events)).not.toContain('CardBurned');
    // Empty deck → fatigue instead of a draw.
    const s2 = blank();
    emptyDeck(s2, 0);
    const scholar2 = put(s2, 0, 'scholar');
    r = act(s2, { type: 'PlayCard', player: 0, uid: scholar2.uid, position: 0 });
    expect(types(r.events)).toContain('FatigueDamage');
    expect(hero(r.state, 0).health).toBe(29);
  });
  card('bulwark', () => {
    vanillaStats(blank(), 'bulwark', 3, 5);
  });
  card('champion', () => {
    const s = blank();
    const champ = put(s, 1, 'champion', 'board');
    const raider = put(s, 0, 'raider', 'board');
    expectError(
      s,
      { type: 'Attack', player: 0, attacker: raider.uid, defender: 1 },
      'MUST_ATTACK_GUARD',
    );
    const r = act(s, { type: 'Attack', player: 0, attacker: raider.uid, defender: champ.uid });
    expect(get(r.state, champ.uid).health).toBe(4);
    expect(get(r.state, champ.uid).keywords).toEqual(['guard']);
  });
  card('bomber', () => {
    const s = blank();
    const bomber = put(s, 1, 'bomber', 'board');
    const mine = [put(s, 0, 'scout', 'board'), put(s, 0, 'bulwark', 'board')];
    const purge = put(s, 0, 'purge');
    const r = act(s, { type: 'PlayCard', player: 0, uid: purge.uid, target: bomber.uid });
    expect(get(r.state, mine[0]?.uid as number).zone).toBe('graveyard');
    expect(get(r.state, mine[1]?.uid as number).health).toBe(3);
  });
  card('brute', () => {
    vanillaStats(blank(), 'brute', 6, 7);
  });
  card('colossus', () => {
    vanillaStats(blank(), 'colossus', 8, 8);
  });
  card('spark', () => {
    const s = blank();
    const target = put(s, 1, 'raider', 'board');
    const spark = put(s, 0, 'spark');
    const r = act(s, { type: 'PlayCard', player: 0, uid: spark.uid, target: target.uid });
    expect(get(r.state, target.uid).zone).toBe('graveyard');
  });
  card('bolt', () => {
    const s = blank();
    const bolt = put(s, 0, 'bolt');
    const r = act(s, { type: 'PlayCard', player: 0, uid: bolt.uid, target: 0 });
    expect(hero(r.state, 0).health).toBe(27);
  });
  card('empower', () => {
    const s = blank();
    const m = put(s, 0, 'recruit', 'board');
    m.health = 1;
    const empower = put(s, 0, 'empower');
    const r = act(s, { type: 'PlayCard', player: 0, uid: empower.uid, target: m.uid });
    const after = get(r.state, m.uid);
    expect([after.attack, after.health, after.maxHealth]).toEqual([3, 3, 4]);
    expect(after.enchantments).toEqual([{ attack: 2, health: 2, sourceCardId: 'empower' }]);
    expect(types(r.events)).toContain('StatsChanged');
  });
  card('insight', () => {
    const s = blank();
    for (let i = 0; i < 9; i++) put(s, 0, 'recruit');
    const insight = put(s, 0, 'insight');
    // 9 cards after casting: the first draw fits, the second burns.
    const r = act(s, { type: 'PlayCard', player: 0, uid: insight.uid });
    expect(types(r.events).filter((t) => t === 'CardDrawn' || t === 'CardBurned')).toEqual([
      'CardDrawn',
      'CardBurned',
    ]);
  });
  card('barrage', () => {
    const s = blank();
    const champ = put(s, 1, 'champion', 'board');
    const scout = put(s, 1, 'scout', 'board');
    const own = put(s, 0, 'scout', 'board');
    const barrage = put(s, 0, 'barrage');
    const r = act(s, { type: 'PlayCard', player: 0, uid: barrage.uid });
    expect(get(r.state, champ.uid).health).toBe(4);
    expect(get(r.state, scout.uid).zone).toBe('graveyard');
    expect(get(r.state, own.uid).zone).toBe('board');
  });
  card('purge', () => {
    const s = blank();
    const own = put(s, 0, 'colossus', 'board');
    const purge = put(s, 0, 'purge');
    const r = act(s, { type: 'PlayCard', player: 0, uid: purge.uid, target: own.uid });
    expect(get(r.state, own.uid).zone).toBe('graveyard');
  });
  card('the_coin', () => {
    const s = blank({ spirit: 1 });
    const coin = put(s, 0, 'the_coin');
    const raider = put(s, 0, 'raider');
    let r = act(s, { type: 'PlayCard', player: 0, uid: coin.uid });
    r = act(r.state, { type: 'PlayCard', player: 0, uid: raider.uid, position: 0 });
    expect(r.state.players[0].spirit).toBe(0);
    r = act(act(r.state, { type: 'EndTurn', player: 0 }).state, { type: 'EndTurn', player: 1 });
    expect(r.state.players[0].maxSpirit).toBe(2);
  });

  it('every MVP card in cards.json has a test', () => {
    const testOnly = new Set(TEST_CARDS.map((c) => c.id));
    const wave2 = new Set([
      'twin_striker',
      'shade',
      'frost_shard',
      'hush',
      'leech',
      'viper',
      'adept',
    ]);
    // Class and boss cards have their own tests (classes.test.ts, bosses.test.ts).
    const ids = CARDS.filter((c) => !c.class && !c.boss)
      .map((c) => c.id)
      .filter((id) => !testOnly.has(id) && !wave2.has(id));
    expect(ids.filter((id) => !tested.has(id))).toEqual([]);
  });
});

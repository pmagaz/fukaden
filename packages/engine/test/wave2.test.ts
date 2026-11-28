import { describe, expect, it } from 'vitest';
import { getLegalActions } from '../src/legal-actions.ts';
import { act, blank, expectError, get, hero, put, types } from './helpers.ts';

const endTurn = (s: Parameters<typeof act>[0], player: 0 | 1) =>
  act(s, { type: 'EndTurn', player }).state;

describe('Windfury (rules §10)', () => {
  it('attacks twice per turn, not three times', () => {
    let s = blank();
    const w = put(s, 0, 'twin_striker', 'board');
    s = act(s, { type: 'Attack', player: 0, attacker: w.uid, defender: 1 }).state;
    s = act(s, { type: 'Attack', player: 0, attacker: w.uid, defender: 1 }).state;
    expect(hero(s, 1).health).toBe(26);
    expectError(s, { type: 'Attack', player: 0, attacker: w.uid, defender: 1 }, 'CANNOT_ATTACK');
  });

  it('with Rush: two attacks on minions the turn it enters, none on the hero', () => {
    let s = blank();
    const w = put(s, 0, 'twin_striker', 'board', { ready: false });
    // As if Rush had been there on entry: ready against minions, still "entered this turn".
    w.keywords.push('rush');
    w.summoningSick = false;
    w.enteredThisTurn = true;
    const a = put(s, 1, 'wall_guard', 'board');
    expectError(s, { type: 'Attack', player: 0, attacker: w.uid, defender: 1 }, 'INVALID_TARGET');
    s = act(s, { type: 'Attack', player: 0, attacker: w.uid, defender: a.uid }).state;
    s = act(s, { type: 'Attack', player: 0, attacker: w.uid, defender: a.uid }).state;
    expect(get(s, a.uid).zone).toBe('graveyard');
  });
});

describe('Stealth', () => {
  it('cannot be attacked or targeted by enemy spells, Battlecries or the hero power', () => {
    const s = blank();
    const shade = put(s, 1, 'shade', 'board');
    const raider = put(s, 0, 'raider', 'board');
    const bolt = put(s, 0, 'bolt');
    const caller = put(s, 0, 'spark_caller');
    expectError(
      s,
      { type: 'Attack', player: 0, attacker: raider.uid, defender: shade.uid },
      'INVALID_TARGET',
    );
    expectError(
      s,
      { type: 'PlayCard', player: 0, uid: bolt.uid, target: shade.uid },
      'INVALID_TARGET',
    );
    expectError(
      s,
      { type: 'PlayCard', player: 0, uid: caller.uid, position: 0, target: shade.uid },
      'INVALID_TARGET',
    );
    expectError(s, { type: 'HeroPower', player: 0, target: shade.uid }, 'INVALID_TARGET');
    const legal = getLegalActions(s, 0);
    expect(legal.some((a) => 'target' in a && a.target === shade.uid)).toBe(false);
  });

  it('its owner can still target it', () => {
    const s = blank();
    const shade = put(s, 0, 'shade', 'board');
    const empower = put(s, 0, 'empower');
    const r = act(s, { type: 'PlayCard', player: 0, uid: empower.uid, target: shade.uid });
    expect(get(r.state, shade.uid).attack).toBe(6);
  });

  it('is lost when it attacks; area effects still hit it', () => {
    let s = blank();
    const shade = put(s, 0, 'shade', 'board');
    const r = act(s, { type: 'Attack', player: 0, attacker: shade.uid, defender: 1 });
    expect(get(r.state, shade.uid).keywords).not.toContain('stealth');
    expect(types(r.events)).toContain('KeywordChanged');

    s = blank();
    const hidden = put(s, 1, 'shade', 'board');
    const barrage = put(s, 0, 'barrage');
    s = act(s, { type: 'PlayCard', player: 0, uid: barrage.uid }).state;
    expect(get(s, hidden.uid).health).toBe(1);
  });

  it('with Taunt: a stealthed Taunt does not force attacks', () => {
    const s = blank();
    const t = put(s, 1, 'sentry', 'board');
    t.keywords.push('stealth');
    const raider = put(s, 0, 'raider', 'board');
    const r = act(s, { type: 'Attack', player: 0, attacker: raider.uid, defender: 1 });
    expect(hero(r.state, 1).health).toBe(27);
  });
});

describe('Lifesteal', () => {
  it('heals its hero by the damage dealt, capped at max health', () => {
    const s = blank();
    hero(s, 0).health = 20;
    const leech = put(s, 0, 'leech', 'board');
    const enemy = put(s, 1, 'raider', 'board');
    const r = act(s, { type: 'Attack', player: 0, attacker: leech.uid, defender: enemy.uid });
    expect(hero(r.state, 0).health).toBe(22);

    const full = blank();
    const l2 = put(full, 0, 'leech', 'board');
    const r2 = act(full, { type: 'Attack', player: 0, attacker: l2.uid, defender: 1 });
    expect(hero(r2.state, 0).health).toBe(30);
  });

  it('hitting a Divine Shield deals no damage and heals nothing', () => {
    const s = blank();
    hero(s, 0).health = 20;
    const leech = put(s, 0, 'leech', 'board');
    const shield = put(s, 1, 'shieldling', 'board');
    const r = act(s, { type: 'Attack', player: 0, attacker: leech.uid, defender: shield.uid });
    expect(hero(r.state, 0).health).toBe(20);
    expect(get(r.state, shield.uid).keywords).not.toContain('divine_shield');
    expect(types(r.events)).not.toContain('Healed');
  });
});

describe('Poisonous', () => {
  it('destroys any minion it damages', () => {
    const s = blank();
    const viper = put(s, 0, 'viper', 'board');
    const big = put(s, 1, 'bulwark', 'board');
    const r = act(s, { type: 'Attack', player: 0, attacker: viper.uid, defender: big.uid });
    expect(get(r.state, big.uid).zone).toBe('graveyard');
    expect(get(r.state, viper.uid).zone).toBe('graveyard');
  });

  it('does not go through Divine Shield', () => {
    const s = blank();
    const viper = put(s, 0, 'viper', 'board');
    const champ = put(s, 1, 'champion', 'board');
    const r = act(s, { type: 'Attack', player: 0, attacker: viper.uid, defender: champ.uid });
    expect(get(r.state, champ.uid).zone).toBe('board');
    expect(get(r.state, champ.uid).health).toBe(4);
  });

  it('does not destroy heroes', () => {
    const s = blank();
    const viper = put(s, 0, 'viper', 'board');
    const r = act(s, { type: 'Attack', player: 0, attacker: viper.uid, defender: 1 });
    expect(hero(r.state, 1).health).toBe(29);
    expect(r.state.phase).toBe('playing');
  });
});

describe('Freeze (rules §4.3)', () => {
  it('frozen on the opponent turn: misses its next turn, thaws at the end of it', () => {
    let s = blank();
    const target = put(s, 1, 'raider', 'board');
    const shard = put(s, 0, 'frost_shard');
    s = act(s, { type: 'PlayCard', player: 0, uid: shard.uid, target: target.uid }).state;
    expect(get(s, target.uid).frozen).toBe(true);
    expect(get(s, target.uid).health).toBe(1);
    s = endTurn(s, 0);
    expectError(
      s,
      { type: 'Attack', player: 1, attacker: target.uid, defender: 0 },
      'CANNOT_ATTACK',
    );
    const ended = act(s, { type: 'EndTurn', player: 1 });
    expect(get(ended.state, target.uid).frozen).toBe(false);
    expect(types(ended.events)).toContain('Thawed');
  });

  it('frozen on its own turn: stays frozen through its next turn too', () => {
    let s = blank();
    const own = put(s, 0, 'raider', 'board');
    const shard = put(s, 0, 'frost_shard');
    s = act(s, { type: 'PlayCard', player: 0, uid: shard.uid, target: own.uid }).state;
    s = endTurn(s, 0); // not frozen at the start of this turn → no thaw
    expect(get(s, own.uid).frozen).toBe(true);
    s = endTurn(s, 1);
    expectError(s, { type: 'Attack', player: 0, attacker: own.uid, defender: 1 }, 'CANNOT_ATTACK');
    s = endTurn(s, 0); // frozen at the start of this turn → thaws
    expect(get(s, own.uid).frozen).toBe(false);
  });

  it('can freeze a hero', () => {
    const s = blank();
    const shard = put(s, 0, 'frost_shard');
    const r = act(s, { type: 'PlayCard', player: 0, uid: shard.uid, target: 1 });
    expect(hero(r.state, 1).frozen).toBe(true);
    expect(hero(r.state, 1).health).toBe(29);
  });
});

describe('Silence', () => {
  it('removes keywords, enchantments and triggers; health = min(current, base max)', () => {
    let s = blank();
    const m = put(s, 1, 'martyr', 'board'); // 2/2, Deathrattle
    const empower = put(s, 1, 'empower');
    s.activePlayer = 1;
    s = act(s, { type: 'PlayCard', player: 1, uid: empower.uid, target: m.uid }).state; // 4/4
    get(s, m.uid).health = 3; // damaged
    get(s, m.uid).keywords.push('taunt');
    s.activePlayer = 0;
    const hush = put(s, 0, 'hush');
    s = act(s, { type: 'PlayCard', player: 0, uid: hush.uid, target: m.uid }).state;
    const after = get(s, m.uid);
    expect([after.attack, after.health, after.maxHealth]).toEqual([2, 2, 2]);
    expect(after.keywords).toEqual([]);
    expect(after.enchantments).toEqual([]);
    expect(after.silenced).toBe(true);
    // The Deathrattle is gone: killing it summons nothing.
    const bolt = put(s, 0, 'bolt');
    const r = act(s, { type: 'PlayCard', player: 0, uid: bolt.uid, target: m.uid });
    expect(types(r.events)).not.toContain('DeathrattleTriggered');
    expect(r.state.players[1].board).toEqual([]);
  });

  it('does not undo damage on an unbuffed minion', () => {
    let s = blank();
    const m = put(s, 1, 'bulwark', 'board');
    m.health = 2;
    const hush = put(s, 0, 'hush');
    s = act(s, { type: 'PlayCard', player: 0, uid: hush.uid, target: m.uid }).state;
    expect(get(s, m.uid).health).toBe(2);
    expect(get(s, m.uid).keywords).not.toContain('taunt');
  });

  it('removes Spell Damage', () => {
    let s = blank();
    const adept = put(s, 0, 'adept', 'board');
    const hush = put(s, 0, 'hush');
    s = act(s, { type: 'PlayCard', player: 0, uid: hush.uid, target: adept.uid }).state;
    const enemy = put(s, 1, 'bulwark', 'board');
    const spark = put(s, 0, 'spark');
    s = act(s, { type: 'PlayCard', player: 0, uid: spark.uid, target: enemy.uid }).state;
    expect(get(s, enemy.uid).health).toBe(3);
  });
});

describe('Spell Damage', () => {
  it('adds to each damage instance of spells; sources stack', () => {
    let s = blank();
    put(s, 0, 'adept', 'board');
    put(s, 0, 'adept', 'board');
    const a = put(s, 1, 'colossus', 'board');
    const b = put(s, 1, 'brute', 'board');
    const barrage = put(s, 0, 'barrage');
    s = act(s, { type: 'PlayCard', player: 0, uid: barrage.uid }).state;
    expect(get(s, a.uid).health).toBe(4); // 8 − (2 + 2)
    expect(get(s, b.uid).health).toBe(3);
    const bolt = put(s, 0, 'bolt');
    s = act(s, { type: 'PlayCard', player: 0, uid: bolt.uid, target: 1 }).state;
    expect(hero(s, 1).health).toBe(25);
  });

  it('does not boost the hero power, Battlecries or attacks', () => {
    let s = blank();
    put(s, 0, 'adept', 'board');
    s = act(s, { type: 'HeroPower', player: 0, target: 1 }).state;
    expect(hero(s, 1).health).toBe(29);
    const caller = put(s, 0, 'spark_caller');
    s = act(s, { type: 'PlayCard', player: 0, uid: caller.uid, position: 1, target: 1 }).state;
    expect(hero(s, 1).health).toBe(28);
  });

  it('only counts the caster’s own board', () => {
    let s = blank();
    put(s, 1, 'adept', 'board');
    const bolt = put(s, 0, 'bolt');
    s = act(s, { type: 'PlayCard', player: 0, uid: bolt.uid, target: 1 }).state;
    expect(hero(s, 1).health).toBe(27);
  });
});

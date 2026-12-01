import { rawBosses } from '@card-game/cards';
import { describe, expect, it } from 'vitest';
import { parseBossDefinitions, validateDeck } from '../src/card-data.ts';
import { createGame } from '../src/create-game.ts';
import { checkInvariants } from '../src/invariants.ts';
import { getLegalActions } from '../src/legal-actions.ts';
import { attachTrap } from '../src/mechanics.ts';
import { heroPowerCost } from '../src/apply-action.ts';
import { seedRng } from '../src/rng.ts';
import { BOSS_IDS, type BossId, type GameState, type PlayerId } from '../src/types.ts';
import { filterEventsFor, getPlayerView } from '../src/view.ts';
import {
  act,
  blank,
  CARDS,
  classBlank,
  DB,
  expectError,
  get,
  hero,
  HERO_POWERS,
  put,
  STARTER,
  types,
} from './helpers.ts';

const parsed = parseBossDefinitions(rawBosses, HERO_POWERS, DB);
if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
const BOSSES = parsed.value;

/** Player 0 is the boss and active. */
function bossBlank(id: BossId, spirit = 10): GameState {
  const s = classBlank(null, null, { spirit });
  const boss = BOSSES.find((b) => b.id === id);
  if (!boss) throw new Error(id);
  s.players[0].boss = id;
  s.players[0].heroPowerId = boss.heroPower;
  const h = hero(s, 0);
  h.health = h.maxHealth = boss.health;
  return s;
}

const cast = (s: GameState, cardId: string, target?: number) => {
  const card = put(s, 0, cardId);
  const r = act(s, {
    type: 'PlayCard',
    player: 0,
    uid: card.uid,
    ...(DB[cardId]?.type === 'minion' ? { position: 0 } : {}),
    ...(target === undefined ? {} : { target }),
  });
  expect(checkInvariants(r.state)).toEqual([]);
  return { ...r, uid: card.uid };
};
const power = (s: GameState, target: number) => act(s, { type: 'HeroPower', player: 0, target });
const endTurn = (s: GameState, player: PlayerId) => act(s, { type: 'EndTurn', player });
const trapOn = (s: GameState, cardId: string, host: number, owner: PlayerId) => {
  const trap = put(s, owner, cardId);
  attachTrap({ state: s, events: [] }, trap, get(s, host));
  return trap;
};

describe('boss data (17-bosses.md)', () => {
  it('has the three bosses in order of difficulty', () => {
    expect(BOSSES.map((b) => b.id)).toEqual([...BOSS_IDS]);
    expect(BOSSES.map((b) => b.difficulty)).toEqual([1, 2, 3]);
    expect(BOSSES.map((b) => b.health)).toEqual([40, 50, 35]);
  });

  it('keeps boss cards out of every other deck', () => {
    const list = [...STARTER.slice(0, 28), 'thrown_sand', 'thrown_sand'];
    expect(validateDeck(list, DB).join()).toContain('belongs to boss "old_fox"');
    expect(validateDeck(BOSSES[0]?.deck ?? [], DB, null, 'witch').join()).toContain('old_fox');
  });

  it.each(BOSS_IDS)('starts a game against %s with its health and power', (id) => {
    const boss = BOSSES.find((b) => b.id === id);
    if (!boss) throw new Error(id);
    const r = createGame({
      seed: 1,
      decks: [STARTER, boss.deck],
      cards: CARDS,
      heroPowers: HERO_POWERS,
      bosses: [null, boss],
      firstPlayer: 0,
    });
    if (!r.ok) throw new Error(r.errors.join());
    expect(hero(r.state, 1).health).toBe(boss.health);
    expect(hero(r.state, 0).health).toBe(30);
    expect(getPlayerView(r.state, 0).players[1]).toMatchObject({
      boss: id,
      class: null,
      heroPowerId: boss.heroPower,
    });
  });
});

describe('Old Fox', () => {
  it('Sand in the Eyes takes 2 Attack until the next turn of the boss', () => {
    const s = bossBlank('old_fox');
    const m = put(s, 1, 'brute', 'board');
    const full = m.attack;
    let t = power(s, m.uid).state;
    expect(get(t, m.uid)).toMatchObject({ attack: full - 2, health: 7, frozen: false });
    // It can still attack, for less.
    t = endTurn(t, 0).state;
    t = act(t, { type: 'Attack', player: 1, attacker: m.uid, defender: 0 }).state;
    expect(hero(t, 0).health).toBe(40 - (full - 2));
    expect(get(t, m.uid).attack).toBe(full - 2);
    t = endTurn(t, 1).state;
    expect(get(t, m.uid)).toMatchObject({ attack: full, enchantments: [] });
    expectError(s, { type: 'HeroPower', player: 0, target: 1 }, 'INVALID_TARGET');
  });

  it('Sand in the Eyes stops at 0 Attack and gives back only what it took', () => {
    const s = bossBlank('old_fox');
    const m = put(s, 1, 'wall_guard', 'board');
    m.attack = 1;
    let t = power(s, m.uid).state;
    expect(get(t, m.uid).attack).toBe(0);
    t = endTurn(endTurn(t, 0).state, 1).state;
    expect(get(t, m.uid).attack).toBe(1);
  });

  it('Sand in the Eyes does not stack', () => {
    const s = bossBlank('old_fox');
    const m = put(s, 1, 'brute', 'board');
    const other = put(s, 1, 'recruit', 'board');
    const t = power(s, m.uid).state;
    t.players[0].heroPowerUsed = false;
    expectError(t, { type: 'HeroPower', player: 0, target: m.uid }, 'INVALID_TARGET');
    expect(getLegalActions(t, 0).filter((a) => a.type === 'HeroPower')).toEqual([
      { type: 'HeroPower', player: 0, target: other.uid },
    ]);
  });

  it('Thrown Sand paralyzes two enemy minions', () => {
    const s = bossBlank('old_fox');
    const all = [1, 2, 3].map(() => put(s, 1, 'recruit', 'board').uid);
    const r = cast(s, 'thrown_sand');
    expect(all.filter((uid) => get(r.state, uid).frozen)).toHaveLength(2);
  });

  it('Pressure Point silences before its damage', () => {
    const s = bossBlank('old_fox');
    const m = put(s, 1, 'champion', 'board');
    const r = cast(s, 'pressure_point', m.uid);
    expect(get(r.state, m.uid)).toMatchObject({ silenced: true, health: 2, keywords: [] });
  });

  it('Stolen Technique copies a card, and both players see which', () => {
    const s = bossBlank('old_fox');
    const theirs = put(s, 1, 'colossus');
    const r = cast(s, 'stolen_technique');
    expect(r.state.players[0].hand.map((u) => get(r.state, u).cardId)).toEqual(['colossus']);
    expect(r.state.players[1].hand).toEqual([theirs.uid]);
    for (const viewer of [0, 1] as const) {
      const copied = filterEventsFor(r.events, viewer).find((e) => e.type === 'CardCopied');
      expect(copied).toMatchObject({ cardId: 'colossus' });
    }
    expect(types(cast(bossBlank('old_fox'), 'stolen_technique').events)).not.toContain(
      'CardCopied',
    );
  });

  it('Playing Dead goes on the hero only, and stops and paralyzes a minion', () => {
    const s = bossBlank('old_fox');
    put(s, 0, 'recruit', 'board');
    const trap = put(s, 0, 'playing_dead');
    const targets = getLegalActions(s, 0).flatMap((a) =>
      a.type === 'PlayCard' && a.uid === trap.uid ? [a.target] : [],
    );
    expect(targets).toEqual([s.players[0].heroUid]);
    let t = act(s, { type: 'PlayCard', player: 0, uid: trap.uid, target: 0 }).state;
    // Rush: could not attack the hero the turn it came.
    const m = put(t, 1, 'quickblade', 'board');
    t = endTurn(t, 0).state;
    const r = act(t, { type: 'Attack', player: 1, attacker: m.uid, defender: 0 });
    expect(types(r.events)).toEqual(
      expect.arrayContaining(['TrapTriggered', 'Frozen', 'AttackCancelled']),
    );
    expect(hero(r.state, 0).health).toBe(40);
    expect(get(r.state, m.uid).frozen).toBe(true);
    expect(r.state.players[0].traps).toEqual([]);
  });

  it('Iron Palm draws only if the minion dies', () => {
    for (const [cardId, drawn] of [
      ['wall_guard', 1],
      ['brute', 0],
      ['champion', 0],
    ] as const) {
      const s = bossBlank('old_fox');
      const m = put(s, 1, cardId, 'board');
      expect(cast(s, 'iron_palm', m.uid).state.players[0].hand).toHaveLength(drawn);
    }
  });

  it('Street Urchin leaves a Thrown Sand', () => {
    const s = bossBlank('old_fox');
    const m = put(s, 0, 'street_urchin', 'board');
    const r = cast(s, 'iron_palm', m.uid);
    expect(r.state.players[0].hand.map((u) => get(r.state, u).cardId)).toContain('thrown_sand');
  });

  it('Drunken Disciple attacks a random legal target, unless silenced', () => {
    const hit = (seed: number, silenced: boolean) => {
      const s = bossBlank('old_fox');
      s.rng = seedRng(seed);
      const a = put(s, 0, 'drunken_disciple', 'board');
      a.silenced = silenced;
      put(s, 1, 'shade', 'board');
      const b = put(s, 1, 'brute', 'board');
      const r = act(s, { type: 'Attack', player: 0, attacker: a.uid, defender: b.uid });
      const e = r.events.find((x) => x.type === 'AttackDeclared');
      return e?.type === 'AttackDeclared' ? e.defender === b.uid : null;
    };
    const seeds = Array.from({ length: 30 }, (_, i) => i * 977 + 5);
    expect(new Set(seeds.map((x) => hit(x, false)))).toEqual(new Set([true, false]));
    expect(new Set(seeds.map((x) => hit(x, true)))).toEqual(new Set([true]));
    const s = bossBlank('old_fox');
    const a = put(s, 0, 'drunken_disciple', 'board');
    const guard = put(s, 1, 'wall_guard', 'board');
    const r = act(s, { type: 'Attack', player: 0, attacker: a.uid, defender: guard.uid });
    expect(get(r.state, guard.uid).health).toBe(1);
  });

  it('Temple Bully and Bone-Setter Monk', () => {
    const s = bossBlank('old_fox');
    hero(s, 0).health = 30;
    const m = put(s, 1, 'brute', 'board');
    put(s, 0, 'bone_setter', 'board');
    const r = cast(s, 'temple_bully', m.uid);
    expect(get(r.state, m.uid).health).toBe(6);
    expect(hero(endTurn(r.state, 0).state, 0).health).toBe(32);
  });

  it('Last Disciple makes the power free for this turn only', () => {
    const s = bossBlank('old_fox', 5);
    const m = put(s, 1, 'brute', 'board');
    let t = cast(s, 'last_disciple').state;
    expect(t.players[0].spirit).toBe(0);
    expect(heroPowerCost(t, 0)).toBe(0);
    t = power(t, m.uid).state;
    expect(t.players[0].spirit).toBe(0);
    t = endTurn(t, 0).state;
    expect(heroPowerCost(t, 0)).toBe(2);
  });
});

describe('Living Mountain', () => {
  it('Devour destroys a small minion, even with an Omamori, and heals', () => {
    const s = bossBlank('mountain');
    hero(s, 0).health = 40;
    const small = put(s, 1, 'shieldling', 'board');
    const big = put(s, 1, 'brute', 'board');
    expectError(s, { type: 'HeroPower', player: 0, target: big.uid }, 'INVALID_TARGET');
    expect(getLegalActions(s, 0).filter((a) => a.type === 'HeroPower')).toEqual([
      { type: 'HeroPower', player: 0, target: small.uid },
    ]);
    const r = power(s, small.uid);
    expect(get(r.state, small.uid).zone).toBe('graveyard');
    expect(hero(r.state, 0).health).toBe(41);
  });

  it('spells', () => {
    let s = bossBlank('mountain');
    hero(s, 0).health = 40;
    const m = put(s, 1, 'brute', 'board');
    expect(get(cast(s, 'sumo_shove', m.uid).state, m.uid).zone).toBe('hand');
    expect(get(cast(s, 'crushing_hug', m.uid).state, m.uid).zone).toBe('graveyard');
    const r = cast(s, 'second_helping');
    expect(hero(r.state, 0).health).toBe(43);
    s = bossBlank('mountain');
    const [own, foe] = [put(s, 0, 'brute', 'board'), put(s, 1, 'brute', 'board')];
    s = cast(s, 'earthquake_stomp').state;
    expect([get(s, own.uid).health, get(s, foe.uid).health]).toEqual([5, 5]);
    s.players[0].spirit = 10;
    s = cast(s, 'great_feast').state;
    expect(get(s, own.uid)).toMatchObject({ attack: 7, health: 7, maxHealth: 9 });
  });

  it('minions', () => {
    let s = bossBlank('mountain');
    hero(s, 0).health = 40;
    const carrier = put(s, 0, 'rice_carrier', 'board');
    s = cast(s, 'belly_drummer', carrier.uid).state;
    expect(get(s, carrier.uid)).toMatchObject({ health: 4, keywords: ['guard'] });
    s.players[0].spirit = 10;
    const foe = put(s, 1, 'brute', 'board');
    const r = cast(s, 'mountain_wrestler');
    expect(get(r.state, foe.uid).health).toBe(6);
    expect(get(r.state, carrier.uid).health).toBe(3);
    expect(get(r.state, r.uid).health).toBe(6);
    const t = bossBlank('mountain');
    hero(t, 0).health = 40;
    put(t, 0, 'rice_carrier', 'board').health = 2;
    expect(hero(cast(t, 'earthquake_stomp').state, 0).health).toBe(41);
  });
});

describe('Witch of the Red Moon', () => {
  const WITCH_SPELLS = [
    'spirit_bolt',
    'withering_curse',
    'hex',
    'blue_flame_storm',
    'mirror_of_souls',
  ];

  it('Fox Fire gives a Witch spell only for a kill', () => {
    const s = bossBlank('witch');
    const weak = put(s, 1, 'scout', 'board');
    const killed = power(s, weak.uid).state;
    expect(killed.players[0].hand).toHaveLength(1);
    expect(WITCH_SPELLS).toContain(get(killed, killed.players[0].hand[0] as number).cardId);
    expect(power(s, 1).state.players[0].hand).toHaveLength(0);
  });

  it('a random card is never a boss card for anyone else', () => {
    const pool = CARDS.filter((c) => c.collectible && c.type === 'spell' && !c.class && !c.boss);
    expect(pool.some((c) => WITCH_SPELLS.includes(c.id))).toBe(false);
    for (let seed = 1; seed < 12; seed++) {
      const s = classBlank('ninja', null, { seed });
      const r = cast(s, 'trap_master');
      const got = get(r.state, r.state.players[0].hand[0] as number).cardId ?? '';
      expect(DB[got]?.boss).toBeUndefined();
    }
  });

  it('Black Cat leaves a Witch spell the opponent cannot see', () => {
    const s = bossBlank('witch');
    const cat = put(s, 0, 'black_cat', 'board');
    const r = cast(s, 'spirit_bolt', cat.uid);
    const seen = (p: PlayerId) =>
      filterEventsFor(r.events, p).find((e) => e.type === 'CardGenerated');
    expect(seen(1)).toMatchObject({ cardId: null });
    expect(WITCH_SPELLS).toContain((seen(0) as { cardId: string }).cardId);
  });

  it('Withering Curse kills several minions in one death check', () => {
    const s = bossBlank('witch');
    const weak = [1, 2].map(() => put(s, 1, 'scout', 'board').uid);
    const big = put(s, 1, 'brute', 'board');
    const r = cast(s, 'withering_curse');
    expect(weak.map((u) => get(r.state, u).zone)).toEqual(['graveyard', 'graveyard']);
    const deaths = r.events.flatMap((e, i) => (e.type === 'MinionDied' ? [i] : []));
    expect((deaths[1] ?? 0) - (deaths[0] ?? 0)).toBe(1);
    expect(get(r.state, big.uid)).toMatchObject({ attack: 5, health: 6, maxHealth: 6 });
  });

  it('Hex makes a plain 1/1 of a minion and loses its Trap', () => {
    const s = bossBlank('witch');
    const m = put(s, 1, 'champion', 'board');
    const trap = trapOn(s, 'feint', m.uid, 1);
    const r = cast(s, 'hex', m.uid);
    expect(get(r.state, m.uid)).toMatchObject({
      cardId: 'paper_doll',
      attack: 1,
      health: 1,
      maxHealth: 1,
      keywords: [],
      trapUid: null,
    });
    expect(get(r.state, trap.uid).zone).toBe('graveyard');
    expect(types(r.events)).toContain('MinionTransformed');
  });

  it('Mirror of Souls takes the minion over without its Trap; it cannot attack yet', () => {
    const s = bossBlank('witch');
    const m = put(s, 1, 'brute', 'board');
    const trap = trapOn(s, 'feint', m.uid, 1);
    let t = cast(s, 'mirror_of_souls', m.uid).state;
    expect(t.players[0].board).toEqual([m.uid]);
    expect(t.players[1].board).toEqual([]);
    expect(get(t, trap.uid).zone).toBe('graveyard');
    expectError(t, { type: 'Attack', player: 0, attacker: m.uid, defender: 1 }, 'CANNOT_ATTACK');
    t = endTurn(endTurn(t, 0).state, 1).state;
    expect(
      act(t, { type: 'Attack', player: 0, attacker: m.uid, defender: 1 }).state.entities[1]?.health,
    ).toBe(24);
  });

  it('Mirror of Souls fails with a full board', () => {
    const s = bossBlank('witch');
    for (let i = 0; i < 7; i++) put(s, 0, 'recruit', 'board');
    const m = put(s, 1, 'brute', 'board');
    const r = cast(s, 'mirror_of_souls', m.uid);
    expect(get(r.state, m.uid).owner).toBe(1);
    expect(types(r.events)).not.toContain('ControlTaken');
  });

  it('Blue Flame Storm, Nine-Tailed Fox and Spell Damage', () => {
    const s = bossBlank('witch');
    put(s, 0, 'paper_familiar', 'board');
    const m = put(s, 1, 'colossus', 'board');
    expect(get(cast(s, 'blue_flame_storm').state, m.uid).health).toBe(4);
    const r = cast(s, 'nine_tailed_fox');
    expect(get(r.state, m.uid).health).toBe(7);
  });

  it('Lantern Spirit burns at the end of the turn', () => {
    const s = bossBlank('witch');
    put(s, 0, 'lantern_spirit', 'board');
    expect(hero(endTurn(s, 0).state, 1).health).toBe(29);
  });
});

it('a blank game has no boss', () => {
  expect(blank().players.map((p) => p.boss)).toEqual([null, null]);
});

import { rawClassDecks } from '@card-game/cards';
import { describe, expect, it } from 'vitest';
import { parseCardDefinitions, parseDeck, validateDeck } from '../src/card-data.ts';
import { createGame } from '../src/create-game.ts';
import { checkInvariants, checkTransition } from '../src/invariants.ts';
import { getLegalActions } from '../src/legal-actions.ts';
import { attachTrap } from '../src/mechanics.ts';
import { cloneState, hashState } from '../src/state.ts';
import type { ClassId, Entity, GameState, PlayerId } from '../src/types.ts';
import { filterEventsFor, getPlayerView } from '../src/view.ts';
import {
  act,
  CARDS,
  classBlank,
  CLASSES,
  DB,
  emptyDeck,
  expectError,
  get,
  hero,
  HERO_POWERS,
  put,
  STARTER,
  types,
  type Step,
} from './helpers.ts';

const tested = new Set<string>();
/** One test per class card; the last test checks that none is missing. */
const card = (id: string, fn: () => void) => {
  tested.add(id);
  it(`${id}`, fn);
};

const attack = (s: GameState, attacker: number, defender: number, player: PlayerId = 0): Step =>
  act(s, { type: 'Attack', player, attacker, defender });
const play = (s: GameState, e: Entity, o: { target?: number; target2?: number } = {}): Step =>
  act(s, {
    type: 'PlayCard',
    player: e.owner,
    uid: e.uid,
    ...(DB[e.cardId ?? '']?.type === 'minion' ? { position: s.players[e.owner].board.length } : {}),
    ...o,
  });
const endTurn = (s: GameState): Step => act(s, { type: 'EndTurn', player: s.activePlayer });
/** Skips to the same player's next turn. */
const round = (s: GameState): GameState => endTurn(endTurn(s).state).state;
/** Attaches a Trap of `player` to `host` (mutates; only for building positions). */
function trap(s: GameState, player: PlayerId, cardId: string, host: number): Entity {
  const t = put(s, player, cardId);
  attachTrap({ state: s, events: [] }, t, get(s, host));
  return t;
}
const filler = (s: GameState, player: PlayerId, n: number) => {
  for (let i = 0; i < n; i++) put(s, player, 'recruit');
};

describe('class data', () => {
  it('rejects class cards in other decks and neutral spells in class decks', () => {
    const ninja = rawClassDecks.ninja as { cards: string[] };
    expect(validateDeck(ninja.cards, DB, 'ninja')).toEqual([]);
    const list = [...STARTER.slice(0, 28), 'shadow_initiate', 'shadow_initiate'];
    expect(validateDeck(list, DB, 'ronin').join()).toContain('belongs to class "ninja"');
    expect(validateDeck(list, DB, null)[0]).toContain('belongs to class "ninja"');
    // Spells belong to a class; neutral ones are for classless decks only.
    expect(validateDeck(STARTER, DB, null)).toEqual([]);
    for (const c of CLASSES) {
      expect(validateDeck(STARTER, DB, c.id).join()).toContain('neutral spell "bolt"');
    }
  });

  it('loads three starter decks whose spells all belong to the class', () => {
    for (const id of ['ninja', 'ronin', 'archer'] as const) {
      const deck = parseDeck(rawClassDecks[id], DB);
      if (!deck.ok) throw new Error(deck.errors.join('\n'));
      expect(deck.value.class).toBe(id);
      const own = new Set(deck.value.cards.filter((c) => DB[c]?.class === id));
      expect(own.size).toBeGreaterThanOrEqual(8);
      for (const c of deck.value.cards) {
        if (DB[c]?.type !== 'minion') expect(DB[c]?.class, c).toBe(id);
      }
    }
  });

  it('every class card and hero power names its hit style', () => {
    for (const c of CARDS) if (c.class) expect(c.fx, c.id).toBeDefined();
    for (const p of HERO_POWERS) expect(p.fx, p.id).toBeDefined();
  });

  it('rejects invalid class data', () => {
    const base = {
      id: 'x',
      name: 'X',
      type: 'trap',
      cost: 1,
      keywords: [],
      text: '',
      effects: [
        { trigger: 'on_enemy_attack', action: { type: 'damage', amount: 1 }, target: 'attacker' },
      ],
      collectible: true,
      targeting: 'required',
      validTargets: 'friendly_character',
      trapTrigger: 'any_attack',
    };
    const errors = (over: object) => {
      const r = parseCardDefinitions([{ ...base, ...over }]);
      return r.ok ? '' : r.errors.join('\n');
    };
    expect(errors({})).toBe('');
    expect(errors({ class: 'mage' })).toContain('unknown class');
    expect(errors({ fx: 'laser' })).toContain('unknown fx style');
    expect(errors({ trapTrigger: undefined })).toContain('trapTrigger');
    expect(errors({ validTargets: 'enemy_minion' })).toContain('friendly_character');
    const minion = { ...base, type: 'minion', attack: 1, health: 1, effects: [] };
    expect(errors({ ...minion, targeting: 'none' })).toContain('trapTrigger is for traps only');
    expect(
      errors({
        ...minion,
        trapTrigger: undefined,
        validTargets: undefined,
        targeting: 'none',
        keywords: ['duel'],
      }),
    ).toContain('duel needs optional targeting');
    expect(
      errors({
        ...minion,
        trapTrigger: undefined,
        validTargets: undefined,
        targeting: 'none',
        keywords: ['ranged', 'rush'],
      }),
    ).toContain('never have rush');
  });

  it('createGame sets up classes and rejects unknown ones', () => {
    const decks = (['ninja', 'archer'] as const).map((c) => {
      const d = parseDeck(rawClassDecks[c], DB);
      if (!d.ok) throw new Error('deck');
      return d.value.cards;
    }) as [string[], string[]];
    const options = {
      seed: 1,
      decks,
      cards: CARDS,
      classDefinitions: CLASSES,
      heroPowers: HERO_POWERS,
    };
    const r = createGame({ ...options, classes: ['ninja', 'archer'] });
    if (!r.ok) throw new Error(r.errors.join('\n'));
    expect(r.state.players.map((p) => p.heroPowerId)).toEqual(['vanish', 'long_shot']);
    expect(createGame({ ...options, classes: ['archer', 'ninja'] }).ok).toBe(false);
    expect(createGame({ seed: 1, decks, cards: CARDS, classes: ['ninja', 'archer'] }).ok).toBe(
      false,
    );
    // GameStarted names both classes.
    let s = act(r.state, { type: 'Mulligan', player: 0, uids: [] });
    s = act(s.state, { type: 'Mulligan', player: 1, uids: [] });
    expect(s.events.find((e) => e.type === 'GameStarted')).toMatchObject({
      classes: ['ninja', 'archer'],
    });
  });

  it('class state changes the hash, classless defaults do not', () => {
    const s = classBlank(null, null);
    const h = hashState(s);
    s.players[0].class = 'ninja';
    expect(hashState(s)).not.toBe(h);
    s.players[0].class = null;
    hero(s, 0).reloading = true;
    expect(hashState(s)).not.toBe(h);
  });
});

describe('Ninja hero power: Vanish', () => {
  const vanish = (s: GameState, target: number) => act(s, { type: 'HeroPower', player: 0, target });

  it('gives Stealth until the start of the next own turn', () => {
    const s = classBlank('ninja', 'ronin');
    const m = put(s, 0, 'raider', 'board');
    const r = vanish(s, m.uid);
    expect(get(r.state, m.uid).keywords).toContain('stealth');
    expect(r.events.find((e) => e.type === 'HeroPowerUsed')).toMatchObject({ powerId: 'vanish' });
    const foe = endTurn(r.state).state;
    expect(get(foe, m.uid).keywords).toContain('stealth');
    const back = endTurn(foe);
    expect(get(back.state, m.uid).keywords).not.toContain('stealth');
    // Expires before spirit and draw (13-classes.md §4.2).
    const order = types(back.events);
    expect(order.indexOf('KeywordChanged')).toBeLessThan(order.indexOf('SpiritChanged'));
  });

  it('an attack removes it and it does not come back', () => {
    const s = classBlank('ninja', 'ronin');
    const m = put(s, 0, 'raider', 'board');
    const r = attack(vanish(s, m.uid).state, m.uid, hero(s, 1).uid);
    expect(get(r.state, m.uid).keywords).not.toContain('stealth');
    expect(get(r.state, m.uid).tempKeywords).toEqual([]);
  });

  it('does not expire permanent Stealth', () => {
    const s = classBlank('ninja', 'ronin');
    const m = put(s, 0, 'shadow_initiate', 'board');
    expect(get(round(vanish(s, m.uid).state), m.uid).keywords).toContain('stealth');
  });

  it('cannot choose the hero on two own turns in a row; a minion can be chosen every turn', () => {
    const s = classBlank('ninja', 'ronin');
    const h = hero(s, 0).uid;
    const m = put(s, 0, 'raider', 'board');
    let t = round(vanish(s, h).state);
    t.players[0].spirit = 10;
    expectError(t, { type: 'HeroPower', player: 0, target: h }, 'INVALID_TARGET');
    expect(checkTransition(t, { type: 'HeroPower', player: 0, target: h }, [])).toHaveLength(1);
    t = round(vanish(t, m.uid).state);
    t.players[0].spirit = 10;
    expect(get(vanish(t, h).state, h).keywords).toContain('stealth');
    const again = round(vanish(t, m.uid).state);
    again.players[0].spirit = 10;
    vanish(again, m.uid);
  });

  it('only friendly characters', () => {
    const s = classBlank('ninja', 'ronin');
    expectError(s, { type: 'HeroPower', player: 0, target: hero(s, 1).uid }, 'INVALID_TARGET');
    expectError(s, { type: 'HeroPower', player: 0 }, 'TARGET_REQUIRED');
  });

  it('a stealthed hero cannot be attacked or targeted, but area and random effects hit it', () => {
    const s = classBlank('ronin', 'ninja');
    const h = hero(s, 1);
    h.keywords = ['stealth'];
    const m = put(s, 0, 'raider', 'board');
    const bolt = put(s, 0, 'bolt');
    expectError(
      s,
      { type: 'Attack', player: 0, attacker: m.uid, defender: h.uid },
      'INVALID_TARGET',
    );
    expectError(s, { type: 'PlayCard', player: 0, uid: bolt.uid, target: h.uid }, 'INVALID_TARGET');
    expectError(s, { type: 'HeroPower', player: 0, target: h.uid }, 'INVALID_TARGET');
    const star = put(s, 0, 'ninja_star');
    expect(hero(play(s, star).state, 1).health).toBe(29);
  });
});

describe('Ronin hero power: Katana Strike', () => {
  const strike = (s: GameState, target: number) => act(s, { type: 'HeroPower', player: 0, target });

  it('deals 2 to the hero and 1 to a minion, which strikes back', () => {
    const s = classBlank('ronin', 'ninja');
    expect(hero(strike(s, hero(s, 1).uid).state, 1).health).toBe(28);
    const m = put(s, 1, 'raider', 'board');
    const r = strike(s, m.uid);
    expect(get(r.state, m.uid).health).toBe(1);
    expect(hero(r.state, 0).health).toBe(27);
    expect(types(r.events)).toContain('AttackDeclared');
  });

  it('is not struck back by a minion it kills', () => {
    const s = classBlank('ronin', 'ninja');
    const m = put(s, 1, 'charger', 'board'); // 3/1
    const r = strike(s, m.uid);
    expect(get(r.state, m.uid).zone).toBe('graveyard');
    expect(hero(r.state, 0).health).toBe(30);
  });

  it('is struck back by a 1-health minion that Omamori saves', () => {
    const s = classBlank('ronin', 'ninja');
    const m = put(s, 1, 'shieldling', 'board'); // 1/1 Omamori
    const r = strike(s, m.uid);
    expect(get(r.state, m.uid).zone).toBe('board');
    expect(hero(r.state, 0).health).toBe(29);
  });

  it('obeys Guard and Stealth, and needs a hero that is not Frozen', () => {
    const s = classBlank('ronin', 'ninja');
    const guard = put(s, 1, 'sentry', 'board');
    const hidden = put(s, 1, 'shade', 'board');
    const power = (target: number) => ({ type: 'HeroPower', player: 0, target });
    expectError(s, power(hero(s, 1).uid), 'MUST_ATTACK_GUARD');
    expectError(s, power(hidden.uid), 'INVALID_TARGET');
    expectError(s, power(hero(s, 0).uid), 'INVALID_TARGET');
    strike(s, guard.uid);
    hero(s, 0).frozen = true;
    expectError(s, power(guard.uid), 'CANNOT_ATTACK');
    expect(getLegalActions(s, 0).some((a) => a.type === 'HeroPower')).toBe(false);
  });

  it('Omamori absorbs it; Spell Damage does not apply', () => {
    const s = classBlank('ronin', 'ninja');
    put(s, 0, 'adept', 'board');
    const m = put(s, 1, 'shieldling', 'board');
    const r = strike(s, m.uid);
    expect(get(r.state, m.uid).health).toBe(1);
    expect(hero(strike(s, hero(s, 1).uid).state, 1).health).toBe(28);
  });

  it('triggers Traps: Caltrops hits the hero, Shoulder Throw does not trigger', () => {
    const s = classBlank('ronin', 'ninja');
    const h = hero(s, 1).uid;
    trap(s, 1, 'caltrops', h);
    const r = strike(s, h);
    expect(hero(r.state, 0).health).toBe(26);
    expect(hero(r.state, 1).health).toBe(28);

    const t = classBlank('ronin', 'ninja');
    trap(t, 1, 'shoulder_throw', h);
    const u = strike(t, h);
    expect(hero(u.state, 1).health).toBe(28);
    expect(u.state.players[1].traps).toHaveLength(1);
  });

  it('Caltrops can kill the Ronin hero and cancels the strike', () => {
    const s = classBlank('ronin', 'ninja');
    hero(s, 0).health = 3;
    hero(s, 1).health = 1;
    trap(s, 1, 'caltrops', hero(s, 1).uid);
    const r = strike(s, hero(s, 1).uid);
    expect(r.state.result).toEqual({ status: 'win', winner: 1 });
  });

  it('Feint redirects it to a minion of the Ronin for 1 damage, and that minion strikes back', () => {
    const s = classBlank('ronin', 'ninja');
    const own = put(s, 0, 'bulwark', 'board'); // 3/5
    trap(s, 1, 'feint', hero(s, 1).uid);
    const r = strike(s, hero(s, 1).uid);
    expect(get(r.state, own.uid).health).toBe(4);
    expect(hero(r.state, 0).health).toBe(27);
    expect(hero(r.state, 1).health).toBe(30);
    expect(r.events.find((e) => e.type === 'AttackRedirected')).toMatchObject({
      newDefender: own.uid,
    });
  });
});

describe('Archer hero power: Long Shot', () => {
  it('hits the enemy hero for 2 without a target, ignoring Guard, Traps and Spell Damage', () => {
    const s = classBlank('archer', 'ninja');
    put(s, 1, 'sentry', 'board');
    put(s, 0, 'adept', 'board');
    trap(s, 1, 'caltrops', hero(s, 1).uid);
    const r = act(s, { type: 'HeroPower', player: 0 });
    expect(hero(r.state, 1).health).toBe(28);
    expect(types(r.events)).not.toContain('TrapTriggered');
    expectError(s, { type: 'HeroPower', player: 0, target: hero(s, 1).uid }, 'INVALID_TARGET');
  });

  it('is illegal while the enemy hero has Stealth', () => {
    const s = classBlank('archer', 'ninja');
    hero(s, 1).keywords = ['stealth'];
    expectError(s, { type: 'HeroPower', player: 0 }, 'INVALID_TARGET');
    expect(getLegalActions(s, 0).some((a) => a.type === 'HeroPower')).toBe(false);
  });
});

describe('Traps', () => {
  it('attach face-down; the identity never reaches the opponent', () => {
    const s = classBlank('ninja', 'ronin');
    const t = put(s, 0, 'caltrops');
    const r = play(s, t, { target: hero(s, 0).uid });
    expect(types(r.events)).toEqual(['SpiritChanged', 'CardPlayed', 'TrapAttached']);
    expect(hero(r.state, 0).trapUid).toBe(t.uid);
    expect(JSON.stringify(filterEventsFor(r.events, 1))).not.toContain('caltrops');
    expect(JSON.stringify(filterEventsFor(r.events, 0))).toContain('caltrops');
    const theirs = getPlayerView(r.state, 1);
    expect(theirs.players[0].traps).toHaveLength(1);
    expect(theirs.players[0].traps[0]?.cardId).toBeNull();
    expect(JSON.stringify(theirs)).not.toContain('caltrops');
    expect(getPlayerView(r.state, 0).players[0].traps[0]?.cardId).toBe('caltrops');
    expect(checkInvariants(r.state)).toEqual([]);
  });

  it('1 Trap per character and 3 per player', () => {
    const s = classBlank('ninja', 'ronin');
    const h = hero(s, 0).uid;
    const [a, b, c] = [1, 2, 3].map(() => put(s, 0, 'recruit', 'board')) as [
      Entity,
      Entity,
      Entity,
    ];
    trap(s, 0, 'caltrops', h);
    const extra = put(s, 0, 'feint');
    expectError(s, { type: 'PlayCard', player: 0, uid: extra.uid, target: h }, 'INVALID_TARGET');
    trap(s, 0, 'caltrops', a.uid);
    trap(s, 0, 'caltrops', b.uid);
    expectError(s, { type: 'PlayCard', player: 0, uid: extra.uid, target: c.uid }, 'TRAP_LIMIT');
    expect(getLegalActions(s, 0).some((x) => x.type === 'PlayCard')).toBe(false);
  });

  it('a Trap cannot go on an enemy or on the board', () => {
    const s = classBlank('ninja', 'ronin');
    const t = put(s, 0, 'caltrops');
    const action = { type: 'PlayCard', player: 0, uid: t.uid };
    expectError(s, { ...action, target: hero(s, 1).uid }, 'INVALID_TARGET');
    expectError(s, { ...action, target: hero(s, 0).uid, position: 0 }, 'INVALID_POSITION');
    expectError(s, action, 'TARGET_REQUIRED');
  });

  it.each(['killed', 'silenced', 'returned'])('is destroyed unseen when its host is %s', (how) => {
    const s = classBlank('ronin', 'ninja');
    const host = put(s, 1, 'recruit', 'board');
    const t = trap(s, 1, 'feint', host.uid);
    let r: Step;
    if (how === 'killed') r = play(s, put(s, 0, 'bolt'), { target: host.uid });
    else if (how === 'silenced') r = play(s, put(s, 0, 'hush'), { target: host.uid });
    else {
      s.cards = {
        ...s.cards,
        test_return: {
          ...(DB['bolt'] as NonNullable<(typeof DB)[string]>),
          id: 'test_return',
          effects: [{ trigger: 'on_cast', action: { type: 'return_to_hand' }, target: 'chosen' }],
        },
      };
      r = act(s, {
        type: 'PlayCard',
        player: 0,
        uid: put(s, 0, 'test_return').uid,
        target: host.uid,
      });
    }
    expect(types(r.events)).toContain('TrapDestroyed');
    expect(types(r.events)).not.toContain('TrapTriggered');
    expect(get(r.state, t.uid).zone).toBe('graveyard');
    expect(JSON.stringify(filterEventsFor(r.events, 0))).not.toContain('feint');
    expect(JSON.stringify(getPlayerView(r.state, 0))).not.toContain('feint');
    // Stays hidden for the rest of the game.
    expect(JSON.stringify(getPlayerView(round(r.state), 0))).not.toContain('feint');
    expect(checkInvariants(r.state)).toEqual([]);
  });

  it('is public once triggered', () => {
    const s = classBlank('ronin', 'ninja');
    const m = put(s, 0, 'bulwark', 'board');
    const t = trap(s, 1, 'caltrops', hero(s, 1).uid);
    const r = attack(s, m.uid, hero(s, 1).uid);
    expect(filterEventsFor(r.events, 0).find((e) => e.type === 'TrapTriggered')).toMatchObject({
      cardId: 'caltrops',
      attacker: m.uid,
    });
    const grave = getPlayerView(r.state, 0).players[1].graveyard;
    expect(grave.find((e) => e.uid === t.uid)?.cardId).toBe('caltrops');
  });
});

describe('Ninja cards', () => {
  card('shadow_initiate', () => {
    const s = classBlank('ninja', 'ronin');
    const r = play(s, put(s, 0, 'shadow_initiate'));
    const m = get(r.state, r.state.players[0].board[0] as number);
    expect([m.attack, m.health, m.keywords]).toEqual([2, 1, ['stealth']]);
  });
  card('kunai_runner', () => {
    const s = classBlank('ninja', 'ronin');
    const m = put(s, 0, 'kunai_runner', 'board');
    const foe = put(s, 1, 'raider', 'board');
    const r = attack(s, m.uid, foe.uid);
    const hand = r.state.players[0].hand.map((u) => get(r.state, u).cardId);
    expect(hand).toEqual(['ninja_star']);
    // A full hand gets nothing.
    filler(s, 0, 10);
    expect(attack(s, m.uid, foe.uid).state.players[0].hand).toHaveLength(10);
  });
  card('smoke_sentinel', () => {
    const s = classBlank('ninja', 'ronin');
    const m = put(s, 0, 'smoke_sentinel', 'board');
    const other = put(s, 0, 'recruit', 'board');
    const foe = put(s, 1, 'brute', 'board');
    const r = attack(s, m.uid, foe.uid);
    expect(get(r.state, other.uid).keywords).toEqual(['stealth']);
    expect(get(round(r.state), other.uid).keywords).toEqual([]);
  });
  card('venomblade', () => {
    const s = classBlank('ninja', 'ronin');
    const m = put(s, 0, 'venomblade', 'board');
    const foe = put(s, 1, 'colossus', 'board');
    const r = attack(s, m.uid, foe.uid);
    expect(get(r.state, foe.uid).zone).toBe('graveyard');
  });
  card('trap_master', () => {
    const seen = new Set<string | null>();
    for (let seed = 1; seed <= 20; seed++) {
      const s = classBlank('ninja', 'ronin', { seed });
      const r = play(s, put(s, 0, 'trap_master'));
      const uid = r.state.players[0].hand[0] as number;
      seen.add(get(r.state, uid).cardId);
      const e = filterEventsFor(r.events, 1).find((x) => x.type === 'CardGenerated');
      expect(e).toMatchObject({ cardId: null });
    }
    expect([...seen].sort()).toEqual(['caltrops', 'feint', 'shoulder_throw']);
  });
  card('shinobi_elite', () => {
    const s = classBlank('ninja', 'ronin');
    const a = put(s, 0, 'recruit', 'board');
    const elite = put(s, 0, 'shinobi_elite');
    const r = play(s, elite);
    expect(get(r.state, a.uid).keywords).toEqual(['stealth']);
    expect(get(r.state, elite.uid).keywords).toEqual(['rush']);
  });
  card('ninja_star', () => {
    const s = classBlank('ninja', 'ronin');
    const m = put(s, 1, 'bulwark', 'board');
    const r = play(s, put(s, 0, 'ninja_star'));
    expect(get(r.state, m.uid).health).toBe(4);
    expect(hero(r.state, 1).health).toBe(29);
    for (let seed = 1; seed < 20; seed++) {
      const t = classBlank('ninja', 'ronin', { seed });
      for (let i = 0; i < 3; i++) put(t, 1, 'bulwark', 'board');
      const hit = play(t, put(t, 0, 'ninja_star')).events.flatMap((e) =>
        e.type === 'DamageDealt' ? [e.target] : [],
      );
      expect(new Set(hit).size).toBe(2);
    }
  });
  card('smoke_bomb', () => {
    const s = classBlank('ninja', 'ronin');
    const m = put(s, 0, 'recruit', 'board');
    const r = play(s, put(s, 0, 'smoke_bomb'));
    expect(hero(r.state, 0).keywords).toEqual(['stealth']);
    expect(get(r.state, m.uid).keywords).toEqual(['stealth']);
    const later = round(r.state);
    expect(hero(later, 0).keywords).toEqual([]);
    // Smoke Bomb is not Vanish: the hero limit does not apply.
    expect(later.players[0].lastHeroVanishTurn).toBeNull();
  });
  card('venom_coat', () => {
    const s = classBlank('ninja', 'ronin');
    const m = put(s, 0, 'recruit', 'board');
    const r = play(s, put(s, 0, 'venom_coat'), { target: m.uid });
    expect(get(r.state, m.uid)).toMatchObject({ attack: 2, health: 2, keywords: ['poisonous'] });
  });
  card('caltrops', () => {
    const s = classBlank('ronin', 'ninja');
    const h = hero(s, 1).uid;
    // Dies: attack cancelled.
    const weak = put(s, 0, 'raider', 'board');
    trap(s, 1, 'caltrops', h);
    const r = attack(s, weak.uid, h);
    expect(get(r.state, weak.uid).zone).toBe('graveyard');
    expect(hero(r.state, 1).health).toBe(30);
    expect(r.events.find((e) => e.type === 'AttackCancelled')).toMatchObject({
      reason: 'attacker_died',
    });
    // Survives: the attack continues.
    const strong = put(s, 0, 'brute', 'board');
    const q = attack(s, strong.uid, h);
    expect(get(q.state, strong.uid).health).toBe(3);
    expect(hero(q.state, 1).health).toBe(24);
    // Omamori absorbs the 4 damage.
    const shield = put(s, 0, 'shieldling', 'board');
    const u = attack(s, shield.uid, h);
    expect(get(u.state, shield.uid).health).toBe(1);
    expect(hero(u.state, 1).health).toBe(29);
    // Spell Damage does not apply to Traps.
    put(s, 1, 'adept', 'board');
    expect(get(attack(s, strong.uid, h).state, strong.uid).health).toBe(3);
  });
  card('feint', () => {
    const s = classBlank('ronin', 'ninja');
    const h = hero(s, 1).uid;
    const m = put(s, 0, 'raider', 'board');
    const t = trap(s, 1, 'feint', h);
    const r = attack(s, m.uid, h);
    // The only other character on that side is the attacker's own hero.
    expect(hero(r.state, 0).health).toBe(27);
    expect(hero(r.state, 1).health).toBe(30);
    expect(get(r.state, m.uid).attacksThisTurn).toBe(1);
    expect(get(r.state, t.uid).zone).toBe('graveyard');
    // No valid new target: it does not trigger and stays attached.
    hero(s, 0).keywords = ['stealth'];
    const q = attack(s, m.uid, h);
    expect(hero(q.state, 1).health).toBe(27);
    expect(get(q.state, t.uid).zone).toBe('trap');
    expect(types(q.events)).not.toContain('TrapTriggered');
    // A minion as the new target fights back.
    const other = put(s, 0, 'bulwark', 'board');
    const u = attack(s, m.uid, h);
    expect(get(u.state, other.uid).health).toBe(2);
    expect(get(u.state, m.uid).zone).toBe('graveyard');
  });
  card('shoulder_throw', () => {
    const s = classBlank('ronin', 'ninja');
    const h = hero(s, 1).uid;
    const m = put(s, 0, 'raider', 'board');
    const buffed = play(s, put(s, 0, 'empower'), { target: m.uid }).state;
    get(buffed, m.uid).health = 2;
    trap(buffed, 1, 'shoulder_throw', h);
    const r = attack(buffed, m.uid, h);
    expect(hero(r.state, 1).health).toBe(30);
    expect(r.state.players[0].hand).toContain(m.uid);
    expect(get(r.state, m.uid)).toMatchObject({
      attack: 3,
      health: 2,
      maxHealth: 2,
      enchantments: [],
      zone: 'hand',
    });
    expect(types(r.events)).toEqual([
      'AttackDeclared',
      'TrapTriggered',
      'MinionReturnedToHand',
      'AttackCancelled',
    ]);
    expect(checkInvariants(r.state)).toEqual([]);
    // It can be played again.
    const again = play({ ...r.state }, get(r.state, m.uid));
    expect(get(again.state, m.uid).zone).toBe('board');
    // Full hand: destroyed, with its Last Breath.
    const t = classBlank('ronin', 'ninja');
    const k = put(t, 0, 'martyr', 'board');
    filler(t, 0, 10);
    trap(t, 1, 'shoulder_throw', h);
    const u = attack(t, k.uid, h);
    expect(get(u.state, k.uid).zone).toBe('graveyard');
    expect(u.state.players[0].board).toHaveLength(1);
  });
  it('a thrown host loses its own Trap (Ninja mirror)', () => {
    const s = classBlank('ninja', 'ninja');
    const m = put(s, 0, 'raider', 'board');
    const mine = trap(s, 0, 'caltrops', m.uid);
    trap(s, 1, 'shoulder_throw', hero(s, 1).uid);
    const r = attack(s, m.uid, hero(s, 1).uid);
    expect(get(r.state, mine.uid).zone).toBe('graveyard');
    expect(get(r.state, m.uid).trapUid).toBeNull();
  });
});

describe('Duel and Victory', () => {
  it('is optional and never blocks playing the minion', () => {
    const s = classBlank('ronin', 'ninja');
    put(s, 1, 'raider', 'board');
    const d = put(s, 0, 'ronin_duelist');
    const r = play(s, d);
    expect(types(r.events)).not.toContain('FightStarted');
    const empty = classBlank('ronin', 'ninja');
    expect(play(empty, put(empty, 0, 'kensei')).state.players[0].board).toHaveLength(1);
  });

  it('ignores Guard and Traps and uses no attack', () => {
    const s = classBlank('ronin', 'ninja');
    put(s, 1, 'sentry', 'board');
    const foe = put(s, 1, 'recruit', 'board');
    trap(s, 1, 'caltrops', foe.uid);
    const d = put(s, 0, 'blade_challenger');
    const r = play(s, d, { target: foe.uid });
    expect(types(r.events)).not.toContain('TrapTriggered');
    expect(get(r.state, foe.uid).zone).toBe('graveyard');
    expect(get(r.state, d.uid).attacksThisTurn).toBe(0);
  });

  it('cannot choose a Stealth minion, and Omamori and Poisonous apply', () => {
    const s = classBlank('ronin', 'ninja');
    const hidden = put(s, 1, 'shade', 'board');
    const d = put(s, 0, 'kensei');
    expectError(
      s,
      { type: 'PlayCard', player: 0, uid: d.uid, position: 0, target: hidden.uid },
      'INVALID_TARGET',
    );
    const shield = put(s, 1, 'shieldling', 'board');
    const r = play(s, d, { target: shield.uid });
    expect(get(r.state, shield.uid).zone).toBe('board');
    expect(types(r.events)).not.toContain('VictoryTriggered');
    const viper = put(s, 1, 'viper', 'board');
    const q = play(s, d, { target: viper.uid });
    expect(get(q.state, d.uid).zone).toBe('graveyard');
    expect(get(q.state, viper.uid).zone).toBe('graveyard');
    expect(types(q.events)).not.toContain('VictoryTriggered');
  });
});

describe('Ronin cards', () => {
  card('sword_pupil', () => {
    const s = classBlank('ronin', 'ninja');
    const foe = put(s, 1, 'scout', 'board'); // 2/1
    const m = put(s, 0, 'sword_pupil');
    const r = play(s, m, { target: foe.uid });
    expect(get(r.state, foe.uid).zone).toBe('graveyard');
    expect(get(r.state, m.uid).zone).toBe('graveyard');
  });
  card('ronin_duelist', () => {
    const s = classBlank('ronin', 'ninja');
    const foe = put(s, 1, 'recruit', 'board');
    const m = put(s, 0, 'ronin_duelist');
    const r = play(s, m, { target: foe.uid });
    expect(get(r.state, m.uid).health).toBe(1);
    expect(r.events.find((e) => e.type === 'FightStarted')).toMatchObject({ a: m.uid, b: foe.uid });
  });
  card('iron_retainer', () => {
    expect(DB['iron_retainer']).toMatchObject({ attack: 2, health: 4, keywords: ['guard'] });
  });
  card('blade_challenger', () => {
    const s = classBlank('ronin', 'ninja');
    const foe = put(s, 1, 'recruit', 'board');
    const m = put(s, 0, 'blade_challenger');
    const r = play(s, m, { target: foe.uid });
    expect(get(r.state, m.uid)).toMatchObject({ attack: 4, health: 2, maxHealth: 3 });
  });
  card('masterless_samurai', () => {
    const s = classBlank('ronin', 'ninja');
    const foe = put(s, 1, 'recruit', 'board');
    const m = put(s, 0, 'masterless_samurai');
    expect(get(attack(play(s, m).state, m.uid, foe.uid).state, foe.uid).zone).toBe('graveyard');
  });
  card('honor_guard', () => {
    expect(DB['honor_guard']).toMatchObject({ attack: 4, health: 6, keywords: ['guard'] });
  });
  card('kensei', () => {
    const s = classBlank('ronin', 'ninja');
    const foe = put(s, 1, 'recruit', 'board');
    const r = play(s, put(s, 0, 'kensei'), { target: foe.uid });
    expect(types(r.events)).toContain('VictoryTriggered');
    expect(r.state.players[0].hand).toHaveLength(1);
  });
  card('slash', () => {
    const s = classBlank('ronin', 'ninja');
    const [a, b, c, d] = [1, 2, 3, 4].map(() => put(s, 1, 'bulwark', 'board')) as Entity[];
    const r = play(s, put(s, 0, 'slash'), { target: (b as Entity).uid });
    expect([a, b, c, d].map((e) => get(r.state, (e as Entity).uid).health)).toEqual([4, 2, 4, 5]);
    // Killing the target still hits its neighbours.
    const t = classBlank('ronin', 'ninja');
    const x = put(t, 1, 'recruit', 'board');
    const y = put(t, 1, 'bulwark', 'board');
    const q = play(t, put(t, 0, 'slash'), { target: x.uid });
    expect(get(q.state, y.uid).health).toBe(4);
  });
  card('swallow_cut', () => {
    const s = classBlank('ronin', 'ninja');
    const champ = put(s, 1, 'champion', 'board'); // 4/4 Omamori
    const r = play(s, put(s, 0, 'swallow_cut'), { target: champ.uid });
    expect(get(r.state, champ.uid).health).toBe(2);
    put(s, 0, 'adept', 'board');
    const big = put(s, 1, 'colossus', 'board');
    expect(get(play(s, put(s, 0, 'swallow_cut'), { target: big.uid }).state, big.uid).health).toBe(
      2,
    );
    // Dies to the first cut: the second fizzles.
    const small = put(s, 1, 'recruit', 'board');
    const q = play(s, put(s, 0, 'swallow_cut'), { target: small.uid });
    expect(q.events.filter((e) => e.type === 'DamageDealt')).toHaveLength(1);
  });
  card('reversal', () => {
    const s = classBlank('ronin', 'ninja');
    const m = put(s, 0, 'raider', 'board');
    const viper = put(s, 1, 'viper', 'board');
    const r = play(s, put(s, 0, 'reversal'), { target: m.uid });
    expect(get(r.state, m.uid).attack).toBe(5);
    const q = attack(r.state, m.uid, viper.uid);
    expect(get(q.state, m.uid)).toMatchObject({ zone: 'board', health: 2 });
    const later = endTurn(q.state).state;
    expect(get(later, m.uid)).toMatchObject({ attack: 3, noDamageWhileAttacking: false });
    expect(get(later, m.uid).enchantments).toEqual([]);
    // Also protects from Caltrops, which only hurts while it attacks.
    trap(r.state, 1, 'caltrops', hero(s, 1).uid);
    expect(get(attack(r.state, m.uid, hero(s, 1).uid).state, m.uid).health).toBe(2);
  });
  card('challenge', () => {
    const s = classBlank('ronin', 'ninja');
    const mine = put(s, 0, 'bulwark', 'board', { ready: false }); // 3/5 Guard
    const guard = put(s, 0, 'sentry', 'board');
    const other = put(s, 1, 'raider', 'board'); // 3/2
    const c = put(s, 0, 'challenge');
    put(s, 1, 'sentry', 'board');
    const r = play(s, c, { target: mine.uid, target2: other.uid });
    // No damage now: that is Duel.
    expect(types(r.events)).not.toContain('FightStarted');
    expect(get(r.state, other.uid)).toMatchObject({ health: 2, challengedBy: mine.uid });
    expect(get(r.state, mine.uid)).toMatchObject({ attack: 4, health: 7 });
    expect(r.events.find((e) => e.type === 'ChallengeChanged')).toMatchObject({
      uid: other.uid,
      challenger: mine.uid,
    });
    // On the enemy turn it may only attack the challenger.
    const enemyTurn = endTurn(r.state);
    const options = getLegalActions(enemyTurn.state, 1).flatMap((x) =>
      x.type === 'Attack' && x.attacker === other.uid ? [x.defender] : [],
    );
    expect(options).toEqual([mine.uid]);
    expectError(
      enemyTurn.state,
      { type: 'Attack', player: 1, attacker: other.uid, defender: guard.uid },
      'INVALID_TARGET',
    );
    // Over at the start of the challenger's next turn.
    const later = endTurn(enemyTurn.state);
    expect(get(later.state, other.uid).challengedBy).toBeNull();
    const a = { type: 'PlayCard', player: 0, uid: c.uid };
    expectError(s, { ...a, target: mine.uid }, 'TARGET_REQUIRED');
    expectError(s, { ...a, target: other.uid, target2: mine.uid }, 'INVALID_TARGET');
    expectError(s, { ...a, target2: other.uid }, 'TARGET_REQUIRED');
    expectError(s, { ...a, target: mine.uid, target2: hero(s, 1).uid }, 'INVALID_TARGET');
    expect(
      getLegalActions(s, 0).filter((x) => x.type === 'PlayCard' && x.uid === c.uid),
    ).toHaveLength(4);
    // target2 is only for cards that use it.
    const bolt = put(s, 0, 'bolt');
    expectError(
      s,
      { type: 'PlayCard', player: 0, uid: bolt.uid, target: other.uid, target2: other.uid },
      'INVALID_TARGET',
    );
  });

  it('Challenge goes past Guard and Stealth blocks it', () => {
    const s = classBlank('ronin', 'ninja');
    const mine = put(s, 0, 'brute', 'board');
    put(s, 0, 'sentry', 'board');
    const foe = put(s, 1, 'raider', 'board');
    const r = play(s, put(s, 0, 'challenge'), { target: mine.uid, target2: foe.uid });
    const turn = endTurn(r.state).state;
    const attacks = () =>
      getLegalActions(turn, 1).flatMap((x) =>
        x.type === 'Attack' && x.attacker === foe.uid ? [x.defender] : [],
      );
    expect(attacks()).toEqual([mine.uid]);
    get(turn, mine.uid).keywords.push('stealth');
    expect(attacks()).toEqual([]);
  });

  it('Challenge ends when the challenger leaves the board or the challenged is silenced', () => {
    const s = classBlank('ronin', 'ninja');
    const mine = put(s, 0, 'raider', 'board');
    const foe = put(s, 1, 'raider', 'board');
    const r = play(s, put(s, 0, 'challenge'), { target: mine.uid, target2: foe.uid });
    const purge = put(r.state, 0, 'purge');
    const gone = play(r.state, purge, { target: mine.uid });
    expect(get(gone.state, foe.uid).challengedBy).toBeNull();
    const hush = put(r.state, 0, 'hush');
    const quiet = play(r.state, hush, { target: foe.uid });
    expect(get(quiet.state, foe.uid).challengedBy).toBeNull();
  });
});

describe('Archer cards', () => {
  const ranged = (id: string, stats: [number, number], keywords: string[]) =>
    card(id, () => {
      const s = classBlank('archer', 'ronin');
      const m = put(s, 0, id, 'board');
      expect([m.attack, m.health, m.keywords]).toEqual([...stats, keywords]);
      const foe = put(s, 1, 'bulwark', 'board');
      const r = attack(s, m.uid, foe.uid);
      // Ranged: the defender does not strike back.
      expect(get(r.state, m.uid).health).toBe(stats[1]);
      expect(get(r.state, m.uid).reloading).toBe(true);
    });
  ranged('apprentice_archer', [1, 2], ['ranged']);
  ranged('bowman', [2, 3], ['ranged']);
  ranged('longbowman', [3, 3], ['ranged']);
  ranged('volley_archer', [2, 5], ['ranged', 'volley']);
  ranged('master_bowman', [4, 7], ['ranged', 'volley']);

  it('Reload skips exactly one owner turn', () => {
    const s = classBlank('archer', 'ronin');
    const m = put(s, 0, 'bowman', 'board');
    const h = hero(s, 1).uid;
    let t = attack(s, m.uid, h).state;
    const a = { type: 'Attack', player: 0, attacker: m.uid, defender: h } as const;
    t = round(t);
    expectError(t, a, 'CANNOT_ATTACK');
    expect(getLegalActions(t, 0).some((x) => x.type === 'Attack')).toBe(false);
    const end = endTurn(t);
    expect(types(end.events)).toContain('ReloadChanged');
    t = endTurn(end.state).state;
    expect(get(attack(t, m.uid, h).state, m.uid).reloading).toBe(true);
  });

  it('Reload and Freeze are independent', () => {
    const s = classBlank('archer', 'ronin');
    const m = put(s, 0, 'bowman', 'board');
    let t = attack(s, m.uid, hero(s, 1).uid).state;
    get(t, m.uid).frozen = true;
    t = round(t);
    expect(get(t, m.uid)).toMatchObject({ reloading: true, frozen: true });
    t = round(t);
    expect(get(t, m.uid)).toMatchObject({ reloading: false, frozen: false });
  });

  it('a Ranged defender strikes back against a melee attacker, and Silence ends the reload', () => {
    const s = classBlank('ronin', 'archer');
    const foe = put(s, 1, 'bowman', 'board');
    const m = put(s, 0, 'bulwark', 'board');
    expect(get(attack(s, m.uid, foe.uid).state, m.uid).health).toBe(3);
    foe.reloading = true;
    const r = play(s, put(s, 0, 'hush'), { target: foe.uid });
    expect(get(r.state, foe.uid).reloading).toBe(false);
  });

  it('a Ranged attack still triggers Traps and reloads after a Feint', () => {
    const s = classBlank('archer', 'ninja');
    const m = put(s, 0, 'bowman', 'board');
    trap(s, 1, 'feint', hero(s, 1).uid);
    const r = attack(s, m.uid, hero(s, 1).uid);
    expect(hero(r.state, 0).health).toBe(28);
    expect(get(r.state, m.uid).reloading).toBe(true);
  });

  it('Volley hits the neighbours, also at the edge and when they die together', () => {
    const s = classBlank('archer', 'ronin');
    const m = put(s, 0, 'volley_archer', 'board');
    const [a, b, c] = [1, 2, 3].map(() => put(s, 1, 'recruit', 'board')) as [
      Entity,
      Entity,
      Entity,
    ];
    const r = attack(s, m.uid, b.uid);
    expect(r.state.players[1].board).toEqual([]);
    expect(get(r.state, m.uid).health).toBe(5);
    const edge = attack(s, m.uid, a.uid);
    expect(edge.state.players[1].board).toEqual([c.uid]);
    // Attacking the hero hits nobody else.
    const h = attack(s, m.uid, hero(s, 1).uid);
    expect(h.state.players[1].board).toHaveLength(3);
  });

  card('spotter', () => {
    const s = classBlank('archer', 'ninja');
    const hidden = put(s, 1, 'shade', 'board');
    hero(s, 1).keywords = ['stealth'];
    hero(s, 1).tempKeywords = [{ keyword: 'stealth', untilTurnStartOf: 1 }];
    const r = play(s, put(s, 0, 'spotter'));
    expect(get(r.state, hidden.uid).keywords).toEqual([]);
    expect(hero(r.state, 1)).toMatchObject({ keywords: [], tempKeywords: [] });
    act(r.state, { type: 'HeroPower', player: 0 });
  });
  card('arrow_rain', () => {
    const s = classBlank('archer', 'ronin');
    const a = put(s, 1, 'recruit', 'board');
    const b = put(s, 1, 'scout', 'board');
    const r = play(s, put(s, 0, 'arrow_rain'));
    // 3 health in total: the other arrows are lost, none is wasted on a dead minion.
    expect(r.events.filter((e) => e.type === 'DamageDealt')).toHaveLength(3);
    expect([a, b].map((e) => get(r.state, e.uid).zone)).toEqual(['graveyard', 'graveyard']);
    // Spell Damage adds arrows, not damage.
    const t = classBlank('archer', 'ronin');
    put(t, 0, 'adept', 'board');
    const big = put(t, 1, 'colossus', 'board');
    const q = play(t, put(t, 0, 'arrow_rain'));
    expect(get(q.state, big.uid).health).toBe(1);
    expect(q.events.filter((e) => e.type === 'DamageDealt')).toHaveLength(7);
    const none = classBlank('archer', 'ronin');
    play(none, put(none, 0, 'arrow_rain'));
  });
  card('piercing_shot', () => {
    const s = classBlank('archer', 'ronin');
    const m = put(s, 1, 'recruit', 'board');
    const r = play(s, put(s, 0, 'piercing_shot'), { target: m.uid });
    expect(hero(r.state, 1).health).toBe(28);
    const shield = put(s, 1, 'shieldling', 'board');
    expect(hero(play(s, put(s, 0, 'piercing_shot'), { target: shield.uid }).state, 1).health).toBe(
      30,
    );
    const big = put(s, 1, 'colossus', 'board');
    const q = play(s, put(s, 0, 'piercing_shot'), { target: big.uid });
    expect([get(q.state, big.uid).health, hero(q.state, 1).health]).toEqual([4, 30]);
    put(s, 0, 'adept', 'board');
    expect(hero(play(s, put(s, 0, 'piercing_shot'), { target: m.uid }).state, 1).health).toBe(27);
  });
  card('pinning_arrow', () => {
    const s = classBlank('archer', 'ronin');
    const m = put(s, 1, 'bulwark', 'board');
    const r = play(s, put(s, 0, 'pinning_arrow'), { target: m.uid });
    expect(get(r.state, m.uid)).toMatchObject({ health: 4, frozen: true });
  });
  card('quick_draw', () => {
    const s = classBlank('archer', 'ronin');
    const m = put(s, 0, 'bowman', 'board');
    const h = hero(s, 1).uid;
    const t = round(attack(s, m.uid, h).state);
    const r = play(t, put(t, 0, 'quick_draw'));
    expect(r.events.find((e) => e.type === 'ReloadChanged')).toMatchObject({ reloading: false });
    attack(r.state, m.uid, h);
    // In the turn it attacked, it clears the reload but gives no second attack.
    const spell = put(s, 0, 'quick_draw');
    const same = play(attack(s, m.uid, h).state, spell);
    expect(get(same.state, m.uid).reloading).toBe(false);
    expect(getLegalActions(same.state, 0).some((x) => x.type === 'Attack')).toBe(false);
  });
});

describe('coverage and invariants', () => {
  it('every class card has a test', () => {
    const ids = CARDS.filter((c) => c.class).map((c) => c.id);
    expect(ids).toHaveLength(33);
    expect(ids.filter((id) => !tested.has(id))).toEqual([]);
  });

  it('checkInvariants and checkTransition report broken class state', () => {
    const s = classBlank('ninja', 'archer');
    trap(s, 0, 'caltrops', hero(s, 0).uid);
    expect(checkInvariants(s)).toEqual([]);
    const broken = cloneState(s);
    hero(broken, 0).trapUid = null;
    expect(checkInvariants(broken).join()).toContain('0 hosts');
    const m = put(s, 0, 'bowman', 'board');
    m.reloading = true;
    const a = { type: 'EndTurn', player: 0 } as const;
    expect(
      checkTransition(s, a, [{ seq: 0, type: 'AttackDeclared', attacker: m.uid, defender: 1 }]),
    ).toHaveLength(1);
  });

  it('every class pair is playable from a legal action list', () => {
    const ids: ClassId[] = ['ninja', 'ronin', 'archer'];
    for (const a of ids) {
      for (const b of ids) {
        const s = classBlank(a, b);
        emptyDeck(s, 1);
        expect(getLegalActions(s, 0).length).toBeGreaterThan(1);
      }
    }
  });
});

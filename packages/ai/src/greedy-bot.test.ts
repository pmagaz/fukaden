import { rawCards, rawHeroPowers, rawStarterDeck } from '@card-game/cards';
import {
  applyAction,
  buildCardDb,
  cloneState,
  createGame,
  getLegalActions,
  getPlayerView,
  parseCardDefinitions,
  parseDeck,
  parseHeroPowers,
  type Action,
  type CardDefinition,
  type ClassId,
  type Entity,
  type GameState,
  type PlayerId,
} from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { buildBotCardDb, buildHeroPowerDb, determinize, HIDDEN_CARD_ID } from './determinize.ts';
import { createEasyBot, createNormalBot, findLethal } from './greedy-bot.ts';
import { scoreState } from './score.ts';

const parsed = parseCardDefinitions(rawCards);
if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
const CARDS: CardDefinition[] = parsed.value;
const deck = parseDeck(rawStarterDeck, buildCardDb(CARDS));
if (!deck.ok) throw new Error(deck.errors.join('\n'));
const STARTER = deck.value.cards;

const ent = (s: GameState, uid: number) => s.entities[uid] as Entity;

function act(s: GameState, a: Action): GameState {
  const r = applyAction(s, a);
  if (!r.ok) throw new Error(`${a.type}: ${r.error.code}`);
  return r.state;
}

/** Turn 1 of player 0 with empty hands and boards, both heroes at full health. */
function blank(spirit = 10): GameState {
  const r = createGame({ seed: 5, decks: [STARTER, STARTER], cards: CARDS, firstPlayer: 0 });
  if (!r.ok) throw new Error(r.errors.join('\n'));
  let s = act(r.state, { type: 'Mulligan', player: 0, uids: [] });
  s = act(s, { type: 'Mulligan', player: 1, uids: [] });
  for (const p of s.players) {
    for (const uid of p.hand) ent(s, uid).zone = 'deck';
    p.deck.push(...p.hand);
    p.hand = [];
    p.spirit = spirit;
    p.maxSpirit = spirit;
  }
  return s;
}

/** Moves a deck copy of `cardId` to `zone` (test positions only). */
function place(s: GameState, player: PlayerId, cardId: string, zone: 'board' | 'hand'): Entity {
  const p = s.players[player];
  const uid = p.deck.find((u) => ent(s, u).cardId === cardId);
  if (uid === undefined) throw new Error(`no ${cardId} left in deck ${player}`);
  p.deck.splice(p.deck.indexOf(uid), 1);
  const e = ent(s, uid);
  e.zone = zone;
  if (zone === 'board') {
    p.board.push(uid);
    e.summoningSick = false;
    e.enteredThisTurn = false;
    e.playOrder = s.nextPlayOrder++;
  } else {
    p.hand.push(uid);
  }
  return e;
}

const decide = (s: GameState, player: PlayerId = 0) =>
  createNormalBot(CARDS, 1).chooseAction(getPlayerView(s, player), getLegalActions(s, player));

describe('board score', () => {
  it('orders positions by the configured terms', () => {
    const s = blank();
    const base = scoreState(s, 0);
    const withMinion = cloneState(s);
    place(withMinion, 0, 'raider', 'board');
    expect(scoreState(withMinion, 0)).toBe(base + 5);

    const enemyGuard = cloneState(s);
    place(enemyGuard, 1, 'sentry', 'board');
    expect(scoreState(enemyGuard, 0)).toBe(base - 5 - 2);

    const hurt = cloneState(s);
    ent(hurt, 1).health -= 4;
    expect(scoreState(hurt, 0)).toBe(base + 4);

    expect(scoreState({ ...s, result: { status: 'win', winner: 0 } }, 0)).toBe(1000);
    expect(scoreState({ ...s, result: { status: 'win', winner: 1 } }, 0)).toBe(-1000);
  });

  it('punishes leaving the hero open to visible lethal', () => {
    const s = blank();
    ent(s, 0).health = 3;
    const safe = scoreState(s, 0);
    place(s, 1, 'raider', 'board');
    expect(scoreState(s, 0)).toBeLessThan(safe - 100);
    place(s, 0, 'wall_guard', 'board');
    expect(scoreState(s, 0)).toBeGreaterThan(safe - 100);
  });
});

describe('greedy (Normal) bot', () => {
  it('takes lethal instead of a good trade', () => {
    const s = blank(0);
    ent(s, 1).health = 3;
    place(s, 0, 'raider', 'board');
    place(s, 1, 'recruit', 'board');
    const raider = s.players[0].board[0];
    expect(decide(s)).toEqual({ type: 'Attack', player: 0, attacker: raider, defender: 1 });
  });

  it('finds a two-step lethal through a Guard', () => {
    const s = blank(0);
    ent(s, 1).health = 3;
    place(s, 0, 'raider', 'board');
    place(s, 0, 'charger', 'board');
    place(s, 1, 'sentry', 'board');
    const plan = findLethal(determinize(getPlayerView(s, 0), buildBotCardDb(CARDS)), 0, 1500);
    expect(plan?.length).toBe(2);
    // Play the whole plan through the bot and check the game ends.
    const bot = createNormalBot(CARDS, 1);
    let state = s;
    for (let i = 0; i < 5 && state.phase === 'playing'; i++) {
      state = act(state, bot.chooseAction(getPlayerView(state, 0), getLegalActions(state, 0)));
    }
    expect(state.result).toEqual({ status: 'win', winner: 0 });
  });

  it('trades into a Guard when it must', () => {
    const s = blank(0);
    place(s, 0, 'raider', 'board');
    const sentry = place(s, 1, 'sentry', 'board');
    expect(decide(s)).toMatchObject({ type: 'Attack', defender: sentry.uid });
  });

  it('does not throw minions away for no gain', () => {
    const s = blank(0);
    place(s, 0, 'recruit', 'board');
    place(s, 1, 'bulwark', 'board');
    expect(decide(s)).toEqual({ type: 'EndTurn', player: 0 });
  });

  it('develops the board when it has spirit', () => {
    const s = blank(2);
    const raider = place(s, 0, 'raider', 'hand');
    expect(decide(s)).toMatchObject({ type: 'PlayCard', uid: raider.uid });
  });

  it('only ever returns one of the legal actions it was given', () => {
    const s = blank(5);
    place(s, 0, 'bolt', 'hand');
    place(s, 0, 'spark_caller', 'hand');
    place(s, 1, 'raider', 'board');
    const legal = getLegalActions(s, 0);
    expect(legal).toContainEqual(decide(s));
  });

  it('mulligans cards that cost 4 or more (Easy: 5 or more)', () => {
    const r = createGame({ seed: 11, decks: [STARTER, STARTER], cards: CARDS, firstPlayer: 0 });
    if (!r.ok) throw new Error('setup');
    const s = r.state;
    const view = getPlayerView(s, 0);
    const legal = getLegalActions(s, 0);
    const cost = (uid: number) => CARDS.find((c) => c.id === ent(s, uid).cardId)?.cost ?? 0;
    const normal = createNormalBot(CARDS, 1).chooseMulligan(view, legal);
    const easy = createEasyBot(CARDS, 1).chooseMulligan(view, legal);
    expect(normal.type).toBe('Mulligan');
    if (normal.type !== 'Mulligan' || easy.type !== 'Mulligan') return;
    const hand = s.players[0].hand;
    expect([...normal.uids].sort()).toEqual(hand.filter((u) => cost(u) >= 4).sort());
    expect([...easy.uids].sort()).toEqual(hand.filter((u) => cost(u) >= 5).sort());
  });
});

describe('determinize', () => {
  it('rebuilds a state from the player view without hidden cards', () => {
    const s = blank();
    place(s, 1, 'bolt', 'hand');
    place(s, 1, 'raider', 'hand');
    place(s, 0, 'spark', 'hand');
    const d = determinize(getPlayerView(s, 0), buildBotCardDb(CARDS));
    expect(d.players[1].hand.map((u) => ent(d, u).cardId)).toEqual([
      HIDDEN_CARD_ID,
      HIDDEN_CARD_ID,
    ]);
    for (const p of d.players) {
      expect(p.deck.length).toBe(s.players[p.id].deck.length);
      expect(p.deck.every((u) => ent(d, u).cardId === HIDDEN_CARD_ID)).toBe(true);
    }
    expect(d.players[0].hand.map((u) => ent(d, u).cardId)).toEqual(['spark']);
    // Dense entity list with consistent uids.
    d.entities.forEach((e, i) => expect(e.uid).toBe(i));
    // The bot's legal actions in the rebuilt state match the real ones.
    expect(getLegalActions(d, 0)).toEqual(getLegalActions(s, 0));
  });
});

describe('classes', () => {
  const powers = parseHeroPowers(rawHeroPowers);
  if (!powers.ok) throw new Error(powers.errors.join('\n'));
  const POWERS = powers.value;

  const POWER_OF = { ninja: 'vanish', ronin: 'katana_strike', archer: 'long_shot' } as const;
  function classBlank(me: ClassId, foe: ClassId, spirit: number): GameState {
    const s = blank(spirit);
    s.heroPowers = buildHeroPowerDb(POWERS);
    ([me, foe] as const).forEach((cls, i) => {
      const p = s.players[i as PlayerId];
      p.class = cls;
      p.heroPowerId = POWER_OF[cls];
    });
    return s;
  }
  /** Turns a deck card into `cardId` and places it (class cards are not in the neutral deck). */
  function add(s: GameState, player: PlayerId, cardId: string, zone: 'board' | 'hand'): Entity {
    const base = CARDS.find((c) => c.id === cardId);
    const any = ent(s, s.players[player].deck[0] as number).cardId as string;
    const e = place(s, player, any, zone);
    e.cardId = cardId;
    if (zone === 'board') {
      e.attack = base?.attack ?? 0;
      e.health = base?.health ?? 0;
      e.maxHealth = e.health;
      e.keywords = [...(base?.keywords ?? [])];
    }
    return e;
  }
  const choose = (s: GameState) =>
    createNormalBot(CARDS, 1, POWERS).chooseAction(getPlayerView(s, 0), getLegalActions(s, 0));

  it('Long Shot finishes the enemy hero', () => {
    const s = classBlank('archer', 'ronin', 2);
    ent(s, 1).health = 1;
    expect(choose(s)).toMatchObject({ type: 'HeroPower' });
  });

  it('plays a Trap rather than keeping it', () => {
    const s = classBlank('ninja', 'ronin', 2);
    const t = add(s, 0, 'caltrops', 'hand');
    expect(choose(s)).toMatchObject({ type: 'PlayCard', uid: t.uid });
  });

  it('vanishes its hero when the enemy board threatens it', () => {
    const s = classBlank('ninja', 'ronin', 2);
    ent(s, 0).health = 4;
    add(s, 1, 'ronin_duelist', 'board');
    add(s, 1, 'ronin_duelist', 'board');
    expect(choose(s)).toMatchObject({ type: 'HeroPower', target: 0 });
  });

  it('uses Sand in the Eyes on the strongest minion that can attack', () => {
    const s = classBlank('ronin', 'ninja', 2);
    s.players[0].heroPowerId = 'sand_in_the_eyes';
    const frozen = add(s, 1, 'kunai_runner', 'board');
    frozen.attack = 6;
    frozen.frozen = true;
    add(s, 1, 'kunai_runner', 'board').attack = 3;
    const strong = add(s, 1, 'kunai_runner', 'board');
    strong.attack = 5;
    for (const u of s.players[1].board) ent(s, u).keywords = [];
    expect(choose(s)).toEqual({ type: 'HeroPower', player: 0, target: strong.uid });
  });

  it('prefers the target without a hidden Trap and never sees which Trap it is', () => {
    const s = classBlank('ronin', 'ninja', 0);
    add(s, 0, 'iron_retainer', 'board');
    const a = add(s, 1, 'kunai_runner', 'board');
    const b = add(s, 1, 'kunai_runner', 'board');
    for (const m of [a, b]) m.enteredThisTurn = false;
    const trap = add(s, 1, 'feint', 'hand');
    const foe = s.players[1];
    foe.hand = foe.hand.filter((u) => u !== trap.uid);
    foe.traps.push(trap.uid);
    trap.zone = 'trap';
    trap.faceDown = true;
    a.trapUid = trap.uid;
    expect(choose(s)).not.toMatchObject({ defender: a.uid });

    const view = getPlayerView(s, 0);
    expect(JSON.stringify(view)).not.toContain('feint');
    const d = determinize(view, buildBotCardDb(CARDS), buildHeroPowerDb(POWERS));
    expect(ent(d, trap.uid).cardId).toBe(HIDDEN_CARD_ID);
  });
});

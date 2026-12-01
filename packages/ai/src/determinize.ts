import {
  buildCardDb,
  cloneEntity,
  JAB,
  seedRng,
  type CardDefinition,
  type CardDb,
  type Entity,
  type GameState,
  type HeroPowerDefinition,
  type PlayerId,
  type PlayerPublicView,
  type PlayerState,
  type PlayerView,
} from '@card-game/engine';

/** Card id used for every card the bot cannot see (opponent hand, both decks). */
export const HIDDEN_CARD_ID = '__hidden__';

/** A card that can never be played: it only fills hidden zones so draws and counts still work. */
const HIDDEN_CARD: CardDefinition = {
  id: HIDDEN_CARD_ID,
  name: 'Hidden card',
  type: 'spell',
  cost: 99,
  keywords: [],
  text: '',
  effects: [],
  collectible: false,
  targeting: 'none',
};

export function buildBotCardDb(cards: readonly CardDefinition[]): CardDb {
  return buildCardDb([...cards, HIDDEN_CARD]);
}

export type HeroPowerDb = Readonly<Record<string, HeroPowerDefinition>>;

export function buildHeroPowerDb(powers: readonly HeroPowerDefinition[]): HeroPowerDb {
  return Object.fromEntries([JAB, ...powers].map((p) => [p.id, p]));
}

/** Cards whose identity the view hides (face-down Traps) become harmless placeholders. */
const copy = (e: Entity): Entity => {
  const c = cloneEntity(e);
  if (c.kind === 'card' && c.cardId === null) c.cardId = HIDDEN_CARD_ID;
  return c;
};

function hiddenEntity(uid: number, owner: PlayerId, zone: 'hand' | 'deck' | 'graveyard'): Entity {
  return {
    uid,
    kind: 'card',
    cardId: HIDDEN_CARD_ID,
    owner,
    zone,
    attack: 0,
    health: 0,
    maxHealth: 0,
    keywords: [],
    spellDamage: 0,
    enchantments: [],
    attacksThisTurn: 0,
    summoningSick: false,
    enteredThisTurn: false,
    frozen: false,
    frozenAtTurnStart: false,
    silenced: false,
    playOrder: null,
    markedToDie: false,
    tempKeywords: [],
    trapUid: null,
    challengedBy: null,
    faceDown: false,
    reloading: false,
    reloadingAtTurnStart: false,
    noDamageWhileAttacking: false,
  };
}

/**
 * Rebuilds a playable game state from the bot's player view only (06-ai-opponent.md §3: simulate
 * only the bot's own actions). Hidden cards become unplayable placeholders, so the bot can never
 * use information it does not have. The generator is reseeded from public data.
 */
export function determinize(
  view: PlayerView,
  cards: CardDb,
  heroPowers: HeroPowerDb = buildHeroPowerDb([]),
): GameState {
  const known: Entity[] = [];
  for (const p of view.players) known.push(p.hero, ...p.board, ...p.graveyard, ...p.traps);
  known.push(...view.hand);

  const entities: (Entity | undefined)[] = [];
  for (const e of known) entities[e.uid] = copy(e);

  // Hidden cards take the free uids first (keeps the entity list dense), then new ones.
  const free: number[] = [];
  for (let uid = 0; uid < entities.length; uid++) if (!entities[uid]) free.push(uid);
  const nextUid = () => free.shift() ?? entities.length;
  const hidden = (owner: PlayerId, zone: 'hand' | 'deck', count: number): number[] => {
    const uids: number[] = [];
    for (let i = 0; i < count; i++) {
      const uid = nextUid();
      entities[uid] = hiddenEntity(uid, owner, zone);
      uids.push(uid);
    }
    return uids;
  };

  const player = (p: PlayerPublicView): PlayerState => ({
    id: p.id,
    heroUid: p.hero.uid,
    class: p.class,
    boss: p.boss,
    heroPowerId: p.heroPowerId,
    heroPowerCost: p.heroPowerCost,
    lastHeroVanishTurn: p.lastHeroVanishTurn,
    spirit: p.spirit,
    maxSpirit: p.maxSpirit,
    fatigue: p.fatigue,
    heroPowerUsed: p.heroPowerUsed,
    mulliganDone: p.mulliganDone,
    deck: [],
    hand: p.id === view.viewer ? view.hand.map((e) => e.uid) : [],
    board: p.board.map((e) => e.uid),
    graveyard: p.graveyard.map((e) => e.uid),
    traps: p.traps.map((e) => e.uid),
  });
  const players: [PlayerState, PlayerState] = [player(view.players[0]), player(view.players[1])];
  const opponent = (1 - view.viewer) as PlayerId;
  players[opponent].hand = hidden(opponent, 'hand', view.players[opponent].handCount);
  for (const p of [0, 1] as const) players[p].deck = hidden(p, 'deck', view.players[p].deckCount);
  // Any uid still free belonged to a card the view does not show; park it out of play.
  for (const uid of free) entities[uid] = hiddenEntity(uid, 0, 'graveyard');

  let nextPlayOrder = 1;
  for (const e of entities)
    if (e?.playOrder != null) nextPlayOrder = Math.max(nextPlayOrder, e.playOrder + 1);

  return {
    seed: view.turn,
    rng: seedRng(view.turn * 7919 + view.viewer),
    phase: view.phase,
    turn: view.turn,
    activePlayer: view.activePlayer,
    firstPlayer: view.firstPlayer,
    players,
    entities: entities as Entity[],
    nextPlayOrder,
    eventSeq: 0,
    result: { ...view.result },
    cards,
    heroPowers,
  };
}

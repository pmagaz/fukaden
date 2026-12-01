import {
  ATTACKS_PER_TURN,
  DRAW_TURN,
  MAX_BOARD_SIZE,
  MAX_HAND_SIZE,
  MAX_SPIRIT,
  TWIN_STRIKE_ATTACKS_PER_TURN,
} from './constants.ts';
import { pick, shuffle } from './rng.ts';
import { otherPlayer } from './state.ts';
import type {
  CardDefinition,
  Effect,
  Enchantment,
  Entity,
  EventBody,
  GameEvent,
  GameState,
  Keyword,
  PlayerId,
  TargetFilter,
  Trigger,
  Zone,
} from './types.ts';

/** Mutable working context for one `applyAction` call: a private copy of the state + its events. */
export interface Ctx {
  state: GameState;
  events: GameEvent[];
}

export function emit(ctx: Ctx, body: EventBody): void {
  ctx.events.push({ seq: ctx.state.eventSeq++, ...body });
}

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------

/** Internal lookup; callers have already validated the uid, so a miss is an engine bug. */
export function ent(state: GameState, uid: number): Entity {
  const e = state.entities[uid];
  if (!e) throw new Error(`engine bug: unknown entity ${uid}`);
  return e;
}

export function findEntity(state: GameState, uid: unknown): Entity | undefined {
  return typeof uid === 'number' && Number.isInteger(uid) ? state.entities[uid] : undefined;
}

export function def(state: GameState, cardId: string): CardDefinition {
  const card = state.cards[cardId];
  if (!card) throw new Error(`engine bug: unknown card ${cardId}`);
  return card;
}

export function defOf(state: GameState, e: Entity): CardDefinition | null {
  return e.cardId === null ? null : def(state, e.cardId);
}

export function has(e: Entity, k: Keyword): boolean {
  return e.keywords.includes(k);
}

export function isMinion(e: Entity): boolean {
  return e.kind === 'card' && e.zone === 'board';
}

/** A character that can be targeted or attacked: a hero, or a minion on the board. */
export function inPlay(e: Entity): boolean {
  return e.zone === 'hero' || e.zone === 'board';
}

export function isDead(e: Entity): boolean {
  return e.health <= 0 || e.markedToDie;
}

export function heroOf(state: GameState, p: PlayerId): Entity {
  return ent(state, state.players[p].heroUid);
}

export function boardOf(state: GameState, p: PlayerId): Entity[] {
  return state.players[p].board.map((uid) => ent(state, uid));
}

/** Heroes and minions, in a fixed order: own hero, own board, enemy hero, enemy board. */
export function charactersInPlay(state: GameState, viewer: PlayerId): Entity[] {
  const enemy = otherPlayer(viewer);
  return [
    heroOf(state, viewer),
    ...boardOf(state, viewer),
    heroOf(state, enemy),
    ...boardOf(state, enemy),
  ];
}

export function allowedAttacks(e: Entity): number {
  return has(e, 'twin_strike') ? TWIN_STRIKE_ATTACKS_PER_TURN : ATTACKS_PER_TURN;
}

function matchesFilter(e: Entity, player: PlayerId, filter: TargetFilter): boolean {
  const minion = e.kind === 'card';
  const friendly = e.owner === player;
  switch (filter) {
    case 'any_character':
      return true;
    case 'any_minion':
      return minion;
    case 'enemy_minion':
      return minion && !friendly;
    case 'friendly_minion':
      return minion && friendly;
    case 'enemy_character':
      return !friendly;
    case 'friendly_character':
      return friendly;
    case 'friendly_hero':
      return friendly && !minion;
  }
}

/** Target validity for spells, Kiai and the hero power (rules §11). */
export function isValidTarget(
  state: GameState,
  player: PlayerId,
  filter: TargetFilter,
  uid: number,
): boolean {
  const e = findEntity(state, uid);
  if (!e || !inPlay(e)) return false;
  if (e.owner !== player && has(e, 'stealth')) return false;
  return matchesFilter(e, player, filter);
}

export function validTargets(state: GameState, player: PlayerId, filter: TargetFilter): number[] {
  return charactersInPlay(state, player)
    .filter((e) => isValidTarget(state, player, filter, e.uid))
    .map((e) => e.uid);
}

// ---------------------------------------------------------------------------
// Zones
// ---------------------------------------------------------------------------

function zoneList(state: GameState, e: Entity, zone: Zone): number[] | null {
  const p = state.players[e.owner];
  switch (zone) {
    case 'deck':
      return p.deck;
    case 'hand':
      return p.hand;
    case 'board':
      return p.board;
    case 'graveyard':
      return p.graveyard;
    case 'trap':
      return p.traps;
    case 'hero':
      return null;
  }
}

/** Moves an entity to another zone; `index` places it inside the target list (default: end). */
export function moveTo(state: GameState, e: Entity, zone: Zone, index?: number): void {
  const from = zoneList(state, e, e.zone);
  if (from) {
    const i = from.indexOf(e.uid);
    if (i >= 0) from.splice(i, 1);
  }
  const to = zoneList(state, e, zone);
  if (to) {
    if (index === undefined || index >= to.length) to.push(e.uid);
    else to.splice(Math.max(0, index), 0, e.uid);
  }
  e.zone = zone;
}

export function newCardEntity(
  state: GameState,
  cardId: string,
  owner: PlayerId,
  zone: Zone,
): Entity {
  const card = def(state, cardId);
  const e: Entity = {
    uid: state.entities.length,
    kind: 'card',
    cardId,
    owner,
    zone,
    attack: card.attack ?? 0,
    health: card.health ?? 0,
    maxHealth: card.health ?? 0,
    keywords: [...card.keywords],
    spellDamage: card.spellDamage ?? 0,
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
  state.entities.push(e);
  return e;
}

/** Puts a minion on the board (rules §5.2 step 2). Caller checks that the board has room. */
export function enterBoard(state: GameState, e: Entity, position: number): void {
  moveTo(state, e, 'board', position);
  e.playOrder = state.nextPlayOrder++;
  e.enteredThisTurn = true;
  e.attacksThisTurn = 0;
  e.summoningSick = !has(e, 'charge') && !has(e, 'rush');
}

// ---------------------------------------------------------------------------
// Drawing (rules §4.4)
// ---------------------------------------------------------------------------

export function drawCard(ctx: Ctx, player: PlayerId): void {
  const { state } = ctx;
  const p = state.players[player];
  const top = p.deck[0];
  if (top === undefined) {
    p.fatigue += 1;
    emit(ctx, { type: 'FatigueDamage', player, amount: p.fatigue });
    dealDamage(ctx, null, p.heroUid, p.fatigue);
    return;
  }
  const card = ent(state, top);
  if (p.hand.length >= MAX_HAND_SIZE) {
    moveTo(state, card, 'graveyard');
    emit(ctx, { type: 'CardBurned', player, uid: card.uid, cardId: card.cardId ?? '' });
    return;
  }
  moveTo(state, card, 'hand');
  emit(ctx, { type: 'CardDrawn', player, uid: card.uid, cardId: card.cardId });
}

// ---------------------------------------------------------------------------
// Damage and healing (rules §8)
// ---------------------------------------------------------------------------

/** Returns the damage actually dealt (0 when an Omamori absorbs it). */
export function dealDamage(
  ctx: Ctx,
  sourceUid: number | null,
  targetUid: number,
  amount: number,
): number {
  if (amount <= 0) return 0;
  const { state } = ctx;
  const target = ent(state, targetUid);
  if (has(target, 'omamori')) {
    removeKeyword(target, 'omamori');
    emit(ctx, { type: 'OmamoriBroken', uid: target.uid });
    return 0;
  }
  target.health -= amount;
  emit(ctx, {
    type: 'DamageDealt',
    source: sourceUid,
    target: target.uid,
    amount,
    healthAfter: target.health,
  });
  if (sourceUid !== null) {
    const source = ent(state, sourceUid);
    if (has(source, 'poisonous') && target.kind === 'card') target.markedToDie = true;
    if (has(source, 'lifesteal')) {
      heal(ctx, sourceUid, state.players[source.owner].heroUid, amount);
    }
  }
  return amount;
}

export function heal(ctx: Ctx, sourceUid: number | null, targetUid: number, amount: number): void {
  const target = ent(ctx.state, targetUid);
  const healed = Math.min(amount, target.maxHealth - target.health);
  if (healed <= 0) return;
  target.health += healed;
  emit(ctx, {
    type: 'Healed',
    source: sourceUid,
    target: target.uid,
    amount: healed,
    healthAfter: target.health,
  });
}

function removeKeyword(e: Entity, k: Keyword): void {
  e.keywords = e.keywords.filter((x) => x !== k);
}

export function loseKeyword(ctx: Ctx, e: Entity, k: Keyword): void {
  if (!has(e, k)) return;
  removeKeyword(e, k);
  e.tempKeywords = e.tempKeywords.filter((t) => t.keyword !== k);
  emit(ctx, { type: 'KeywordChanged', uid: e.uid, keyword: k, gained: false });
}

function gainKeyword(ctx: Ctx, e: Entity, k: Keyword): void {
  // Gaining a keyword for good replaces a temporary one.
  e.tempKeywords = e.tempKeywords.filter((t) => t.keyword !== k);
  if (has(e, k)) return;
  e.keywords.push(k);
  if (k === 'charge' || (k === 'rush' && e.enteredThisTurn)) e.summoningSick = false;
  emit(ctx, { type: 'KeywordChanged', uid: e.uid, keyword: k, gained: true });
}

/** "Until your next turn" (13-classes.md §4.2); `player` is the owner of the effect. */
function gainKeywordUntilNextTurn(ctx: Ctx, e: Entity, k: Keyword, player: PlayerId): void {
  if (has(e, k)) {
    const temp = e.tempKeywords.find((t) => t.keyword === k);
    // A permanent keyword stays permanent; a temporary one is refreshed.
    if (temp) temp.untilTurnStartOf = player;
    return;
  }
  gainKeyword(ctx, e, k);
  e.tempKeywords.push({ keyword: k, untilTurnStartOf: player });
}

export function setReloading(ctx: Ctx, e: Entity, reloading: boolean): void {
  if (e.reloading === reloading) return;
  e.reloading = reloading;
  e.reloadingAtTurnStart = false;
  emit(ctx, { type: 'ReloadChanged', uid: e.uid, reloading });
}

function setChallenger(ctx: Ctx, e: Entity, challenger: number | null): void {
  if (e.challengedBy === challenger) return;
  e.challengedBy = challenger;
  emit(ctx, { type: 'ChallengeChanged', uid: e.uid, challenger });
}

/** `left` is no longer on the board: challenges by it and on it are over. */
function endChallengesOf(ctx: Ctx, left: Entity): void {
  left.challengedBy = null;
  for (const c of charactersInPlay(ctx.state, left.owner)) {
    if (c.challengedBy === left.uid) setChallenger(ctx, c, null);
  }
}

function emitStats(ctx: Ctx, e: Entity): void {
  emit(ctx, {
    type: 'StatsChanged',
    uid: e.uid,
    attack: e.attack,
    health: e.health,
    maxHealth: e.maxHealth,
  });
}

/** Has a stat change that lasts until a player's next turn. */
export function hasTempBuff(e: Entity): boolean {
  return e.enchantments.some((x) => x.untilTurnStartOf !== undefined);
}

/** Rules §10 Silence. */
function silence(ctx: Ctx, e: Entity): void {
  const card = defOf(ctx.state, e);
  if (!card || !isMinion(e)) return;
  e.silenced = true;
  e.keywords = [];
  e.tempKeywords = [];
  e.noDamageWhileAttacking = false;
  e.spellDamage = 0;
  e.enchantments = [];
  const before = [e.attack, e.health, e.maxHealth];
  e.attack = card.attack ?? 0;
  e.maxHealth = card.health ?? 0;
  e.health = Math.min(e.health, e.maxHealth);
  emit(ctx, { type: 'Silenced', uid: e.uid });
  if (before[0] !== e.attack || before[1] !== e.health || before[2] !== e.maxHealth) {
    emitStats(ctx, e);
  }
  setReloading(ctx, e, false);
  setChallenger(ctx, e, null);
  destroyTrap(ctx, e);
}

// ---------------------------------------------------------------------------
// Traps (13-classes.md §5.2)
// ---------------------------------------------------------------------------

/** Attaches a Trap face-down. The caller checked the host and the limit. */
export function attachTrap(ctx: Ctx, trap: Entity, host: Entity): void {
  moveTo(ctx.state, trap, 'trap');
  trap.faceDown = true;
  host.trapUid = trap.uid;
  emit(ctx, {
    type: 'TrapAttached',
    player: trap.owner,
    trapUid: trap.uid,
    hostUid: host.uid,
    cardId: trap.cardId,
  });
}

/** The host left the board or was Silenced: its Trap is lost without being revealed. */
function destroyTrap(ctx: Ctx, host: Entity): void {
  if (host.trapUid === null) return;
  const trap = ent(ctx.state, host.trapUid);
  host.trapUid = null;
  moveTo(ctx.state, trap, 'graveyard');
  emit(ctx, {
    type: 'TrapDestroyed',
    player: trap.owner,
    trapUid: trap.uid,
    hostUid: host.uid,
    cardId: trap.cardId,
  });
}

/** Characters Feint may send the attack to. */
function redirectTargets(state: GameState, attackerUid: number): Entity[] {
  const side = ent(state, attackerUid).owner;
  return [heroOf(state, side), ...boardOf(state, side)].filter(
    (e) => e.uid !== attackerUid && !has(e, 'stealth') && !isDead(e),
  );
}

/** Reveals and resolves the defender's Trap, if its condition holds. */
export function triggerTrap(ctx: Ctx, attack: AttackState): void {
  const { state } = ctx;
  const host = ent(state, attack.defender);
  const attacker = ent(state, attack.attacker);
  if (host.trapUid === null) return;
  const trap = ent(state, host.trapUid);
  const card = defOf(state, trap);
  // In a bot's simulation the opponent's Traps are unknown cards that do nothing.
  if (!card || card.type !== 'trap') return;
  if (card.trapTrigger === 'minion_attack' && attacker.kind !== 'card') return;
  if (
    card.effects.some((e) => e.action.type === 'redirect_attack') &&
    redirectTargets(state, attacker.uid).length === 0
  ) {
    return;
  }
  host.trapUid = null;
  trap.faceDown = false;
  emit(ctx, {
    type: 'TrapTriggered',
    player: trap.owner,
    trapUid: trap.uid,
    cardId: card.id,
    hostUid: host.uid,
    attacker: attacker.uid,
  });
  runTrigger(ctx, 'on_enemy_attack', {
    source: trap.uid,
    owner: trap.owner,
    chosen: null,
    isSpell: false,
    attack,
  });
  moveTo(state, trap, 'graveyard');
}

/** Returns a minion to its owner's hand as a fresh copy of its card; destroyed if the hand is full. */
function returnToHand(ctx: Ctx, e: Entity): boolean {
  const { state } = ctx;
  const card = defOf(state, e);
  if (!card || !isMinion(e)) return false;
  if (state.players[e.owner].hand.length >= MAX_HAND_SIZE) {
    e.markedToDie = true;
    return false;
  }
  destroyTrap(ctx, e);
  moveTo(state, e, 'hand');
  e.attack = card.attack ?? 0;
  e.health = e.maxHealth = card.health ?? 0;
  e.keywords = [...card.keywords];
  e.spellDamage = card.spellDamage ?? 0;
  e.enchantments = [];
  e.tempKeywords = [];
  e.attacksThisTurn = 0;
  e.summoningSick = false;
  e.enteredThisTurn = false;
  e.frozen = false;
  e.frozenAtTurnStart = false;
  e.silenced = false;
  e.playOrder = null;
  e.markedToDie = false;
  e.reloading = false;
  e.reloadingAtTurnStart = false;
  e.noDamageWhileAttacking = false;
  emit(ctx, { type: 'MinionReturnedToHand', uid: e.uid, owner: e.owner });
  endChallengesOf(ctx, e);
  return true;
}

/** Everything on the minion is lost: damage, buffs, its Trap. */
function transform(ctx: Ctx, e: Entity, cardId: string): void {
  if (!isMinion(e)) return;
  const card = def(ctx.state, cardId);
  destroyTrap(ctx, e);
  endChallengesOf(ctx, e);
  e.cardId = cardId;
  e.attack = card.attack ?? 0;
  e.health = e.maxHealth = card.health ?? 0;
  e.keywords = [...card.keywords];
  e.spellDamage = card.spellDamage ?? 0;
  e.enchantments = [];
  e.tempKeywords = [];
  e.frozen = false;
  e.frozenAtTurnStart = false;
  e.silenced = false;
  e.reloading = false;
  e.reloadingAtTurnStart = false;
  e.noDamageWhileAttacking = false;
  emit(ctx, { type: 'MinionTransformed', uid: e.uid, cardId });
}

/** The minion changes sides. Its Trap belonged to the old owner and is lost. */
function takeControl(ctx: Ctx, e: Entity, player: PlayerId): void {
  const { state } = ctx;
  const board = state.players[player].board;
  if (!isMinion(e) || e.owner === player || board.length >= MAX_BOARD_SIZE) return;
  destroyTrap(ctx, e);
  endChallengesOf(ctx, e);
  const old = state.players[e.owner];
  old.board = old.board.filter((uid) => uid !== e.uid);
  e.owner = player;
  board.push(e.uid);
  e.attacksThisTurn = 0;
  e.enteredThisTurn = true;
  e.summoningSick = !has(e, 'charge') && !has(e, 'rush');
  e.frozenAtTurnStart = false;
  e.reloadingAtTurnStart = false;
  e.noDamageWhileAttacking = false;
  emit(ctx, { type: 'ControlTaken', uid: e.uid, player, position: board.length - 1 });
}

/** Adds a generated card to a hand. Fails silently when the hand is full. */
export function addToHand(ctx: Ctx, player: PlayerId, cardId: string, hidden: boolean): void {
  const p = ctx.state.players[player];
  if (p.hand.length >= MAX_HAND_SIZE) return;
  const e = newCardEntity(ctx.state, cardId, player, 'hand');
  p.hand.push(e.uid);
  emit(ctx, {
    type: 'CardGenerated',
    player,
    uid: e.uid,
    cardId,
    ...(hidden ? { hidden: true } : {}),
  });
}

// ---------------------------------------------------------------------------
// Combat (rules §6.3) and fights (13-classes.md §6.2)
// ---------------------------------------------------------------------------

/** An attack while it resolves; Traps may redirect or cancel it. */
export interface AttackState {
  attacker: number;
  defender: number;
  cancelled: boolean;
}

/** Minions directly left and right of `uid`. */
export function neighbours(state: GameState, uid: number): number[] {
  const e = ent(state, uid);
  if (!isMinion(e)) return [];
  const board = state.players[e.owner].board;
  const i = board.indexOf(uid);
  return [board[i - 1], board[i + 1]].filter((u): u is number => u !== undefined);
}

/** A minion attack, or a hero strike (Katana Strike) when `strike` gives its damage. */
export function performAttack(
  ctx: Ctx,
  attackerUid: number,
  defenderUid: number,
  strike?: { minion: number; hero: number },
): void {
  const { state } = ctx;
  const attacker = ent(state, attackerUid);
  emit(ctx, { type: 'AttackDeclared', attacker: attackerUid, defender: defenderUid });
  attacker.attacksThisTurn += 1;
  loseKeyword(ctx, attacker, 'stealth');

  const attack: AttackState = { attacker: attackerUid, defender: defenderUid, cancelled: false };
  triggerTrap(ctx, attack);
  if (!attack.cancelled && isDead(attacker)) {
    attack.cancelled = true;
    emit(ctx, { type: 'AttackCancelled', attacker: attackerUid, reason: 'attacker_died' });
  }
  if (attack.cancelled) return;

  const defender = ent(state, attack.defender);
  // Rules §6.3: both deal damage at the same time, so read both values first.
  const toDefender = strike
    ? defender.kind === 'card'
      ? strike.minion
      : strike.hero
    : attacker.attack;
  const toAttacker =
    has(attacker, 'ranged') || attacker.noDamageWhileAttacking ? 0 : defender.attack;
  const alsoHit = has(attacker, 'volley') ? neighbours(state, defender.uid) : [];
  dealDamage(ctx, attackerUid, defender.uid, toDefender);
  for (const uid of alsoHit) dealDamage(ctx, attackerUid, uid, toDefender);
  // Against a hero's strike, only a minion that survives it strikes back (rules §7).
  if (!strike || !isDead(defender)) dealDamage(ctx, defender.uid, attackerUid, toAttacker);
  if (has(attacker, 'ranged')) setReloading(ctx, attacker, true);
}

/** Not an attack: ignores Guard, Traps and attack counts. Returns true if `a` won. */
export function fight(ctx: Ctx, a: number, b: number): boolean {
  const [x, y] = [ent(ctx.state, a), ent(ctx.state, b)];
  emit(ctx, { type: 'FightStarted', a, b });
  const [fromX, fromY] = [x.attack, y.attack];
  dealDamage(ctx, a, b, fromX);
  dealDamage(ctx, b, a, fromY);
  return isDead(y) && !isDead(x);
}

// ---------------------------------------------------------------------------
// Summoning
// ---------------------------------------------------------------------------

/** Summons a minion by effect (no Kiai). Fails silently when the board is full (rules §9). */
export function summonByEffect(
  ctx: Ctx,
  owner: PlayerId,
  cardId: string,
  position: number,
): Entity | null {
  const { state } = ctx;
  const board = state.players[owner].board;
  if (board.length >= MAX_BOARD_SIZE) return null;
  // Not yet in any zone list; enterBoard inserts it at the right position.
  const e = newCardEntity(state, cardId, owner, 'board');
  const at = Math.min(Math.max(0, position), board.length);
  enterBoard(state, e, at);
  emit(ctx, {
    type: 'MinionSummoned',
    player: owner,
    uid: e.uid,
    cardId,
    position: at,
    source: 'effect',
  });
  return e;
}

// ---------------------------------------------------------------------------
// Effects (04-cards.md §3)
// ---------------------------------------------------------------------------

export interface EffectContext {
  source: number;
  owner: PlayerId;
  chosen: number | null;
  /** Spell damage bonus applies (rules §10). */
  isSpell: boolean;
  /** Board position for summons from a Last Breath (where the minion stood). */
  position?: number;
  /** Second chosen target (Challenge). */
  chosen2?: number | null;
  /** The attack a Trap reacts to. */
  attack?: AttackState;
}

export function spellDamageBonus(state: GameState, player: PlayerId): number {
  return boardOf(state, player).reduce((sum, m) => sum + (m.silenced ? 0 : m.spellDamage), 0);
}

function resolveTargets(ctx: Ctx, effect: Effect, ec: EffectContext): number[] {
  const { state } = ctx;
  const enemy = otherPlayer(ec.owner);
  const alive = (e: Entity) => !isDead(e);
  switch (effect.target) {
    case undefined:
      return [];
    case 'chosen': {
      if (ec.chosen === null) return [];
      const t = ent(state, ec.chosen);
      // Rules §11: a chosen target that has left play fizzles.
      return inPlay(t) && !(t.kind === 'card' && isDead(t)) ? [t.uid] : [];
    }
    case 'self':
      return inPlay(ent(state, ec.source)) ? [ec.source] : [];
    case 'friendly_hero':
      return [state.players[ec.owner].heroUid];
    case 'enemy_hero':
      return [state.players[enemy].heroUid];
    case 'all_enemy_minions':
      return [...state.players[enemy].board];
    case 'all_friendly_minions':
      return [...state.players[ec.owner].board];
    case 'all_minions':
      return [...state.players[ec.owner].board, ...state.players[enemy].board];
    case 'all_enemies':
      return [...state.players[enemy].board, state.players[enemy].heroUid];
    case 'random_enemy_minion': {
      const uid = pick(
        state.rng,
        boardOf(state, enemy)
          .filter(alive)
          .map((e) => e.uid),
      );
      return uid === undefined ? [] : [uid];
    }
    case 'random_enemy_character': {
      const pool = [heroOf(state, enemy), ...boardOf(state, enemy)].filter(alive);
      const uid = pick(
        state.rng,
        pool.map((e) => e.uid),
      );
      return uid === undefined ? [] : [uid];
    }
    case 'two_random_enemy_minions': {
      const pool = boardOf(state, enemy)
        .filter(alive)
        .map((e) => e.uid);
      shuffle(state.rng, pool);
      return pool.slice(0, 2);
    }
    case 'all_other_minions':
      return [...state.players[ec.owner].board, ...state.players[enemy].board].filter(
        (uid) => uid !== ec.source,
      );
    case 'adjacent_minions': {
      return neighbours(state, ec.source);
    }
    case 'adjacent_to_chosen':
      return ec.chosen === null ? [] : neighbours(state, ec.chosen);
    case 'other_friendly_minions':
      return state.players[ec.owner].board.filter((uid) => uid !== ec.source);
    case 'random_friendly_minion': {
      const uid = pick(
        state.rng,
        boardOf(state, ec.owner)
          .filter(alive)
          .map((e) => e.uid),
      );
      return uid === undefined ? [] : [uid];
    }
    case 'friendly_ranged_minions':
      return boardOf(state, ec.owner)
        .filter((e) => has(e, 'ranged'))
        .map((e) => e.uid);
    case 'two_random_enemy_characters': {
      const pool = [heroOf(state, enemy), ...boardOf(state, enemy)].filter(alive).map((e) => e.uid);
      shuffle(state.rng, pool);
      return pool.slice(0, 2);
    }
    case 'attacker':
      return ec.attack && inPlay(ent(state, ec.attack.attacker)) ? [ec.attack.attacker] : [];
  }
  return [];
}

function runEffect(ctx: Ctx, effect: Effect, ec: EffectContext): void {
  const { state } = ctx;
  const action = effect.action;
  if (
    effect.condition === 'chosen_died' &&
    (ec.chosen === null || !isDead(ent(state, ec.chosen)))
  ) {
    return;
  }
  switch (action.type) {
    case 'draw':
      for (let i = 0; i < action.amount; i++) drawCard(ctx, ec.owner);
      return;
    case 'gain_spirit_this_turn': {
      const p = state.players[ec.owner];
      p.spirit = Math.min(MAX_SPIRIT, p.spirit + action.amount);
      emit(ctx, { type: 'SpiritChanged', player: ec.owner, current: p.spirit, max: p.maxSpirit });
      return;
    }
    case 'summon': {
      const source = ent(state, ec.source);
      const board = state.players[ec.owner].board;
      const position =
        ec.position ??
        (isMinion(source) && source.owner === ec.owner
          ? board.indexOf(source.uid) + 1
          : board.length);
      summonByEffect(ctx, ec.owner, action.cardId, position);
      return;
    }
    case 'multi_hit': {
      // Each hit picks among the minions still alive; Spell Damage adds hits.
      const hits = action.hits + (ec.isSpell ? spellDamageBonus(state, ec.owner) : 0);
      for (let i = 0; i < hits; i++) {
        const pool = boardOf(state, otherPlayer(ec.owner)).filter((e) => !isDead(e));
        const target = pick(state.rng, pool);
        if (!target) return;
        dealDamage(ctx, ec.source, target.uid, action.damage);
      }
      return;
    }
    case 'redirect_attack': {
      if (!ec.attack) return;
      const target = pick(state.rng, redirectTargets(state, ec.attack.attacker));
      if (!target) return;
      const oldDefender = ec.attack.defender;
      ec.attack.defender = target.uid;
      emit(ctx, {
        type: 'AttackRedirected',
        attacker: ec.attack.attacker,
        oldDefender,
        newDefender: target.uid,
      });
      return;
    }
    case 'add_card':
      addToHand(ctx, ec.owner, action.cardId, false);
      return;
    case 'add_random_card': {
      const pool = Object.values(state.cards)
        .filter(
          (c) =>
            c.collectible &&
            c.type === action.cardType &&
            c.boss === action.boss &&
            (c.class ?? 'neutral') === action.class,
        )
        .map((c) => c.id)
        .sort();
      const cardId = pick(state.rng, pool);
      if (cardId !== undefined) addToHand(ctx, ec.owner, cardId, true);
      return;
    }
    case 'copy_random_enemy_hand_card': {
      const uid = pick(state.rng, state.players[otherPlayer(ec.owner)].hand);
      const cardId = uid === undefined ? null : ent(state, uid).cardId;
      if (uid === undefined || cardId === null) return;
      if (state.players[ec.owner].hand.length >= MAX_HAND_SIZE) return;
      emit(ctx, { type: 'CardCopied', player: ec.owner, uid, cardId });
      addToHand(ctx, ec.owner, cardId, false);
      return;
    }
    case 'hero_power_cost_this_turn':
      state.players[ec.owner].heroPowerCost = action.cost;
      return;
    case 'cancel_attack':
      if (!ec.attack || ec.attack.cancelled) return;
      ec.attack.cancelled = true;
      emit(ctx, { type: 'AttackCancelled', attacker: ec.attack.attacker, reason: 'trap' });
      return;
    default:
      break;
  }

  // Rules §8: area effects build the full target list before any of it resolves.
  const targets = resolveTargets(ctx, effect, ec);
  for (const uid of targets) {
    const t = ent(state, uid);
    switch (action.type) {
      case 'damage': {
        // Reversal: no damage while attacking, not even from the Trap the attack triggered.
        if (ec.attack?.attacker === uid && t.noDamageWhileAttacking) break;
        const bonus = ec.isSpell ? spellDamageBonus(state, ec.owner) : 0;
        dealDamage(ctx, ec.source, uid, action.amount + bonus);
        break;
      }
      case 'heal':
        heal(ctx, ec.source, uid, action.amount);
        break;
      case 'buff':
        t.enchantments.push({
          attack: action.attack,
          health: action.health,
          sourceCardId: ent(state, ec.source).cardId,
        });
        t.attack = Math.max(0, t.attack + action.attack);
        t.maxHealth += action.health;
        t.health += action.health;
        emitStats(ctx, t);
        break;
      case 'buff_until_next_turn': {
        if (hasTempBuff(t)) break;
        // Attack stops at 0: only what was really lost comes back.
        const attack = Math.max(-t.attack, action.attack);
        t.enchantments.push({
          attack,
          health: 0,
          sourceCardId: ent(state, ec.source).cardId,
          untilTurnStartOf: ec.owner,
        });
        t.attack += attack;
        emitStats(ctx, t);
        break;
      }
      case 'give_keyword':
        gainKeyword(ctx, t, action.keyword);
        break;
      case 'destroy':
        if (t.kind === 'card') t.markedToDie = true;
        break;
      case 'freeze':
        if (!t.frozen) {
          t.frozen = true;
          emit(ctx, { type: 'Frozen', uid });
        }
        break;
      case 'silence':
        silence(ctx, t);
        break;
      case 'transform':
        transform(ctx, t, action.cardId);
        break;
      case 'take_control':
        takeControl(ctx, t, ec.owner);
        break;
      case 'give_keyword_until_next_turn':
        gainKeywordUntilNextTurn(ctx, t, action.keyword, ec.owner);
        break;
      case 'remove_keyword':
        loseKeyword(ctx, t, action.keyword);
        break;
      case 'ready':
        setReloading(ctx, t, false);
        break;
      case 'challenge':
        if (ec.chosen2 != null && isMinion(t)) {
          const other = ent(state, ec.chosen2);
          if (isMinion(other) && !isDead(other)) setChallenger(ctx, other, uid);
        }
        break;
      case 'return_to_hand': {
        const returned = returnToHand(ctx, t);
        if (ec.attack?.attacker === uid) {
          ec.attack.cancelled = true;
          emit(ctx, {
            type: 'AttackCancelled',
            attacker: uid,
            reason: returned ? 'returned' : 'destroyed',
          });
        }
        break;
      }
    }
  }
}

/** Runs every effect of `source` with the given trigger, in the order written on the card. */
export function runTrigger(ctx: Ctx, trigger: Trigger, ec: EffectContext): void {
  const source = ent(ctx.state, ec.source);
  const card = defOf(ctx.state, source);
  if (!card) return;
  runEffects(ctx, card.effects, trigger, ec);
}

export function runEffects(
  ctx: Ctx,
  effects: readonly Effect[],
  trigger: Trigger,
  ec: EffectContext,
): void {
  for (const effect of effects) {
    if (effect.trigger !== trigger) continue;
    runEffect(ctx, effect, ec);
    if (ctx.state.phase === 'over') return;
  }
}

export function hasTrigger(state: GameState, e: Entity, trigger: Trigger): boolean {
  if (e.silenced) return false;
  const card = defOf(state, e);
  return !!card && card.effects.some((x) => x.trigger === trigger);
}

// ---------------------------------------------------------------------------
// Death check and game over (rules §9)
// ---------------------------------------------------------------------------

export function deathCheck(ctx: Ctx): void {
  const { state } = ctx;
  for (;;) {
    const dead = [...boardOf(state, 0), ...boardOf(state, 1)]
      .filter(isDead)
      .sort((a, b) => (a.playOrder ?? 0) - (b.playOrder ?? 0));
    if (dead.length === 0) break;

    const positions = new Map<number, number>();
    for (const m of dead) positions.set(m.uid, state.players[m.owner].board.indexOf(m.uid));
    for (const m of dead) {
      moveTo(state, m, 'graveyard');
      m.markedToDie = false;
      emit(ctx, { type: 'MinionDied', uid: m.uid, position: positions.get(m.uid) ?? 0 });
      destroyTrap(ctx, m);
      endChallengesOf(ctx, m);
    }
    for (const m of dead) {
      if (!hasTrigger(state, m, 'last_breath')) continue;
      emit(ctx, { type: 'LastBreathTriggered', uid: m.uid });
      runTrigger(ctx, 'last_breath', {
        source: m.uid,
        owner: m.owner,
        chosen: null,
        isSpell: false,
        position: positions.get(m.uid) ?? 0,
      });
    }
  }
}

export function endGame(ctx: Ctx, winner: PlayerId | null): void {
  const { state } = ctx;
  if (state.phase === 'over') return;
  state.phase = 'over';
  state.result = winner === null ? { status: 'draw' } : { status: 'win', winner };
  emit(ctx, { type: 'GameOver', result: winner === null ? 'draw' : 'win', winner });
}

/** Returns true when the game is over (rules §9, game over check). */
export function gameOverCheck(ctx: Ctx): boolean {
  const { state } = ctx;
  if (state.phase === 'over') return true;
  const dead0 = heroOf(state, 0).health <= 0;
  const dead1 = heroOf(state, 1).health <= 0;
  if (dead0 && dead1) endGame(ctx, null);
  else if (dead0) endGame(ctx, 1);
  else if (dead1) endGame(ctx, 0);
  // Read through ctx: TypeScript would otherwise keep the narrowing from the first check.
  return ctx.state.phase === 'over';
}

/** Death check followed by the game over check; true when the game ended. */
export function settle(ctx: Ctx): boolean {
  deathCheck(ctx);
  return gameOverCheck(ctx);
}

// ---------------------------------------------------------------------------
// Turn loop (rules §4)
// ---------------------------------------------------------------------------

function friendlyCharacters(state: GameState, player: PlayerId): Entity[] {
  return [heroOf(state, player), ...boardOf(state, player)];
}

function runTurnTriggers(ctx: Ctx, player: PlayerId, trigger: Trigger): boolean {
  const { state } = ctx;
  const minions = boardOf(state, player)
    .filter((m) => hasTrigger(state, m, trigger))
    .sort((a, b) => (a.playOrder ?? 0) - (b.playOrder ?? 0));
  for (const m of minions) {
    // A minion killed by an earlier trigger in this same step no longer acts.
    if (!isMinion(m) || isDead(m)) continue;
    runTrigger(ctx, trigger, { source: m.uid, owner: player, chosen: null, isSpell: false });
  }
  return settle(ctx);
}

export function startTurn(ctx: Ctx, player: PlayerId): void {
  const { state } = ctx;
  state.turn += 1;
  state.activePlayer = player;
  if (state.turn >= DRAW_TURN) {
    endGame(ctx, null);
    return;
  }
  emit(ctx, { type: 'TurnStarted', player, turn: state.turn });

  // "Until your next turn" effects expire first (13-classes.md §4.2).
  for (const c of charactersInPlay(state, player)) {
    for (const t of c.tempKeywords.filter((x) => x.untilTurnStartOf === player)) {
      loseKeyword(ctx, c, t.keyword);
    }
    expireEnchantments(ctx, c, (x) => x.untilTurnStartOf === player);
    if (c.owner !== player) setChallenger(ctx, c, null);
  }

  const p = state.players[player];
  p.maxSpirit = Math.min(MAX_SPIRIT, p.maxSpirit + 1);
  p.spirit = p.maxSpirit;
  emit(ctx, { type: 'SpiritChanged', player, current: p.spirit, max: p.maxSpirit });

  for (const c of friendlyCharacters(state, player)) {
    c.attacksThisTurn = 0;
    c.summoningSick = false;
    c.enteredThisTurn = false;
  }
  p.heroPowerUsed = false;

  if (runTurnTriggers(ctx, player, 'start_of_turn')) return;

  drawCard(ctx, player);
  if (settle(ctx)) return;

  for (const c of friendlyCharacters(state, player)) {
    c.frozenAtTurnStart = c.frozen;
    c.reloadingAtTurnStart = c.reloading;
  }
}

function expireEnchantments(ctx: Ctx, c: Entity, over: (x: Enchantment) => boolean): void {
  const expired = c.enchantments.filter(over);
  if (expired.length === 0) return;
  c.enchantments = c.enchantments.filter((x) => !over(x));
  for (const x of expired) c.attack = Math.max(0, c.attack - x.attack);
  emitStats(ctx, c);
}

/** "This turn" effects (Reversal) end with the turn. */
function expireThisTurn(ctx: Ctx): void {
  for (const c of charactersInPlay(ctx.state, ctx.state.activePlayer)) {
    c.noDamageWhileAttacking = false;
    expireEnchantments(ctx, c, (x) => x.untilEndOfTurn === true);
  }
}

/** +Attack until the end of the turn. */
export function buffAttackThisTurn(ctx: Ctx, e: Entity, attack: number, source: string): void {
  e.enchantments.push({ attack, health: 0, sourceCardId: source, untilEndOfTurn: true });
  e.attack += attack;
  emitStats(ctx, e);
}

export function endTurn(ctx: Ctx): void {
  const { state } = ctx;
  const player = state.activePlayer;
  if (runTurnTriggers(ctx, player, 'end_of_turn')) return;

  for (const c of friendlyCharacters(state, player)) {
    if (c.frozen && c.frozenAtTurnStart) {
      c.frozen = false;
      emit(ctx, { type: 'Thawed', uid: c.uid });
    }
    c.frozenAtTurnStart = false;
    if (c.reloadingAtTurnStart) setReloading(ctx, c, false);
  }
  expireThisTurn(ctx);
  state.players[player].heroPowerCost = null;

  emit(ctx, { type: 'TurnEnded', player });
  startTurn(ctx, otherPlayer(player));
}

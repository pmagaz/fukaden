import {
  ATTACKS_PER_TURN,
  DRAW_TURN,
  MAX_BOARD_SIZE,
  MAX_HAND_SIZE,
  MAX_MANA,
  WINDFURY_ATTACKS_PER_TURN,
} from './constants.ts';
import { pick } from './rng.ts';
import { otherPlayer } from './state.ts';
import type {
  CardDefinition,
  Effect,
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
  return has(e, 'windfury') ? WINDFURY_ATTACKS_PER_TURN : ATTACKS_PER_TURN;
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
  }
}

/** Target validity for spells, Battlecries and the hero power (rules §11). */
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

/** Returns the damage actually dealt (0 when a Divine Shield absorbs it). */
export function dealDamage(
  ctx: Ctx,
  sourceUid: number | null,
  targetUid: number,
  amount: number,
): number {
  if (amount <= 0) return 0;
  const { state } = ctx;
  const target = ent(state, targetUid);
  if (has(target, 'divine_shield')) {
    removeKeyword(target, 'divine_shield');
    emit(ctx, { type: 'DivineShieldLost', uid: target.uid });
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
  emit(ctx, { type: 'KeywordChanged', uid: e.uid, keyword: k, gained: false });
}

function gainKeyword(ctx: Ctx, e: Entity, k: Keyword): void {
  if (has(e, k)) return;
  e.keywords.push(k);
  if (k === 'charge' || (k === 'rush' && e.enteredThisTurn)) e.summoningSick = false;
  emit(ctx, { type: 'KeywordChanged', uid: e.uid, keyword: k, gained: true });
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

/** Rules §10 Silence. */
function silence(ctx: Ctx, e: Entity): void {
  const card = defOf(ctx.state, e);
  if (!card || !isMinion(e)) return;
  e.silenced = true;
  e.keywords = [];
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
}

// ---------------------------------------------------------------------------
// Summoning
// ---------------------------------------------------------------------------

/** Summons a minion by effect (no Battlecry). Fails silently when the board is full (rules §9). */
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
  /** Board position for summons from a Deathrattle (where the minion stood). */
  position?: number;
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
      return inPlay(t) ? [t.uid] : [];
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
    case 'adjacent_minions': {
      const source = ent(state, ec.source);
      if (!isMinion(source)) return [];
      const board = state.players[source.owner].board;
      const i = board.indexOf(source.uid);
      return [board[i - 1], board[i + 1]].filter((u): u is number => u !== undefined);
    }
  }
  return [];
}

function runEffect(ctx: Ctx, effect: Effect, ec: EffectContext): void {
  const { state } = ctx;
  const action = effect.action;
  switch (action.type) {
    case 'draw':
      for (let i = 0; i < action.amount; i++) drawCard(ctx, ec.owner);
      return;
    case 'gain_mana_this_turn': {
      const p = state.players[ec.owner];
      p.mana = Math.min(MAX_MANA, p.mana + action.amount);
      emit(ctx, { type: 'ManaChanged', player: ec.owner, current: p.mana, max: p.maxMana });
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
    default:
      break;
  }

  // Rules §8: area effects build the full target list before any of it resolves.
  const targets = resolveTargets(ctx, effect, ec);
  for (const uid of targets) {
    const t = ent(state, uid);
    switch (action.type) {
      case 'damage': {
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
    }
  }
}

/** Runs every effect of `source` with the given trigger, in the order written on the card. */
export function runTrigger(ctx: Ctx, trigger: Trigger, ec: EffectContext): void {
  const source = ent(ctx.state, ec.source);
  const card = defOf(ctx.state, source);
  if (!card) return;
  for (const effect of card.effects) {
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
    }
    for (const m of dead) {
      if (!hasTrigger(state, m, 'deathrattle')) continue;
      emit(ctx, { type: 'DeathrattleTriggered', uid: m.uid });
      runTrigger(ctx, 'deathrattle', {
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

  const p = state.players[player];
  p.maxMana = Math.min(MAX_MANA, p.maxMana + 1);
  p.mana = p.maxMana;
  emit(ctx, { type: 'ManaChanged', player, current: p.mana, max: p.maxMana });

  for (const c of friendlyCharacters(state, player)) {
    c.attacksThisTurn = 0;
    c.summoningSick = false;
    c.enteredThisTurn = false;
  }
  p.heroPowerUsed = false;

  if (runTurnTriggers(ctx, player, 'start_of_turn')) return;

  drawCard(ctx, player);
  if (settle(ctx)) return;

  for (const c of friendlyCharacters(state, player)) c.frozenAtTurnStart = c.frozen;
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
  }

  emit(ctx, { type: 'TurnEnded', player });
  startTurn(ctx, otherPlayer(player));
}

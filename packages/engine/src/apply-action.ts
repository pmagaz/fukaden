import { COIN_CARD_ID, MAX_BOARD_SIZE, MAX_TRAPS } from './constants.ts';
import {
  addToHand,
  allowedAttacks,
  attachTrap,
  boardOf,
  charactersInPlay,
  def,
  emit,
  endGame,
  endTurn,
  ent,
  enterBoard,
  fight,
  findEntity,
  has,
  hasTempBuff,
  hasTrigger,
  heroOf,
  inPlay,
  moveTo,
  performAttack,
  runEffects,
  runTrigger,
  settle,
  startTurn,
  validTargets,
  type Ctx,
} from './mechanics.ts';
import { pick, shuffle } from './rng.ts';
import { SPELL_SCRIPTS, STAGGERING } from './scripts.ts';
import { cloneState, otherPlayer } from './state.ts';
import type {
  Action,
  ApplyResult,
  EngineError,
  ErrorCode,
  GameState,
  HeroPowerDefinition,
  PlayerId,
  TargetFilter,
  TargetingMode,
} from './types.ts';

type Check = EngineError | null;

const fail = (code: ErrorCode, message: string): EngineError => ({ code, message });

const isPlayer = (v: unknown): v is PlayerId => v === 0 || v === 1;
const isUid = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const isOptUid = (v: unknown): v is number | undefined => v === undefined || isUid(v);

/** Shape check for untrusted input (network, worker messages). */
export function parseAction(input: unknown): Action | null {
  if (typeof input !== 'object' || input === null) return null;
  const a = input as Record<string, unknown>;
  if (!isPlayer(a['player'])) return null;
  const player = a['player'];
  switch (a['type']) {
    case 'Mulligan': {
      const uids = a['uids'];
      if (!Array.isArray(uids) || !uids.every(isUid)) return null;
      return { type: 'Mulligan', player, uids: [...uids] };
    }
    case 'PlayCard': {
      const { uid, position, target, target2 } = a;
      if (!isUid(uid) || !isOptUid(target) || !isOptUid(target2)) return null;
      if (position !== undefined && !(typeof position === 'number' && Number.isInteger(position))) {
        return null;
      }
      const action: Action = { type: 'PlayCard', player, uid };
      if (position !== undefined) action.position = position;
      if (target !== undefined) action.target = target;
      if (target2 !== undefined) action.target2 = target2;
      return action;
    }
    case 'Attack': {
      const { attacker, defender } = a;
      if (!isUid(attacker) || !isUid(defender)) return null;
      return { type: 'Attack', player, attacker, defender };
    }
    case 'HeroPower': {
      const target = a['target'];
      if (!isOptUid(target)) return null;
      return target === undefined
        ? { type: 'HeroPower', player }
        : { type: 'HeroPower', player, target };
    }
    case 'EndTurn':
      return { type: 'EndTurn', player };
    case 'Concede':
      return { type: 'Concede', player };
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Validation: read-only checks, so an invalid action never touches the state.
// ---------------------------------------------------------------------------

function checkTurn(state: GameState, player: PlayerId): Check {
  if (state.phase === 'mulligan') return fail('WRONG_PHASE', 'The mulligan is not finished.');
  if (state.activePlayer !== player) return fail('NOT_YOUR_TURN', 'It is not your turn.');
  return null;
}

function checkMulligan(state: GameState, a: Extract<Action, { type: 'Mulligan' }>): Check {
  if (state.phase !== 'mulligan') return fail('WRONG_PHASE', 'The mulligan is over.');
  const p = state.players[a.player];
  if (p.mulliganDone) return fail('WRONG_PHASE', 'You already chose your mulligan.');
  if (new Set(a.uids).size !== a.uids.length) {
    return fail('INVALID_ACTION', 'A card is listed twice.');
  }
  for (const uid of a.uids) {
    if (!findEntity(state, uid)) return fail('UNKNOWN_ENTITY', `No entity ${uid}.`);
    if (!p.hand.includes(uid)) return fail('CARD_NOT_IN_HAND', `Card ${uid} is not in your hand.`);
  }
  return null;
}

function checkTarget(
  state: GameState,
  player: PlayerId,
  mode: TargetingMode,
  filter: TargetFilter | undefined,
  target: number | undefined,
): Check {
  if (mode === 'none' || !filter) {
    return target === undefined ? null : fail('INVALID_TARGET', 'This card takes no target.');
  }
  const options = validTargets(state, player, filter);
  if (target === undefined) {
    if (mode === 'optional') return null;
    if (mode === 'optional_if_any' && options.length === 0) return null;
    return fail('TARGET_REQUIRED', 'Choose a target.');
  }
  if (!findEntity(state, target)) return fail('UNKNOWN_ENTITY', `No entity ${target}.`);
  if (!options.includes(target)) return fail('INVALID_TARGET', 'That is not a valid target.');
  return null;
}

function checkPlayCard(state: GameState, a: Extract<Action, { type: 'PlayCard' }>): Check {
  const turn = checkTurn(state, a.player);
  if (turn) return turn;
  const card = findEntity(state, a.uid);
  if (!card) return fail('UNKNOWN_ENTITY', `No entity ${a.uid}.`);
  const p = state.players[a.player];
  if (!p.hand.includes(a.uid)) return fail('CARD_NOT_IN_HAND', 'That card is not in your hand.');
  const cardDef = def(state, card.cardId ?? '');
  if (cardDef.cost > p.spirit) return fail('NOT_ENOUGH_SPIRIT', 'Not enough spirit.');
  if (cardDef.type === 'minion') {
    if (p.board.length >= MAX_BOARD_SIZE) return fail('BOARD_FULL', 'Your board is full.');
    if (a.position === undefined || a.position < 0 || a.position > p.board.length) {
      return fail('INVALID_POSITION', `Position must be between 0 and ${p.board.length}.`);
    }
  } else if (a.position !== undefined) {
    return fail('INVALID_POSITION', 'Only minions are placed on the board.');
  }
  if (cardDef.type === 'trap' && p.traps.length >= MAX_TRAPS) {
    return fail('TRAP_LIMIT', `You already have ${MAX_TRAPS} Traps.`);
  }
  const first = checkTarget(state, a.player, cardDef.targeting, cardDef.validTargets, a.target);
  if (first) return first;
  if (cardDef.type === 'trap' && a.target !== undefined && ent(state, a.target).trapUid !== null) {
    return fail('INVALID_TARGET', 'That character already has a Trap.');
  }
  const mode = cardDef.secondTargets ? 'required' : 'none';
  return checkTarget(state, a.player, mode, cardDef.secondTargets, a.target2);
}

/** Why `uid` cannot attack right now, or null if it can (rules §6.1). */
export function attackerProblem(state: GameState, player: PlayerId, uid: number): Check {
  const e = findEntity(state, uid);
  if (!e) return fail('UNKNOWN_ENTITY', `No entity ${uid}.`);
  if (e.owner !== player || !inPlay(e)) return fail('CANNOT_ATTACK', 'That cannot attack.');
  if (e.attack <= 0) return fail('CANNOT_ATTACK', 'It has no attack.');
  if (e.frozen) return fail('CANNOT_ATTACK', 'It is paralyzed.');
  if (e.reloading) return fail('CANNOT_ATTACK', 'It is reloading.');
  if (e.attacksThisTurn >= allowedAttacks(e)) {
    return fail('CANNOT_ATTACK', 'It already attacked this turn.');
  }
  if (e.summoningSick) return fail('CANNOT_ATTACK', 'It was just played.');
  return null;
}

/** Why `attacker` cannot attack `defender`, or null if it can (rules §6.2). */
export function defenderProblem(
  state: GameState,
  player: PlayerId,
  attackerUid: number,
  defenderUid: number,
): Check {
  const d = findEntity(state, defenderUid);
  if (!d) return fail('UNKNOWN_ENTITY', `No entity ${defenderUid}.`);
  if (d.owner === player || !inPlay(d)) return fail('INVALID_TARGET', 'Attack an enemy.');
  if (has(d, 'stealth')) return fail('INVALID_TARGET', 'Stealthed characters cannot be attacked.');
  const attacker = ent(state, attackerUid);
  if (
    d.kind === 'hero' &&
    has(attacker, 'rush') &&
    !has(attacker, 'charge') &&
    attacker.enteredThisTurn
  ) {
    return fail('INVALID_TARGET', 'Rush minions can only attack minions this turn.');
  }
  if (attacker.challengedBy !== null) {
    // Answering a challenge goes past Guard.
    if (attacker.challengedBy === d.uid) return null;
    return fail('INVALID_TARGET', 'It must attack the minion that challenged it.');
  }
  const guards = boardOf(state, d.owner).filter((m) => has(m, 'guard') && !has(m, 'stealth'));
  if (guards.length > 0 && !guards.some((m) => m.uid === d.uid)) {
    return fail('MUST_ATTACK_GUARD', 'A Guard minion must be attacked first.');
  }
  return null;
}

function checkAttack(state: GameState, a: Extract<Action, { type: 'Attack' }>): Check {
  return (
    checkTurn(state, a.player) ??
    attackerProblem(state, a.player, a.attacker) ??
    defenderProblem(state, a.player, a.attacker, a.defender)
  );
}

/** Why the hero power cannot be used at all right now, or null (ignores the target choice). */
export function heroPowerProblem(state: GameState, player: PlayerId): Check {
  const p = state.players[player];
  const power = heroPowerOf(state, player);
  if (p.heroPowerUsed) return fail('HERO_POWER_USED', 'Hero power already used this turn.');
  if (p.spirit < heroPowerCost(state, player))
    return fail('NOT_ENOUGH_SPIRIT', 'Not enough spirit.');
  if (power.strike && heroOf(state, player).frozen) {
    return fail('CANNOT_ATTACK', 'Your hero is paralyzed.');
  }
  if (power.needsVisibleEnemyHero && has(heroOf(state, otherPlayer(player)), 'stealth')) {
    return fail('INVALID_TARGET', 'The enemy hero is stealthed.');
  }
  return null;
}

/** Why `target` is not valid for the player's hero power, or null. */
export function heroPowerTargetProblem(
  state: GameState,
  player: PlayerId,
  target: number | undefined,
): Check {
  const power = heroPowerOf(state, player);
  const problem = checkTarget(state, player, power.targeting, power.validTargets, target);
  if (problem || target === undefined) return problem;
  const p = state.players[player];
  if (power.strike) return defenderProblem(state, player, p.heroUid, target);
  if (power.maxTargetHealth !== undefined && ent(state, target).health > power.maxTargetHealth) {
    return fail('INVALID_TARGET', `Choose one with ${power.maxTargetHealth} or less Health.`);
  }
  if (
    power.effects.some((e) => e.action.type === 'buff_until_next_turn') &&
    hasTempBuff(ent(state, target))
  ) {
    return fail('INVALID_TARGET', 'It is already affected.');
  }
  if (
    power.heroNotTwiceInARow &&
    target === p.heroUid &&
    p.lastHeroVanishTurn !== null &&
    state.turn - p.lastHeroVanishTurn <= 2
  ) {
    return fail('INVALID_TARGET', 'Your hero was chosen last turn.');
  }
  return null;
}

export function heroPowerOf(state: GameState, player: PlayerId): HeroPowerDefinition {
  const power = state.heroPowers[state.players[player].heroPowerId];
  if (!power) throw new Error('engine bug: unknown hero power');
  return power;
}

export function heroPowerCost(state: GameState, player: PlayerId): number {
  return state.players[player].heroPowerCost ?? heroPowerOf(state, player).cost;
}

function checkHeroPower(state: GameState, a: Extract<Action, { type: 'HeroPower' }>): Check {
  return (
    checkTurn(state, a.player) ??
    heroPowerProblem(state, a.player) ??
    heroPowerTargetProblem(state, a.player, a.target)
  );
}

function check(state: GameState, a: Action): Check {
  if (state.phase === 'over') return fail('GAME_OVER', 'The game is over.');
  switch (a.type) {
    case 'Mulligan':
      return checkMulligan(state, a);
    case 'PlayCard':
      return checkPlayCard(state, a);
    case 'Attack':
      return checkAttack(state, a);
    case 'HeroPower':
      return checkHeroPower(state, a);
    case 'EndTurn':
      return checkTurn(state, a.player);
    case 'Concede':
      return null;
  }
}

// ---------------------------------------------------------------------------
// Resolution: runs on a private copy, after validation passed.
// ---------------------------------------------------------------------------

function resolveMulligan(ctx: Ctx, a: Extract<Action, { type: 'Mulligan' }>): void {
  const { state } = ctx;
  const p = state.players[a.player];
  // Rules §3.5: set aside, draw replacements, then shuffle the set-aside cards back.
  for (const uid of a.uids) {
    const slot = p.hand.indexOf(uid);
    const replacement = p.deck[0];
    if (replacement === undefined) break;
    const e = ent(state, replacement);
    moveTo(state, e, 'hand', slot);
    p.hand.splice(p.hand.indexOf(uid), 1);
    emit(ctx, { type: 'CardDrawn', player: a.player, uid: e.uid, cardId: e.cardId });
  }
  for (const uid of a.uids) moveTo(state, ent(state, uid), 'deck');
  if (a.uids.length > 0) shuffle(state.rng, p.deck);
  p.mulliganDone = true;
  emit(ctx, {
    type: 'MulliganDone',
    player: a.player,
    count: a.uids.length,
    replacedUids: [...a.uids],
  });

  if (!state.players[0].mulliganDone || !state.players[1].mulliganDone) return;

  state.phase = 'playing';
  emit(ctx, {
    type: 'GameStarted',
    firstPlayer: state.firstPlayer,
    seed: state.seed,
    classes: [state.players[0].class, state.players[1].class],
  });
  const second = otherPlayer(state.firstPlayer);
  addToHand(ctx, second, COIN_CARD_ID, false);
  startTurn(ctx, state.firstPlayer);
}

function resolvePlayCard(ctx: Ctx, a: Extract<Action, { type: 'PlayCard' }>): void {
  const { state } = ctx;
  const p = state.players[a.player];
  const card = ent(state, a.uid);
  const cardDef = def(state, card.cardId ?? '');
  const target = a.target ?? null;
  const target2 = a.target2 ?? null;

  p.spirit -= cardDef.cost;
  emit(ctx, { type: 'SpiritChanged', player: a.player, current: p.spirit, max: p.maxSpirit });
  emit(ctx, {
    type: 'CardPlayed',
    player: a.player,
    uid: card.uid,
    cardId: cardDef.id,
    position: a.position ?? null,
    target,
    target2,
    faceDown: cardDef.type === 'trap',
  });

  if (cardDef.type === 'minion') {
    const position = a.position ?? p.board.length;
    enterBoard(state, card, position);
    emit(ctx, {
      type: 'MinionSummoned',
      player: a.player,
      uid: card.uid,
      cardId: cardDef.id,
      position,
      source: 'played',
    });
    if (hasTrigger(state, card, 'kiai')) {
      emit(ctx, { type: 'KiaiTriggered', uid: card.uid, target });
      runTrigger(ctx, 'kiai', {
        source: card.uid,
        owner: a.player,
        chosen: target,
        isSpell: false,
      });
    }
    if (has(card, 'duel') && target !== null && fight(ctx, card.uid, target)) {
      if (hasTrigger(state, card, 'victory')) {
        emit(ctx, { type: 'VictoryTriggered', uid: card.uid });
        runTrigger(ctx, 'victory', {
          source: card.uid,
          owner: a.player,
          chosen: target,
          isSpell: false,
        });
      }
    }
    return;
  }

  if (cardDef.type === 'trap') {
    if (target !== null) attachTrap(ctx, card, ent(state, target));
    return;
  }

  moveTo(state, card, 'graveyard');
  // Keep the spell out of the graveyard list until it has resolved (rules §5.3).
  p.graveyard.pop();
  emit(ctx, { type: 'SpellCast', player: a.player, uid: card.uid, cardId: cardDef.id, target });
  const ec = {
    source: card.uid,
    owner: a.player,
    chosen: target,
    chosen2: target2,
    isSpell: true,
  };
  runTrigger(ctx, 'on_cast', ec);
  SPELL_SCRIPTS[cardDef.id]?.(ctx, ec);
  p.graveyard.push(card.uid);
}

function resolveHeroPower(ctx: Ctx, a: Extract<Action, { type: 'HeroPower' }>): void {
  const { state } = ctx;
  const p = state.players[a.player];
  const power = heroPowerOf(state, a.player);
  const target = a.target ?? null;
  p.spirit -= heroPowerCost(state, a.player);
  p.heroPowerUsed = true;
  emit(ctx, { type: 'SpiritChanged', player: a.player, current: p.spirit, max: p.maxSpirit });
  emit(ctx, { type: 'HeroPowerUsed', player: a.player, powerId: power.id, target });
  if (power.heroNotTwiceInARow && target === p.heroUid) p.lastHeroVanishTurn = state.turn;
  if (power.strike && target !== null) performAttack(ctx, p.heroUid, target, power.strike);
  runEffects(ctx, power.effects, 'hero_power', {
    source: p.heroUid,
    owner: a.player,
    chosen: target,
    isSpell: false,
  });
}

/** The target is checked as chosen; a staggering minion then attacks any legal one. */
function resolveAttack(ctx: Ctx, a: Extract<Action, { type: 'Attack' }>): void {
  const { state } = ctx;
  const attacker = ent(state, a.attacker);
  let defender = a.defender;
  if (!attacker.silenced && STAGGERING.has(attacker.cardId ?? '')) {
    const legal = charactersInPlay(state, a.player)
      .map((e) => e.uid)
      .filter((uid) => !defenderProblem(state, a.player, a.attacker, uid));
    defender = pick(state.rng, legal) ?? defender;
  }
  performAttack(ctx, a.attacker, defender);
}

/**
 * Applies one action. Never throws for bad input and never mutates `state`: on success it returns
 * a new state plus every event produced, in order (03-architecture.md §4.1).
 */
export function applyAction(state: GameState, input: unknown): ApplyResult {
  const action = parseAction(input);
  if (!action) return { ok: false, error: fail('INVALID_ACTION', 'Malformed action.') };
  const problem = check(state, action);
  if (problem) return { ok: false, error: problem };

  const ctx: Ctx = { state: cloneState(state), events: [] };
  switch (action.type) {
    case 'Mulligan':
      resolveMulligan(ctx, action);
      break;
    case 'PlayCard':
      resolvePlayCard(ctx, action);
      break;
    case 'Attack':
      resolveAttack(ctx, action);
      break;
    case 'HeroPower':
      resolveHeroPower(ctx, action);
      break;
    case 'EndTurn':
      endTurn(ctx);
      break;
    case 'Concede':
      endGame(ctx, otherPlayer(action.player));
      break;
  }
  // Rules §4.2: after every action, death check then game over check.
  if (ctx.state.phase === 'playing') settle(ctx);
  return { ok: true, state: ctx.state, events: ctx.events };
}

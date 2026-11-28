import { COIN_CARD_ID, HERO_POWER_COST, HERO_POWER_DAMAGE, MAX_BOARD_SIZE } from './constants.ts';
import {
  allowedAttacks,
  boardOf,
  dealDamage,
  def,
  emit,
  endGame,
  endTurn,
  ent,
  enterBoard,
  findEntity,
  has,
  hasTrigger,
  heroOf,
  inPlay,
  loseKeyword,
  moveTo,
  newCardEntity,
  runTrigger,
  settle,
  startTurn,
  validTargets,
  type Ctx,
} from './mechanics.ts';
import { shuffle } from './rng.ts';
import { cloneState, otherPlayer } from './state.ts';
import type { Action, ApplyResult, EngineError, ErrorCode, GameState, PlayerId } from './types.ts';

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
      const { uid, position, target } = a;
      if (!isUid(uid) || !isOptUid(target)) return null;
      if (position !== undefined && !(typeof position === 'number' && Number.isInteger(position))) {
        return null;
      }
      const action: Action = { type: 'PlayCard', player, uid };
      if (position !== undefined) action.position = position;
      if (target !== undefined) action.target = target;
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
  mode: 'none' | 'required' | 'optional_if_any',
  filter: Parameters<typeof validTargets>[2] | undefined,
  target: number | undefined,
): Check {
  if (mode === 'none' || !filter) {
    return target === undefined ? null : fail('INVALID_TARGET', 'This card takes no target.');
  }
  const options = validTargets(state, player, filter);
  if (target === undefined) {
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
  if (cardDef.cost > p.mana) return fail('NOT_ENOUGH_MANA', 'Not enough mana.');
  if (cardDef.type === 'minion') {
    if (p.board.length >= MAX_BOARD_SIZE) return fail('BOARD_FULL', 'Your board is full.');
    if (a.position === undefined || a.position < 0 || a.position > p.board.length) {
      return fail('INVALID_POSITION', `Position must be between 0 and ${p.board.length}.`);
    }
  } else if (a.position !== undefined) {
    return fail('INVALID_POSITION', 'Spells are not placed on the board.');
  }
  return checkTarget(state, a.player, cardDef.targeting, cardDef.validTargets, a.target);
}

/** Why `uid` cannot attack right now, or null if it can (rules §6.1). */
export function attackerProblem(state: GameState, player: PlayerId, uid: number): Check {
  const e = findEntity(state, uid);
  if (!e) return fail('UNKNOWN_ENTITY', `No entity ${uid}.`);
  if (e.owner !== player || !inPlay(e)) return fail('CANNOT_ATTACK', 'That cannot attack.');
  if (e.attack <= 0) return fail('CANNOT_ATTACK', 'It has no attack.');
  if (e.frozen) return fail('CANNOT_ATTACK', 'It is frozen.');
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
  if (has(d, 'stealth')) return fail('INVALID_TARGET', 'Stealthed minions cannot be attacked.');
  const attacker = ent(state, attackerUid);
  if (
    d.kind === 'hero' &&
    has(attacker, 'rush') &&
    !has(attacker, 'charge') &&
    attacker.enteredThisTurn
  ) {
    return fail('INVALID_TARGET', 'Rush minions can only attack minions this turn.');
  }
  const taunts = boardOf(state, d.owner).filter((m) => has(m, 'taunt') && !has(m, 'stealth'));
  if (taunts.length > 0 && !taunts.some((m) => m.uid === d.uid)) {
    return fail('MUST_ATTACK_TAUNT', 'A Taunt minion must be attacked first.');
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

function checkHeroPower(state: GameState, a: Extract<Action, { type: 'HeroPower' }>): Check {
  const turn = checkTurn(state, a.player);
  if (turn) return turn;
  const p = state.players[a.player];
  if (p.heroPowerUsed) return fail('HERO_POWER_USED', 'Hero power already used this turn.');
  if (p.mana < HERO_POWER_COST) return fail('NOT_ENOUGH_MANA', 'Not enough mana.');
  return checkTarget(state, a.player, 'required', 'any_character', a.target);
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
  emit(ctx, { type: 'GameStarted', firstPlayer: state.firstPlayer, seed: state.seed });
  const second = otherPlayer(state.firstPlayer);
  const coin = newCardEntity(state, COIN_CARD_ID, second, 'hand');
  state.players[second].hand.push(coin.uid);
  emit(ctx, { type: 'CardGenerated', player: second, uid: coin.uid, cardId: COIN_CARD_ID });
  startTurn(ctx, state.firstPlayer);
}

function resolvePlayCard(ctx: Ctx, a: Extract<Action, { type: 'PlayCard' }>): void {
  const { state } = ctx;
  const p = state.players[a.player];
  const card = ent(state, a.uid);
  const cardDef = def(state, card.cardId ?? '');
  const target = a.target ?? null;

  p.mana -= cardDef.cost;
  emit(ctx, { type: 'ManaChanged', player: a.player, current: p.mana, max: p.maxMana });
  emit(ctx, {
    type: 'CardPlayed',
    player: a.player,
    uid: card.uid,
    cardId: cardDef.id,
    position: a.position ?? null,
    target,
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
    if (hasTrigger(state, card, 'battlecry')) {
      emit(ctx, { type: 'BattlecryTriggered', uid: card.uid, target });
      runTrigger(ctx, 'battlecry', {
        source: card.uid,
        owner: a.player,
        chosen: target,
        isSpell: false,
      });
    }
    return;
  }

  moveTo(state, card, 'graveyard');
  // Keep the spell out of the graveyard list until it has resolved (rules §5.3).
  p.graveyard.pop();
  emit(ctx, { type: 'SpellCast', player: a.player, uid: card.uid, cardId: cardDef.id, target });
  runTrigger(ctx, 'on_cast', { source: card.uid, owner: a.player, chosen: target, isSpell: true });
  p.graveyard.push(card.uid);
}

function resolveAttack(ctx: Ctx, a: Extract<Action, { type: 'Attack' }>): void {
  const { state } = ctx;
  const attacker = ent(state, a.attacker);
  const defender = ent(state, a.defender);
  emit(ctx, { type: 'AttackDeclared', attacker: attacker.uid, defender: defender.uid });
  attacker.attacksThisTurn += 1;
  loseKeyword(ctx, attacker, 'stealth');
  // Rules §6.3: both deal damage at the same time, so read both values first.
  const toDefender = attacker.attack;
  const toAttacker = defender.attack;
  dealDamage(ctx, attacker.uid, defender.uid, toDefender);
  dealDamage(ctx, defender.uid, attacker.uid, toAttacker);
}

function resolveHeroPower(ctx: Ctx, a: Extract<Action, { type: 'HeroPower' }>): void {
  const { state } = ctx;
  const p = state.players[a.player];
  const target = a.target as number;
  p.mana -= HERO_POWER_COST;
  p.heroPowerUsed = true;
  emit(ctx, { type: 'ManaChanged', player: a.player, current: p.mana, max: p.maxMana });
  emit(ctx, { type: 'HeroPowerUsed', player: a.player, target });
  dealDamage(ctx, heroOf(state, a.player).uid, target, HERO_POWER_DAMAGE);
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

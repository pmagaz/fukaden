import { MAX_BOARD_SIZE, MAX_HAND_SIZE, MAX_SPIRIT, MAX_TRAPS } from './constants.ts';
import type { Action, GameEvent, GameState, Zone } from './types.ts';

const inPlayZone = (z: Zone) => z === 'hero' || z === 'board';

/**
 * Checks the invariants from 09-agent-playbook.md §5. Returns human-readable problems; an empty
 * list means the state is sound. Used by tests and the bot-vs-bot simulator.
 */
export function checkInvariants(state: GameState): string[] {
  const problems: string[] = [];
  const seen = new Map<number, Zone>();

  for (const p of state.players) {
    const tag = `player ${p.id}`;
    if (p.hand.length > MAX_HAND_SIZE) problems.push(`${tag}: ${p.hand.length} cards in hand`);
    if (p.board.length > MAX_BOARD_SIZE) problems.push(`${tag}: ${p.board.length} minions`);
    if (p.spirit < 0 || p.spirit > MAX_SPIRIT) problems.push(`${tag}: spirit ${p.spirit}`);
    if (p.maxSpirit < 0 || p.maxSpirit > MAX_SPIRIT)
      problems.push(`${tag}: max spirit ${p.maxSpirit}`);

    const zones: [Zone, number[]][] = [
      ['deck', p.deck],
      ['hand', p.hand],
      ['board', p.board],
      ['graveyard', p.graveyard],
      ['trap', p.traps],
    ];
    for (const [zone, list] of zones) {
      for (const uid of list) {
        const e = state.entities[uid];
        if (!e) {
          problems.push(`${tag}: unknown uid ${uid} in ${zone}`);
          continue;
        }
        if (seen.has(uid)) problems.push(`uid ${uid} is in ${seen.get(uid)} and ${zone}`);
        seen.set(uid, zone);
        if (e.zone !== zone) problems.push(`uid ${uid} listed in ${zone} but tagged ${e.zone}`);
        if (e.owner !== p.id) problems.push(`uid ${uid} in ${tag}'s ${zone} has another owner`);
        if (zone === 'board' && (e.health <= 0 || e.markedToDie)) {
          problems.push(`dead minion ${uid} still on the board`);
        }
      }
    }
    if (p.traps.length > MAX_TRAPS) problems.push(`${tag}: ${p.traps.length} Traps`);
    for (const uid of p.board) {
      const by = state.entities[uid]?.challengedBy ?? null;
      const challenger = by === null ? null : state.entities[by];
      if (challenger && (challenger.zone !== 'board' || challenger.owner === p.id)) {
        problems.push(`minion ${uid} is challenged by ${by}, which is not an enemy on the board`);
      }
    }
    const hosts = [p.heroUid, ...p.board];
    for (const uid of p.traps) {
      const n = hosts.filter((h) => state.entities[h]?.trapUid === uid).length;
      if (n !== 1) problems.push(`${tag}: Trap ${uid} has ${n} hosts`);
    }
    const heroEntity = state.entities[p.heroUid];
    if (!heroEntity || heroEntity.kind !== 'hero') problems.push(`${tag}: hero missing`);
    else if (heroEntity.health > heroEntity.maxHealth)
      problems.push(`${tag}: hero health above max`);
  }

  for (const e of state.entities) {
    if (e.trapUid !== null) {
      if (!inPlayZone(e.zone)) problems.push(`uid ${e.uid} has a Trap but is not in play`);
      if (state.entities[e.trapUid]?.zone !== 'trap') {
        problems.push(`uid ${e.uid} has a Trap that is not attached`);
      }
    }
    if (e.kind === 'hero') {
      if (e.zone !== 'hero') problems.push(`hero ${e.uid} left the hero zone`);
    } else if (!seen.has(e.uid)) {
      problems.push(`uid ${e.uid} is in no zone`);
    }
  }

  if (state.phase === 'over' && state.result.status === 'ongoing') {
    problems.push('game over without a result');
  }
  if (state.phase !== 'over' && state.result.status !== 'ongoing') {
    problems.push('result set while the game is running');
  }
  return problems;
}

/** Rules about one step that a single state cannot show (phase 6b.13). */
export function checkTransition(
  before: GameState,
  action: Action,
  events: readonly GameEvent[],
): string[] {
  const problems: string[] = [];
  for (const e of events) {
    if (e.type === 'AttackDeclared' && before.entities[e.attacker]?.reloading) {
      problems.push(`reloading minion ${e.attacker} attacked`);
    }
  }
  if (action.type === 'HeroPower') {
    const p = before.players[action.player];
    if (
      p.heroPowerId === 'vanish' &&
      action.target === p.heroUid &&
      p.lastHeroVanishTurn !== null &&
      before.turn - p.lastHeroVanishTurn <= 2
    ) {
      problems.push(`player ${p.id} chose the hero with Vanish on two own turns in a row`);
    }
  }
  return problems;
}

import { HERO_HEALTH, MAX_BOARD_SIZE, MAX_HAND_SIZE, MAX_MANA } from './constants.ts';
import type { GameState, Zone } from './types.ts';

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
    if (p.mana < 0 || p.mana > MAX_MANA) problems.push(`${tag}: mana ${p.mana}`);
    if (p.maxMana < 0 || p.maxMana > MAX_MANA) problems.push(`${tag}: max mana ${p.maxMana}`);

    const zones: [Zone, number[]][] = [
      ['deck', p.deck],
      ['hand', p.hand],
      ['board', p.board],
      ['graveyard', p.graveyard],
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
    const heroEntity = state.entities[p.heroUid];
    if (!heroEntity || heroEntity.kind !== 'hero') problems.push(`${tag}: hero missing`);
    else if (heroEntity.health > HERO_HEALTH) problems.push(`${tag}: hero health above max`);
  }

  for (const e of state.entities) {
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

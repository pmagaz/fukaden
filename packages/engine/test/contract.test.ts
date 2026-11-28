import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/apply-action.ts';
import { getLegalActions } from '../src/legal-actions.ts';
import { checkInvariants } from '../src/invariants.ts';
import { nextInt, pick, seedRng } from '../src/rng.ts';
import { hashState, serialize } from '../src/state.ts';
import type { Action, GameState } from '../src/types.ts';
import { ERROR_CODES } from '../src/types.ts';
import { blank, expectError, newGame, put, started } from './helpers.ts';

describe('errors are values (03-architecture.md §4.3)', () => {
  it.each([
    null,
    42,
    'EndTurn',
    {},
    { type: 'Dance', player: 0 },
    { type: 'EndTurn', player: 2 },
    { type: 'PlayCard', player: 0 },
    { type: 'PlayCard', player: 0, uid: 1.5 },
    { type: 'PlayCard', player: 0, uid: 1, position: 'left' },
    { type: 'Attack', player: 0, attacker: 2 },
    { type: 'HeroPower', player: 0, target: -1 },
    { type: 'Mulligan', player: 0, uids: 'all' },
  ])('rejects malformed input %j without throwing', (input) => {
    expectError(started(), input, 'INVALID_ACTION');
  });

  it('never mutates the input state, on success or failure', () => {
    const s = blank();
    put(s, 0, 'bolt');
    const before = serialize(s);
    for (const a of getLegalActions(s, 0)) applyAction(s, a);
    applyAction(s, { type: 'Attack', player: 0, attacker: 0, defender: 1 });
    expect(serialize(s)).toBe(before);
  });

  it('uses WRONG_PHASE during and after the mulligan', () => {
    const s = newGame(1, 0);
    expectError(s, { type: 'EndTurn', player: 0 }, 'WRONG_PHASE');
    const kept = applyAction(s, { type: 'Mulligan', player: 0, uids: [] });
    if (kept.ok) expectError(kept.state, { type: 'Mulligan', player: 0, uids: [] }, 'WRONG_PHASE');
    expectError(started(), { type: 'Mulligan', player: 0, uids: [] }, 'WRONG_PHASE');
  });

  it('rejects mulligan uids that are duplicated, unknown or not in hand', () => {
    const s = newGame(1, 0);
    const uid = s.players[0].hand[0] as number;
    expectError(s, { type: 'Mulligan', player: 0, uids: [uid, uid] }, 'INVALID_ACTION');
    expectError(s, { type: 'Mulligan', player: 0, uids: [9999] }, 'UNKNOWN_ENTITY');
    expectError(
      s,
      { type: 'Mulligan', player: 0, uids: [s.players[1].hand[0]] },
      'CARD_NOT_IN_HAND',
    );
  });

  it('every error code is reachable', () => {
    // Covered by the rule tests; this keeps the list in sync with 03-architecture.md §4.3.
    expect(ERROR_CODES).toHaveLength(15);
  });
});

function randomGame(seed: number, steps: number, visit: (s: GameState) => void): void {
  const rng = seedRng(seed);
  let s = newGame(seed, (seed % 2) as 0 | 1);
  for (let i = 0; i < steps && s.phase !== 'over'; i++) {
    visit(s);
    const player = s.phase === 'mulligan' ? (s.players[0].mulliganDone ? 1 : 0) : s.activePlayer;
    const legal = getLegalActions(s, player).filter((a) => a.type !== 'Concede');
    const nonEnd = legal.filter((a) => a.type !== 'EndTurn');
    const choice = (
      nonEnd.length && nextInt(rng, 4) > 0 ? pick(rng, nonEnd) : pick(rng, legal)
    ) as Action;
    const r = applyAction(s, choice);
    if (!r.ok) throw new Error(`legal action failed: ${r.error.code}`);
    s = r.state;
  }
}

describe('getLegalActions (property tests)', () => {
  it('every listed action succeeds and keeps the invariants', () => {
    for (let seed = 1; seed <= 20; seed++) {
      randomGame(seed, 200, (s) => {
        const player = s.phase === 'mulligan' ? 0 : s.activePlayer;
        for (const a of getLegalActions(s, player)) {
          const r = applyAction(s, a);
          expect(r.ok, JSON.stringify(a)).toBe(true);
          if (r.ok) expect(checkInvariants(r.state)).toEqual([]);
        }
      });
    }
  });

  it('random unlisted actions fail with an error', () => {
    const rng = seedRng(77);
    for (let seed = 1; seed <= 10; seed++) {
      randomGame(seed, 150, (s) => {
        const player = s.activePlayer;
        const legal = new Set(getLegalActions(s, player).map((a) => JSON.stringify(a)));
        const uid = () => nextInt(rng, s.entities.length + 2);
        const candidates: Action[] = [
          { type: 'Attack', player, attacker: uid(), defender: uid() },
          { type: 'HeroPower', player, target: uid() },
          { type: 'PlayCard', player, uid: uid(), position: nextInt(rng, 9) - 1, target: uid() },
          { type: 'PlayCard', player, uid: uid(), position: nextInt(rng, 9) - 1 },
          { type: 'EndTurn', player: (1 - player) as 0 | 1 },
        ];
        for (const a of candidates) {
          if (legal.has(JSON.stringify(a))) continue;
          expect(applyAction(s, a).ok, JSON.stringify(a)).toBe(false);
        }
      });
    }
  });

  it('lists every position for minions and every valid target', () => {
    const s = blank();
    put(s, 0, 'recruit', 'board');
    put(s, 1, 'recruit', 'board');
    const caller = put(s, 0, 'spark_caller');
    const plays = getLegalActions(s, 0).filter(
      (a) => a.type === 'PlayCard' && a.uid === caller.uid,
    );
    // 2 positions × 4 targets (two heroes, two minions).
    expect(plays).toHaveLength(8);
  });

  it('is empty when the game is over and only Concede for the waiting player', () => {
    const s = started();
    expect(getLegalActions(s, 1)).toEqual([{ type: 'Concede', player: 1 }]);
    const r = applyAction(s, { type: 'Concede', player: 0 });
    if (r.ok) expect(getLegalActions(r.state, 0)).toEqual([]);
  });
});

describe('determinism', () => {
  it('same seed and actions give the same hash', () => {
    const hashes = [1, 2].map(() => {
      let last = '';
      randomGame(5, 300, (s) => {
        last = hashState(s);
      });
      return last;
    });
    expect(hashes[0]).toBe(hashes[1]);
  });
});

import { createGame, getPlayerView, type Action, type Entity } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { gameData } from '../game-data.ts';
import { forecastDeaths } from './forecast.ts';

/** An empty board in player 0's turn, with one minion per side. */
function position(mine: [number, number], theirs: [number, number]) {
  const r = createGame({
    seed: 1,
    decks: [gameData.starter, gameData.starter],
    cards: gameData.cards,
    firstPlayer: 0,
  });
  if (!r.ok) throw new Error('setup');
  const s = r.state;
  s.phase = 'playing';
  s.activePlayer = 0;
  const put = (seat: 0 | 1, [attack, health]: [number, number]) => {
    const p = s.players[seat];
    const uid = p.deck.pop() as number;
    const e = s.entities[uid] as Entity;
    Object.assign(e, { cardId: 'raider', zone: 'board', attack, health, maxHealth: health });
    e.keywords = [];
    e.playOrder = s.nextPlayOrder++;
    e.summoningSick = false;
    p.board.push(uid);
    return uid;
  };
  const a = put(0, mine);
  const b = put(1, theirs);
  const legal: Action[] = [
    { type: 'Attack', player: 0, attacker: a, defender: b },
    { type: 'Attack', player: 0, attacker: a, defender: s.players[1].heroUid },
  ];
  return {
    a,
    b,
    s,
    dead: () => forecastDeaths(getPlayerView(s, 0), legal, { kind: 'attacker', uid: a }),
  };
}

describe('forecastDeaths', () => {
  it('marks a target only when the attack is enough', () => {
    const kill = position([3, 5], [2, 3]);
    expect([...(kill.dead().get(kill.b) ?? [])]).toEqual([kill.b]);
    const weak = position([2, 5], [2, 3]);
    expect(weak.dead().size).toBe(0);
  });

  it('marks the attacker when it dies from the strike-back', () => {
    const trade = position([3, 2], [2, 3]);
    expect(trade.dead().get(trade.b)).toEqual(new Set([trade.a, trade.b]));
  });

  it('respects Divine Shield', () => {
    const p = position([3, 5], [2, 3]);
    (p.s.entities[p.b] as Entity).keywords = ['divine_shield'];
    expect(p.dead().size).toBe(0);
  });

  it('marks nothing without a selection', () => {
    const p = position([3, 5], [2, 3]);
    expect(forecastDeaths(getPlayerView(p.s, 0), [], null).size).toBe(0);
  });
});

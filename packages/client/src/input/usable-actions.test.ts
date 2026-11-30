import type { Action, PlayerView } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { usableActions } from './usable-actions.ts';

const view = (turn: number, activePlayer: number, phase = 'playing') =>
  ({ turn, activePlayer, phase }) as unknown as PlayerView;
const attack: Action = { type: 'Attack', player: 0, attacker: 1, defender: 2 };
const legal: Action[] = [attack, { type: 'EndTurn', player: 0 }];

describe('usableActions', () => {
  it('allows everything legal when the board is still', () => {
    const still = { view: view(3, 0), shownView: view(3, 0), animating: false, legal };
    expect(usableActions(still, 0)).toBe(legal);
  });

  it('allows only attacks while the board animates the own turn', () => {
    const busy = { view: view(3, 0), shownView: view(3, 0), animating: true, legal };
    expect(usableActions(busy, 0)).toEqual([attack]);
  });

  it('allows nothing while the board still shows another turn, or the game is over', () => {
    const busy = { view: view(5, 0), animating: true, legal };
    expect(usableActions({ ...busy, shownView: view(4, 1) }, 0)).toBeNull();
    expect(usableActions({ ...busy, shownView: view(3, 0) }, 0)).toBeNull();
    expect(usableActions({ ...busy, shownView: null }, 0)).toBeNull();
    const over = { ...busy, view: view(5, 0, 'over'), shownView: view(5, 0) };
    expect(usableActions(over, 0)).toBeNull();
  });
});

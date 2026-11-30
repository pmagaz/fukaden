import type { Action, PlayerView } from '@card-game/engine';

interface State {
  view: PlayerView | null;
  shownView: PlayerView | null;
  animating: boolean;
  legal: readonly Action[];
}

/**
 * What the player may do now. While the board animates: only attack, and only in the turn that the
 * board shows. The rules are ahead of the board, so such an attack counts at once and its animation
 * waits in the queue. `null`: nothing at all.
 */
export function usableActions(
  { view, shownView, animating, legal }: State,
  me: number,
): readonly Action[] | null {
  if (!animating) return legal;
  const myTurn = (v: PlayerView | null) => v?.phase === 'playing' && v.activePlayer === me;
  if (!myTurn(view) || !myTurn(shownView) || view?.turn !== shownView?.turn) return null;
  return legal.filter((a) => a.type === 'Attack');
}

import type { PlayerView } from '@card-game/engine';

interface Props {
  view: PlayerView;
  onPlayAgain: () => void;
  onMenu: () => void;
}

export function GameOverOverlay({ view, onPlayAgain, onMenu }: Props) {
  const r = view.result;
  const title =
    r.status === 'draw'
      ? 'Draw'
      : r.status === 'win' && r.winner === view.viewer
        ? 'Victory'
        : 'Defeat';
  return (
    <div className="overlay" role="dialog" aria-label="Game over">
      <h2 className="overlay__title">{title}</h2>
      <p className="overlay__hint">Game ended on turn {view.turn}.</p>
      <div className="menu__actions">
        <button type="button" className="menu__button" onClick={onPlayAgain}>
          Play again
        </button>
        <button type="button" className="menu__button menu__button--secondary" onClick={onMenu}>
          Main menu
        </button>
      </div>
    </div>
  );
}

import type { PlayerView } from '@card-game/engine';
import { MenuButton } from './menu-button.tsx';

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
        <MenuButton
          label="Play again"
          onClick={onPlayAgain}
          top={{ cls: 'archer', type: 'minion' }}
        />
        <MenuButton label="Main menu" onClick={onMenu} top={{ cls: null, type: 'minion' }} />
      </div>
    </div>
  );
}

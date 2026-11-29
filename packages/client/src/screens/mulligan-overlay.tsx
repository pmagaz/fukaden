import type { PlayerView } from '@card-game/engine';
import { useState } from 'react';
import { gameData } from '../game-data.ts';
import { CardFace } from './card-face.tsx';
import { MenuButton } from './menu-button.tsx';

interface Props {
  view: PlayerView;
  onConfirm: (uids: number[]) => void;
}

export function MulliganOverlay({ view, onConfirm }: Props) {
  const [replace, setReplace] = useState<Set<number>>(new Set());
  const me = view.players[view.viewer];
  const goingFirst = view.firstPlayer === view.viewer;

  if (me.mulliganDone) {
    return (
      <div className="overlay" role="dialog" aria-label="Mulligan">
        <p className="overlay__hint">Waiting for the opponent…</p>
      </div>
    );
  }

  const toggle = (uid: number) =>
    setReplace((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });

  return (
    <div className="overlay" role="dialog" aria-label="Mulligan">
      <h2 className="overlay__title">Starting hand</h2>
      <p className="overlay__hint">
        {goingFirst ? 'You go first.' : 'You go second and get The Coin.'} Select cards to replace.
      </p>
      <div className="mulligan__cards">
        {view.hand.map((e) => {
          const card = e.cardId ? gameData.db[e.cardId] : undefined;
          if (!card) return null;
          const selected = replace.has(e.uid);
          return (
            <button
              key={e.uid}
              type="button"
              className={`mulligan__card${selected ? ' mulligan__card--replace' : ''}`}
              aria-pressed={selected}
              aria-label={`${card.name}${selected ? ' (replace)' : ''}`}
              onClick={() => toggle(e.uid)}
            >
              <CardFace card={card} />
              {selected && <span className="mulligan__mark">Replace</span>}
            </button>
          );
        })}
      </div>
      <MenuButton
        label={replace.size ? `Replace ${replace.size} and start` : 'Keep and start'}
        onClick={() => onConfirm([...replace])}
        top={{ cls: 'archer', type: 'minion' }}
      />
    </div>
  );
}

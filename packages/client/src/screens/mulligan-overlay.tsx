import type { PlayerView } from '@card-game/engine';
import { useState } from 'react';
import { TERMS, termsInText } from '../board/card-terms.ts';
import { gameData } from '../game-data.ts';
import { CardFace } from './card-face.tsx';
import { MenuButton } from './menu-button.tsx';

interface Props {
  view: PlayerView;
  onConfirm: (uids: number[]) => void;
}

export function MulliganOverlay({ view, onConfirm }: Props) {
  const [replace, setReplace] = useState<Set<number>>(new Set());
  /** The card whose keywords are being explained. */
  const [explained, setExplained] = useState<number | null>(null);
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
          const terms = termsInText(card.text);
          const tipId = `terms-${e.uid}`;
          const showTip = explained === e.uid && terms.length > 0;
          const selected = replace.has(e.uid);
          return (
            <button
              key={e.uid}
              type="button"
              className={`mulligan__card${selected ? ' mulligan__card--replace' : ''}`}
              aria-pressed={selected}
              aria-label={`${card.name}${selected ? ' (replace)' : ''}`}
              aria-describedby={showTip ? tipId : undefined}
              onClick={() => toggle(e.uid)}
              onFocus={(ev) => {
                // Not on a click: that only chooses the card.
                if (ev.currentTarget.matches(':focus-visible')) setExplained(e.uid);
              }}
              onBlur={() => setExplained(null)}
            >
              <CardFace card={card} onTextHover={(over) => setExplained(over ? e.uid : null)} />
              {selected && <span className="mulligan__mark">Replace</span>}
              {showTip && (
                <span id={tipId} role="tooltip" className="terms-tip">
                  {terms.map((id) => (
                    <span key={id}>
                      <strong>{TERMS[id].name}</strong> {TERMS[id].text}
                    </span>
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <MenuButton
        label={replace.size ? `Replace ${replace.size} and start` : 'Keep and start'}
        onClick={() => onConfirm([...replace])}
        sound="gameStarted"
        top={{ cls: 'archer', type: 'minion' }}
      />
    </div>
  );
}

import type { CardDefinition } from '@card-game/engine';
import { useId, useState } from 'react';
import { CARD_H, CARD_W } from '../board/board-layout.ts';
import { TERMS, termsInText, type TermId } from '../board/card-terms.ts';
import { CardPicture, useCardImage } from './card-picture.tsx';

interface Props {
  card: CardDefinition;
  selected: boolean;
  onToggle: () => void;
}

/** A card of the starting hand: click to replace it, hover to have its icons and text explained. */
export function MulliganCard({ card, selected, onToggle }: Props) {
  const image = useCardImage(card);
  const [terms, setTerms] = useState<readonly TermId[]>([]);
  const tipId = useId();
  const explain = (next: readonly TermId[]) =>
    setTerms((prev) => (prev.join() === next.join() ? prev : next));
  const showTip = terms.length > 0;

  return (
    <button
      type="button"
      data-sound="cardPlayed"
      className={`mulligan__card${selected ? ' mulligan__card--replace' : ''}`}
      aria-pressed={selected}
      aria-label={`${card.name}${selected ? ' (replace)' : ''}`}
      aria-describedby={showTip ? tipId : undefined}
      onClick={onToggle}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width - 0.5) * CARD_W;
        const y = ((e.clientY - r.top) / r.height - 0.5) * CARD_H;
        explain(image?.termsAt(x, y) ?? []);
      }}
      onPointerLeave={() => explain([])}
      onFocus={(e) => {
        // Not on a click: that only chooses the card.
        if (e.currentTarget.matches(':focus-visible')) explain(termsInText(card.text));
      }}
      onBlur={() => explain([])}
    >
      <CardPicture card={card} image={image} />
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
}

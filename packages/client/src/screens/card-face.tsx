import type { CSSProperties } from 'react';
import type { CardDefinition } from '@card-game/engine';
import { typeLine } from '../board/card-text.ts';
import { markKeywords } from '../board/keyword-markup.ts';
import { cardTop } from '../board/patterns.ts';
import { cssColor, paperColor } from '../board/theme.ts';
import { PatternBand } from './pattern-band.tsx';

/** DOM version of the abstract card face (mulligan screen). */
export function CardFace({
  card,
  onTextHover,
}: {
  card: CardDefinition;
  /** The pointer is over the rules text, or no longer is. */
  onTextHover?: (over: boolean) => void;
}) {
  const parts = markKeywords(card.text).split(/(<b>.*?<\/b>)/);
  return (
    <div
      className="card-face"
      style={
        {
          '--sheet': cssColor(paperColor(card)),
        } as CSSProperties
      }
    >
      <PatternBand top={cardTop(card)} />
      <span className="card-face__cost">{card.cost}</span>
      <span className="card-face__name">{card.name}</span>
      <span className="card-face__type">{typeLine(card)}</span>
      <span
        className="card-face__text"
        onPointerEnter={() => onTextHover?.(true)}
        onPointerLeave={() => onTextHover?.(false)}
      >
        {parts.map((p, i) =>
          p.startsWith('<b>') ? (
            <strong key={i}>{p.slice(3, -4)}</strong>
          ) : (
            <span key={i}>{p}</span>
          ),
        )}
      </span>
      {card.type === 'minion' && (
        <>
          <span className="card-face__attack">{card.attack}</span>
          <span className="card-face__health">{card.health}</span>
        </>
      )}
    </div>
  );
}

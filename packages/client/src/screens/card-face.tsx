import type { CardDefinition } from '@card-game/engine';
import { typeLine } from '../board/card-text.ts';
import { markKeywords } from '../board/keyword-markup.ts';
import { frameColor } from '../board/theme.ts';

const cssColor = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** DOM version of the abstract card face (mulligan screen). */
export function CardFace({ card }: { card: CardDefinition }) {
  const parts = markKeywords(card.text).split(/(<b>.*?<\/b>)/);
  return (
    <div className="card-face" style={{ background: cssColor(frameColor(card)) }}>
      <span className="card-face__cost">{card.cost}</span>
      <span className="card-face__name">{card.name}</span>
      <span className="card-face__type">{typeLine(card)}</span>
      <span className="card-face__text">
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

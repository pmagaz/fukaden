import type { CSSProperties } from 'react';
import type { CardDefinition } from '@card-game/engine';
import { typeLine } from '../board/card-text.ts';
import { markKeywords } from '../board/keyword-markup.ts';
import { cardTop, topEdge, topPattern } from '../board/patterns.ts';
import { COLORS, cssColor, frameColor, paperColor } from '../board/theme.ts';

const W = 150;
const BAND = 42;

/** The patterned band, drawn from the same geometry as the board's cards. */
function CardTopArt({ card }: { card: CardDefinition }) {
  const top = cardTop(card);
  const edge = topEdge(top.type, { x: 0, y: 0, w: W, h: BAND });
  const pattern = topPattern(top, { x: 4, y: 4, w: W - 8, h: BAND - 8 });
  const paper = cssColor(COLORS.paper);
  const outline = [0, 0, ...edge, W, 0].join(' ');
  return (
    <svg className="card-face__top" viewBox={`0 0 ${W} ${BAND + 6}`} aria-hidden="true">
      <polygon points={outline} fill={cssColor(frameColor(card))} />
      <g fill={paper} stroke="none" opacity={0.3}>
        {pattern.shapes.map((s, i) => (
          <polygon key={i} points={s.join(' ')} />
        ))}
      </g>
      <g fill="none" stroke={paper} strokeWidth={1.2} opacity={0.3}>
        {pattern.lines.map((l, i) => (
          <polyline key={i} points={l.join(' ')} />
        ))}
      </g>
    </svg>
  );
}

/** DOM version of the abstract card face (mulligan screen). */
export function CardFace({ card }: { card: CardDefinition }) {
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
      <CardTopArt card={card} />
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

import { topEdge, topPattern, type CardTop } from '../board/patterns.ts';
import { bandColor, COLORS, cssColor } from '../board/theme.ts';

interface Props {
  top: CardTop;
  /** Drawing size; the band is scaled to the width of its parent. */
  width?: number;
  height?: number;
  className?: string;
}

/** The band of a card top as SVG, drawn from the same geometry as the cards on the board. */
export function PatternBand({ top, width = 150, height = 42, className = 'band' }: Props) {
  const edge = topEdge(top.type, { x: 0, y: 0, w: width, h: height });
  const pattern = topPattern(top, { x: 4, y: 4, w: width - 8, h: height - 8 });
  const paper = cssColor(COLORS.paper);
  return (
    <svg className={className} viewBox={`0 0 ${width} ${height + 4}`} aria-hidden="true">
      <polygon points={[0, 0, ...edge, width, 0].join(' ')} fill={cssColor(bandColor(top))} />
      <g fill={paper} opacity={0.3}>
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

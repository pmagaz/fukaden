import type { CardTop } from '../board/patterns.ts';
import { PatternBand } from './pattern-band.tsx';

interface Props {
  label: string;
  onClick: () => void;
  top: CardTop;
}

/** A button that looks like a small card: paper with a patterned top. */
export function MenuButton({ label, onClick, top }: Props) {
  return (
    <button type="button" className="menu__button" onClick={onClick}>
      <PatternBand top={top} width={260} height={24} />
      <span className="menu__label">{label}</span>
    </button>
  );
}

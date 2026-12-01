import type { CSSProperties, ReactNode } from 'react';
import { sounds } from '../audio/sound.ts';
import { gameData, type HeroId } from '../game-data.ts';
import { heroArtUrl, panelPlace, POWER_CROP, powerArtUrl, type Crop } from '../hero-art.ts';
import { PatternBand } from './pattern-band.tsx';

/** Shows the circle `crop` of a picture in an element of any size. */
function circleStyle(url: string, { x, y, r }: Crop): CSSProperties {
  const at = (centre: number, length: number) => {
    const rest = length - 2 * r;
    // The whole length is shown: nothing to place.
    return rest > 0 ? `${((centre - r) / rest) * 100}%` : '50%';
  };
  return {
    backgroundImage: `url("${url}")`,
    backgroundSize: `${50 / r}% auto`,
    backgroundPosition: `${at(x, 1)} ${at(y, 4 / 3)}`,
  };
}

function frameStyle(id: HeroId): CSSProperties {
  const { width, left, top } = panelPlace(id);
  // Margins in percent are of the frame's width, also at the top.
  return { width: `${width * 100}%`, marginLeft: `${left * 100}%`, marginTop: `${top * 100}%` };
}

interface Props {
  id: HeroId;
  /** Of the button, for screen readers. */
  label: string;
  name: string;
  style: string;
  description: string;
  heroPower: string;
  /** Below the name. */
  children?: ReactNode;
  onChoose: () => void;
}

/** A class or boss to choose: portrait, name and hero power. */
export function HeroPanel({
  id,
  label,
  name,
  style,
  description,
  heroPower,
  children,
  onChoose,
}: Props) {
  const power = gameData.powerDb[heroPower];
  const art = heroArtUrl(id);
  const powerArt = powerArtUrl(id);
  return (
    <button
      type="button"
      className={`class-panel class-panel--${id.replace('_', '-')}`}
      aria-label={label}
      data-sound="percussion"
      onPointerEnter={(e) => {
        // A tap is no hover.
        if (e.pointerType !== 'touch') sounds.play('choose');
      }}
      onClick={onChoose}
    >
      <PatternBand top={{ cls: id, type: 'minion' }} width={280} height={44} />
      {art && (
        <span className="class-panel__art">
          <img src={art} alt="" draggable={false} style={frameStyle(id)} />
        </span>
      )}
      <span className="class-panel__name">{name}</span>
      {children}
      <span className="class-panel__style">{style}</span>
      <span className="class-panel__text">{description}</span>
      {power && (
        <span className="class-panel__power">
          {powerArt && (
            <span
              className="class-panel__power-art"
              style={circleStyle(powerArt, POWER_CROP[id])}
            />
          )}
          <strong>
            {power.name} ({power.cost} spirit)
          </strong>
          <span>{power.text}</span>
        </span>
      )}
    </button>
  );
}

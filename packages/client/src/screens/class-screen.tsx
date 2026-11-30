import { CLASS_IDS, type ClassId } from '@card-game/engine';
import type { CSSProperties } from 'react';
import { useStore } from 'zustand';
import { BOARD_IDS, BOARDS } from '../boards.ts';
import { CARD_BACK_IDS, CARD_BACKS, cropHeight, type CardBackId } from '../card-backs.ts';
import { className, gameData } from '../game-data.ts';
import { heroArtUrl, PANEL_FRAME, POWER_CROP, powerArtUrl, type Crop } from '../hero-art.ts';
import { settingsStore, type Settings } from '../settings/settings-store.ts';
import { PatternBand } from './pattern-band.tsx';
import { FallingPetals } from './falling-petals.tsx';
import { MenuButton } from './menu-button.tsx';

interface Props {
  /** `null` = classless practice with Jab. */
  onChoose: (cls: ClassId | null) => void;
  onBack: () => void;
}

const OPPONENTS: Settings['opponentClass'][] = ['random', ...CLASS_IDS];

/** Shows the circle `crop` of a picture in an element of any size. */
function circleStyle(url: string, { x, y, r }: Crop): CSSProperties {
  const at = (centre: number, length: number) => `${((centre - r) / (length - 2 * r)) * 100}%`;
  return {
    backgroundImage: `url("${url}")`,
    backgroundSize: `${50 / r}% auto`,
    backgroundPosition: `${at(x, 1)} ${at(y, 4 / 3)}`,
  };
}

function frameStyle(cls: ClassId): CSSProperties | undefined {
  const frame = PANEL_FRAME[cls];
  if (!frame) return undefined;
  return {
    objectPosition: '50% 20%',
    transform: `scale(${frame.zoom})`,
    transformOrigin: `${frame.x} ${frame.y}`,
  };
}

/** A card back in an element of a card's shape. */
function cardBackStyle(id: CardBackId): CSSProperties {
  const { url, crop } = CARD_BACKS[id];
  const at = (centre: number, size: number) => `${((centre - size / 2) / (1 - size)) * 100}%`;
  return {
    backgroundImage: `url("${url}")`,
    backgroundSize: `${100 / crop.w}% auto`,
    backgroundPosition: `${at(crop.x, crop.w)} ${at(crop.y, cropHeight(crop.w))}`,
  };
}

/** Class selection before each game (13-classes.md §11.7). */
export function ClassScreen({ onChoose, onBack }: Props) {
  const opponentClass = useStore(settingsStore, (s) => s.opponentClass);
  const board = useStore(settingsStore, (s) => s.board);
  const cardBack = useStore(settingsStore, (s) => s.cardBack);

  return (
    <main className="menu classes">
      <FallingPetals />
      <h1 className="classes__title">Choose your class</h1>
      <div className="classes__panels">
        {gameData.classes.map((c) => {
          const power = gameData.powerDb[c.heroPower];
          const art = heroArtUrl(c.id);
          const powerArt = powerArtUrl(c.id);
          return (
            <button
              key={c.id}
              type="button"
              className={`class-panel class-panel--${c.id}`}
              aria-label={`Play ${c.name}`}
              data-sound="classChosen"
              onClick={() => onChoose(c.id)}
            >
              <PatternBand top={{ cls: c.id, type: 'minion' }} width={280} height={44} />
              {art && (
                <span className="class-panel__art">
                  <img src={art} alt="" draggable={false} style={frameStyle(c.id)} />
                </span>
              )}
              <span className="class-panel__name">{c.name}</span>
              <span className="class-panel__style">{c.style}</span>
              <span className="class-panel__text">{c.description}</span>
              {power && (
                <span className="class-panel__power">
                  {powerArt && (
                    <span
                      className="class-panel__power-art"
                      style={circleStyle(powerArt, POWER_CROP[c.id])}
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
        })}
      </div>
      <div className="classes__options">
        <fieldset className="menu__difficulty">
          <legend>Computer plays</legend>
          {OPPONENTS.map((id) => (
            <label key={id} className="menu__level">
              <input
                type="radio"
                name="opponent-class"
                value={id}
                checked={opponentClass === id}
                onChange={() => settingsStore.setState({ opponentClass: id })}
              />
              <span className="menu__tile">
                <PatternBand
                  top={id === 'random' ? { cls: null, type: 'spell' } : { cls: id, type: 'minion' }}
                  width={140}
                  height={22}
                />
                <span className="menu__label">{id === 'random' ? 'Random' : className(id)}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <fieldset className="menu__difficulty">
          <legend>Board</legend>
          {BOARD_IDS.map((id) => (
            <label key={id} className="menu__level">
              <input
                type="radio"
                name="board"
                value={id}
                checked={board === id}
                onChange={() => settingsStore.setState({ board: id })}
              />
              <span
                className="menu__tile menu__tile--board"
                style={{ backgroundImage: `url("${BOARDS[id].url}")` }}
              >
                <span className="menu__label">{BOARDS[id].name}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <fieldset className="menu__difficulty">
          <legend>Card back</legend>
          {CARD_BACK_IDS.map((id) => (
            <label key={id} className="menu__level" title={CARD_BACKS[id].name}>
              <input
                type="radio"
                name="card-back"
                value={id}
                aria-label={CARD_BACKS[id].name}
                checked={cardBack === id}
                onChange={() => settingsStore.setState({ cardBack: id })}
              />
              <span className="menu__tile menu__tile--card-back" style={cardBackStyle(id)} />
            </label>
          ))}
        </fieldset>
      </div>
      <div className="classes__footer">
        <MenuButton label="Back" onClick={onBack} top={{ cls: null, type: 'minion' }} />
        <MenuButton
          label="Practice without a class"
          onClick={() => onChoose(null)}
          sound="classChosen"
          top={{ cls: null, type: 'spell' }}
        />
      </div>
    </main>
  );
}

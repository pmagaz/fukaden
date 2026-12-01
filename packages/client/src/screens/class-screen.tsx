import { CLASS_IDS, type BossId, type ClassId } from '@card-game/engine';
import { useStore } from 'zustand';
import { BOARD_IDS, BOARDS } from '../boards.ts';
import { CARD_BACK_IDS, CARD_BACKS } from '../card-backs.ts';
import { bossFullName, bossOf, className, gameData } from '../game-data.ts';
import { settingsStore, type Settings } from '../settings/settings-store.ts';
import { cardBackStyle } from './card-back-style.ts';
import { HeroPanel } from './hero-panel.tsx';
import { PatternBand } from './pattern-band.tsx';
import { FallingPetals } from './falling-petals.tsx';
import { PanelButton } from './panel-button.tsx';

interface Props {
  /** The opponent, in a challenge. */
  boss: BossId | null;
  /** `null` = classless practice with Jab. */
  onChoose: (cls: ClassId | null) => void;
  onBack: () => void;
}

const OPPONENTS: Settings['opponentClass'][] = ['random', ...CLASS_IDS];

/** Class selection before each game (13-classes.md §11.7). */
export function ClassScreen({ boss, onChoose, onBack }: Props) {
  const rival = bossOf(boss);
  const opponentClass = useStore(settingsStore, (s) => s.opponentClass);
  const board = useStore(settingsStore, (s) => s.board);
  const cardBack = useStore(settingsStore, (s) => s.cardBack);

  return (
    <main className="menu classes">
      <FallingPetals />
      <h1 className="classes__title">
        {rival ? `Choose your class against ${bossFullName(rival)}` : 'Choose your class'}
      </h1>
      <div className="classes__panels">
        {gameData.classes.map((c) => (
          <HeroPanel
            key={c.id}
            id={c.id}
            label={`Play ${c.name}`}
            name={c.name}
            style={c.style}
            description={c.description}
            heroPower={c.heroPower}
            onChoose={() => onChoose(c.id)}
          />
        ))}
      </div>
      <div className="classes__options">
        {!rival && (
          <fieldset className="menu__difficulty">
            <legend>Computer plays</legend>
            {OPPONENTS.map((id) => (
              <label key={id} className="menu__level">
                <input
                  type="radio"
                  data-sound="select"
                  name="opponent-class"
                  value={id}
                  checked={opponentClass === id}
                  onChange={() => settingsStore.setState({ opponentClass: id })}
                />
                <span className="menu__tile">
                  <PatternBand
                    top={
                      id === 'random' ? { cls: null, type: 'spell' } : { cls: id, type: 'minion' }
                    }
                    width={140}
                    height={22}
                  />
                  <span className="menu__label">{id === 'random' ? 'Random' : className(id)}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
        <fieldset className="menu__difficulty">
          <legend>Board</legend>
          {BOARD_IDS.map((id) => (
            <label key={id} className="menu__level">
              <input
                type="radio"
                data-sound="select"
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
                data-sound="select"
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
        <PanelButton label="Back" onClick={onBack} />
        {!rival && (
          <PanelButton
            label="Practice without a class"
            onClick={() => onChoose(null)}
            sound="percussion"
          />
        )}
      </div>
    </main>
  );
}

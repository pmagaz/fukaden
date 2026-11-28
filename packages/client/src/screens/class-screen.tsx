import { CLASS_IDS, type ClassId } from '@card-game/engine';
import { useStore } from 'zustand';
import { className, gameData } from '../game-data.ts';
import { settingsStore, type Settings } from '../settings/settings-store.ts';

interface Props {
  /** `null` = classless practice with Jab. */
  onChoose: (cls: ClassId | null) => void;
  onBack: () => void;
}

const OPPONENTS: Settings['opponentClass'][] = ['random', ...CLASS_IDS];

/** Class selection before each game (13-classes.md §11.7). */
export function ClassScreen({ onChoose, onBack }: Props) {
  const opponentClass = useStore(settingsStore, (s) => s.opponentClass);

  return (
    <main className="menu classes">
      <h1 className="classes__title">Choose your class</h1>
      <div className="classes__panels">
        {gameData.classes.map((c) => {
          const power = gameData.powerDb[c.heroPower];
          return (
            <button
              key={c.id}
              type="button"
              className={`class-panel class-panel--${c.id}`}
              aria-label={`Play ${c.name}`}
              onClick={() => onChoose(c.id)}
            >
              <span className="class-panel__name">{c.name}</span>
              <span className="class-panel__style">{c.style}</span>
              <span className="class-panel__text">{c.description}</span>
              {power && (
                <span className="class-panel__power">
                  <strong>
                    {power.name} ({power.cost} mana)
                  </strong>
                  <span>{power.text}</span>
                </span>
              )}
              <span className="class-panel__difficulty">Difficulty: {c.difficulty}</span>
            </button>
          );
        })}
      </div>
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
            <span>{id === 'random' ? 'Random' : className(id)}</span>
          </label>
        ))}
      </fieldset>
      <div className="classes__footer">
        <button type="button" className="menu__button menu__button--secondary" onClick={onBack}>
          Back
        </button>
        <button
          type="button"
          className="menu__button menu__button--secondary"
          onClick={() => onChoose(null)}
        >
          Practice without a class
        </button>
      </div>
    </main>
  );
}

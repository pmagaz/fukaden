import { useStore } from 'zustand';
import { settingsStore, type BotLevelSetting } from '../settings/settings-store.ts';

interface MainMenuProps {
  onPlay: () => void;
  onSettings: () => void;
}

const LEVELS: { value: BotLevelSetting; label: string; hint: string }[] = [
  { value: 'easy', label: 'Easy', hint: 'Makes mistakes, good for learning' },
  { value: 'normal', label: 'Normal', hint: 'Plays to win' },
];

export function MainMenu({ onPlay, onSettings }: MainMenuProps) {
  const difficulty = useStore(settingsStore, (s) => s.difficulty);

  return (
    <main className="menu">
      <h1 className="menu__title">Card Game</h1>
      <fieldset className="menu__difficulty">
        <legend>Opponent</legend>
        {LEVELS.map((level) => (
          <label key={level.value} className="menu__level" title={level.hint}>
            <input
              type="radio"
              name="difficulty"
              value={level.value}
              checked={difficulty === level.value}
              onChange={() => settingsStore.setState({ difficulty: level.value })}
            />
            <span>{level.label}</span>
          </label>
        ))}
      </fieldset>
      <nav className="menu__actions">
        <button type="button" className="menu__button" onClick={onPlay}>
          Play vs Computer
        </button>
        <button type="button" className="menu__button" onClick={onSettings}>
          Settings
        </button>
      </nav>
    </main>
  );
}

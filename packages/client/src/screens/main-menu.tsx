import { useStore } from 'zustand';
import { settingsStore, type BotLevelSetting } from '../settings/settings-store.ts';
import { FallingPetals } from './falling-petals.tsx';
import { StartOverlay } from './start-overlay.tsx';
import { PanelButton, PanelPicture } from './panel-button.tsx';

interface MainMenuProps {
  onChallenges: () => void;
  onPlayers: () => void;
  onOnline: () => void;
  onSettings: () => void;
}

const LEVELS: { value: BotLevelSetting; label: string; hint: string }[] = [
  {
    value: 'easy',
    label: 'Easy',
    hint: 'Makes mistakes, good for learning',
  },
  { value: 'normal', label: 'Normal', hint: 'Plays to win' },
];

export function MainMenu({ onChallenges, onPlayers, onOnline, onSettings }: MainMenuProps) {
  const difficulty = useStore(settingsStore, (s) => s.difficulty);

  return (
    <main className="menu">
      <FallingPetals />
      <StartOverlay />
      <h1 className="menu__title">Card Game</h1>
      <fieldset className="menu__difficulty">
        <legend>Opponent</legend>
        {LEVELS.map((level) => (
          <label key={level.value} className="menu__level" title={level.hint}>
            <input
              type="radio"
              data-sound="select"
              name="difficulty"
              value={level.value}
              checked={difficulty === level.value}
              onChange={() => settingsStore.setState({ difficulty: level.value })}
            />
            <span className="menu__tile menu__tile--panel">
              <PanelPicture />
              <span className="menu__label">{level.label}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <nav className="menu__actions">
        <PanelButton label="Challenges" onClick={onChallenges} />
        <PanelButton label="Single Player" onClick={onPlayers} />
        <PanelButton label="Player vs Player" onClick={onOnline} />
        <PanelButton label="Settings" onClick={onSettings} />
      </nav>
    </main>
  );
}

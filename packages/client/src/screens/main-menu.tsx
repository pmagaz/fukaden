import { useStore } from 'zustand';
import { settingsStore, type BotLevelSetting } from '../settings/settings-store.ts';
import type { CardTop } from '../board/patterns.ts';
import { PatternBand } from './pattern-band.tsx';
import { FallingPetals } from './falling-petals.tsx';
import { StartOverlay } from './start-overlay.tsx';
import { MenuButton } from './menu-button.tsx';

interface MainMenuProps {
  onChallenges: () => void;
  onPlayers: () => void;
  onSettings: () => void;
}

const LEVELS: { value: BotLevelSetting; label: string; hint: string; top: CardTop }[] = [
  {
    value: 'easy',
    label: 'Easy',
    hint: 'Makes mistakes, good for learning',
    top: { cls: null, type: 'spell' },
  },
  { value: 'normal', label: 'Normal', hint: 'Plays to win', top: { cls: 'ninja', type: 'minion' } },
];

export function MainMenu({ onChallenges, onPlayers, onSettings }: MainMenuProps) {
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
              name="difficulty"
              value={level.value}
              checked={difficulty === level.value}
              onChange={() => settingsStore.setState({ difficulty: level.value })}
            />
            <span className="menu__tile">
              <PatternBand top={level.top} width={140} height={22} />
              <span className="menu__label">{level.label}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <nav className="menu__actions">
        <MenuButton
          label="Challenges"
          onClick={onChallenges}
          top={{ cls: 'witch', type: 'minion' }}
        />
        <MenuButton
          label="Player vs Player"
          onClick={onPlayers}
          top={{ cls: 'archer', type: 'minion' }}
        />
        <MenuButton label="Settings" onClick={onSettings} top={{ cls: null, type: 'minion' }} />
      </nav>
    </main>
  );
}

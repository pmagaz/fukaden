import { useStore } from 'zustand';
import { settingsStore } from '../settings/settings-store.ts';
import { MenuButton } from './menu-button.tsx';

interface Props {
  onResume: () => void;
  onLeave: () => void;
  /** Leaving an online match concedes it. */
  online: boolean;
}

/** The game's menu: sound and music on or off, or back to the main menu. */
export function GameMenu({ onResume, onLeave, online }: Props) {
  const sound = useStore(settingsStore, (s) => s.sound);
  const music = useStore(settingsStore, (s) => s.music);

  return (
    <div className="overlay game-menu" role="dialog" aria-label="Menu">
      <h2 className="overlay__title">Menu</h2>
      <div className="menu__actions">
        <MenuButton
          label="Resume"
          sound="select"
          onClick={onResume}
          top={{ cls: 'archer', type: 'minion' }}
        />
        <MenuButton
          label={`Sound: ${sound ? 'on' : 'off'}`}
          sound="select"
          onClick={() => settingsStore.setState({ sound: !sound })}
          top={{ cls: 'ninja', type: 'spell' }}
        />
        <MenuButton
          label={`Music: ${music ? 'on' : 'off'}`}
          sound="select"
          onClick={() => settingsStore.setState({ music: !music })}
          top={{ cls: 'ronin', type: 'spell' }}
        />
        <MenuButton
          label={online ? 'Concede and leave' : 'Main menu'}
          sound="select"
          onClick={onLeave}
          top={{ cls: null, type: 'minion' }}
        />
      </div>
    </div>
  );
}

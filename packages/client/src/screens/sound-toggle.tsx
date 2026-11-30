import { useStore } from 'zustand';
import { settingsStore } from '../settings/settings-store.ts';

/** Silences the game, or lets it be heard again; the same setting as on the settings screen. */
export function SoundToggle() {
  const sound = useStore(settingsStore, (s) => s.sound);

  return (
    <button
      type="button"
      className="game__control"
      title={sound ? 'Turn sound effects and music off' : 'Turn sound effects and music on'}
      // A click must not take the focus: the space bar skips animations and would press this too.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => settingsStore.setState({ sound: !sound })}
    >
      {sound ? 'Sound: on' : 'Sound: off'}
    </button>
  );
}

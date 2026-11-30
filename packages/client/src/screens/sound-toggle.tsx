import { useStore } from 'zustand';
import { settingsStore } from '../settings/settings-store.ts';
import { MusicSelect } from './music-select.tsx';

/** The sound effects and the music, each on its own; the same settings as on the settings screen. */
export function SoundToggle() {
  const on = useStore(settingsStore, (s) => s.sound);

  return (
    <>
      <button
        type="button"
        className="game__control"
        title={`Turn sound effects ${on ? 'off' : 'on'}`}
        // A click must not take the focus: the space bar skips animations and would press this too.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => settingsStore.setState({ sound: !on })}
      >
        {`Sound: ${on ? 'on' : 'off'}`}
      </button>
      <MusicSelect className="game__control" />
    </>
  );
}

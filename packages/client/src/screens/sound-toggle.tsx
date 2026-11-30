import { useStore } from 'zustand';
import { settingsStore } from '../settings/settings-store.ts';

const NAMES = { sound: 'Sound', music: 'Music' } as const;
const TITLES = { sound: 'sound effects', music: 'music' } as const;

function Toggle({ setting }: { setting: keyof typeof NAMES }) {
  const on = useStore(settingsStore, (s) => s[setting]);

  return (
    <button
      type="button"
      className="game__control"
      title={`Turn ${TITLES[setting]} ${on ? 'off' : 'on'}`}
      // A click must not take the focus: the space bar skips animations and would press this too.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => settingsStore.setState({ [setting]: !on })}
    >
      {`${NAMES[setting]}: ${on ? 'on' : 'off'}`}
    </button>
  );
}

/** The sound effects and the music, each on its own; the same settings as on the settings screen. */
export function SoundToggle() {
  return (
    <>
      <Toggle setting="sound" />
      <Toggle setting="music" />
    </>
  );
}

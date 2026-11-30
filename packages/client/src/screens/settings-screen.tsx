import { sounds } from '../audio/sound.ts';
import { useStore } from 'zustand';
import { SPEEDS, settingsStore, type Settings } from '../settings/settings-store.ts';
import { MenuButton } from './menu-button.tsx';

interface SettingsScreenProps {
  onBack: () => void;
}

const set = (patch: Partial<Settings>) => settingsStore.setState(patch);

const MOTION_OPTIONS: { label: string; value: boolean | null }[] = [
  { label: 'Follow system', value: null },
  { label: 'On', value: true },
  { label: 'Off', value: false },
];

export function SettingsScreen({ onBack }: SettingsScreenProps) {
  const settings = useStore(settingsStore);

  return (
    <main className="menu settings">
      <h1 className="menu__title">Settings</h1>
      <form className="settings__form" onSubmit={(e) => e.preventDefault()}>
        <fieldset className="settings__group">
          <legend>Animation speed</legend>
          <div className="settings__choices">
            {SPEEDS.map((speed) => (
              <label key={speed} className="settings__choice">
                <input
                  type="radio"
                  name="speed"
                  checked={settings.speed === speed}
                  onChange={() => set({ speed })}
                />
                {speed}×
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="settings__group">
          <legend>Reduced motion</legend>
          <div className="settings__choices">
            {MOTION_OPTIONS.map((o) => (
              <label key={o.label} className="settings__choice">
                <input
                  type="radio"
                  name="reducedMotion"
                  checked={settings.reducedMotion === o.value}
                  onChange={() => set({ reducedMotion: o.value })}
                />
                {o.label}
              </label>
            ))}
          </div>
          <p className="settings__hint">Removes shakes and particles and shortens movement.</p>
        </fieldset>

        <fieldset className="settings__group">
          <legend>Sound</legend>
          <label className="settings__choice">
            <input
              type="checkbox"
              checked={settings.sound}
              onChange={(e) => set({ sound: e.target.checked })}
            />
            Sound effects
          </label>
          <label className="settings__choice">
            <input
              type="checkbox"
              checked={settings.music}
              onChange={(e) => set({ music: e.target.checked })}
            />
            Music
          </label>
          <label className="settings__slider">
            Volume
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.volume}
              disabled={!settings.sound && !settings.music}
              onChange={(e) => set({ volume: Number(e.target.value) })}
              onPointerUp={() => sounds.play('cardPlayed')}
            />
          </label>
        </fieldset>
      </form>
      <MenuButton label="Back" onClick={onBack} top={{ cls: null, type: 'minion' }} />
    </main>
  );
}

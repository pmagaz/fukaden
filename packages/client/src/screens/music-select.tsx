import { useStore } from 'zustand';
import { SONGS, TRACKS } from '../audio/tracks.ts';
import { settingsStore } from '../settings/settings-store.ts';

const OFF = 'off';

function choose(value: string): void {
  const song = SONGS.find((s) => s === value);
  settingsStore.setState(song ? { music: true, song } : { music: false });
}

/** Music off, all songs in turn, or one of them over and over. */
export function MusicSelect({ className }: { className?: string }) {
  const value = useStore(settingsStore, (s) => (s.music ? s.song : OFF));

  return (
    <select
      className={className}
      aria-label="Music"
      title="Choose the music"
      value={value}
      onChange={(e) => {
        choose(e.target.value);
        // The space bar skips animations and would open the list too.
        e.target.blur();
      }}
    >
      <option value={OFF}>Music: off</option>
      <option value="all">Music: all songs</option>
      {TRACKS.map((t) => (
        <option key={t.file} value={t.file}>{`Music: ${t.name}`}</option>
      ))}
    </select>
  );
}

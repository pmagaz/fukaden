import type { BossDefinition } from '@card-game/engine';
import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import type { GameSession } from '../session.ts';

const SHOWN_MS = 2000;

/** What the boss says: when the fight starts and when it falls below half its health. */
export function BossSpeech({ session, boss }: { session: GameSession; boss: BossDefinition }) {
  const line = useStore(session.store, (s) => {
    const view = s.shownView;
    if (view?.phase !== 'playing') return null;
    const { hero } = view.players[view.viewer === 0 ? 1 : 0];
    return hero.health < hero.maxHealth / 2 ? 'halfHealth' : 'opening';
  });
  // Every line is said once, also when the boss heals up again.
  const [said, setSaid] = useState<readonly ('opening' | 'halfHealth')[]>([]);
  const open = line !== null && !said.includes(line);
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => setSaid((s) => [...s, line]), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [open, line]);

  if (!open) return null;
  return (
    <p className="boss-speech" role="status">
      {boss.lines[line]}
    </p>
  );
}

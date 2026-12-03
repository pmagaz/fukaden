import type { Entity, GameEvent, PlayerView } from '@card-game/engine';
import { useMemo, useState } from 'react';
import { useStore } from 'zustand';
import { gameData } from '../game-data.ts';
import type { GameSession } from '../session.ts';
import { describeEvent } from '../store/describe-event.ts';

function names(view: PlayerView | null): Map<number, string> {
  const map = new Map<number, string>();
  if (!view) return map;
  const add = (e: Entity) =>
    map.set(
      e.uid,
      e.cardId
        ? (gameData.db[e.cardId]?.name ?? e.cardId)
        : e.kind === 'card'
          ? 'a hidden card'
          : e.owner === view.viewer
            ? 'Your hero'
            : 'Enemy hero',
    );
  for (const p of view.players) [p.hero, ...p.board, ...p.graveyard, ...p.traps].forEach(add);
  view.hand.forEach(add);
  return map;
}

/** Development-only tools (phase 3 step 3.8): event log, seed and game log export. */
export function DevPanel({ session }: { session: GameSession }) {
  const events = useStore(session.store, (s) => s.events);
  const view = useStore(session.store, (s) => s.view);
  const seed = useStore(session.store, (s) => s.seed);
  const timing = useStore(session.store, (s) => s.botTiming);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const nameMap = useMemo(() => names(view), [view]);
  const describe = (e: GameEvent) =>
    describeEvent(e, gameData.db, session.localPlayer, (uid) => nameMap.get(uid) ?? `#${uid}`);

  const copyLog = async () => {
    const log = session.exportLog();
    if (!log) return;
    await navigator.clipboard?.writeText(JSON.stringify(log));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <aside className={`dev-panel${open ? ' dev-panel--open' : ''}`}>
      <button type="button" className="dev-panel__toggle" onClick={() => setOpen((o) => !o)}>
        {open ? 'Hide log' : 'Dev'}
      </button>
      {open && (
        <>
          <div className="dev-panel__meta">
            Seed {seed}{' '}
            <button type="button" onClick={() => void copyLog()}>
              {copied ? 'Copied' : 'Copy game log'}
            </button>
            {timing.count > 0 && (
              <div>
                Bot decisions: avg {timing.averageMs.toFixed(1)} ms, max {timing.maxMs.toFixed(0)}{' '}
                ms ({timing.count})
              </div>
            )}
          </div>
          <ol className="dev-panel__log" reversed>
            {[...events].reverse().map((e) => (
              <li key={e.seq}>{describe(e)}</li>
            ))}
          </ol>
        </>
      )}
    </aside>
  );
}

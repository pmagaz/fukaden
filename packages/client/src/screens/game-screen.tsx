import { CLASS_IDS, type ClassId } from '@card-game/engine';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { music } from '../audio/music.ts';
import { GameSession } from '../session.ts';
import { settingsStore } from '../settings/settings-store.ts';
import { CardLog } from './card-log.tsx';
import { DevPanel } from './dev-panel.tsx';
import { GameOverOverlay } from './game-over-overlay.tsx';
import { MulliganOverlay } from './mulligan-overlay.tsx';
import { SoundToggle } from './sound-toggle.tsx';

// PixiJS is most of the bundle; load it only when a game starts so the menu appears fast.
const BoardStage = lazy(() =>
  import('../board/board-stage.tsx').then((m) => ({ default: m.BoardStage })),
);

/** From the starting hand to the music: leaves room for the sound of the chosen class. */
const MUSIC_DELAY_MS = 1000;

/** e2e builds accept `?seed=N` so Playwright tests can replay a known game. */
function testSeed(): { seed: number } | Record<string, never> {
  if (import.meta.env.VITE_TEST_HOOKS !== 'true') return {};
  const seed = Number(new URLSearchParams(window.location.search).get('seed'));
  return Number.isInteger(seed) && seed > 0 ? { seed } : {};
}

declare global {
  interface Window {
    /** Playwright test hook; only present in builds made with VITE_TEST_HOOKS=true. */
    __cardGame?: GameSession;
  }
}

/** Both sides have a class, or neither does (practice). */
function pickClasses(player: ClassId | null): [ClassId | null, ClassId | null] {
  if (player === null) return [null, null];
  const { opponentClass } = settingsStore.getState();
  const random = CLASS_IDS[Math.floor(Math.random() * CLASS_IDS.length)] ?? 'ninja';
  return [player, opponentClass === 'random' ? random : opponentClass];
}

interface GameScreenProps {
  playerClass: ClassId | null;
  onExit: () => void;
}

function Game({
  session,
  onExit,
  onPlayAgain,
}: {
  session: GameSession;
  onExit: () => void;
  onPlayAgain: () => void;
}) {
  const view = useStore(session.store, (s) => s.shownView);
  // The mulligan follows the real state: it closes on the click, before any animation.
  const latest = useStore(session.store, (s) => s.view);
  const animating = useStore(session.store, (s) => s.animating);
  const error = useStore(session.store, (s) => s.lastError);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') session.click({ kind: 'cancel' });
      if (e.key === ' ' && session.store.getState().animating) session.skipAnimations();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session]);

  return (
    <>
      <Suspense fallback={<p className="game__loading">Loading…</p>}>
        <BoardStage session={session} />
      </Suspense>
      <CardLog session={session} />
      <div className="game__controls">
        <button type="button" className="game__control" onClick={onExit}>
          Menu
        </button>
        <SoundToggle />
      </div>
      {animating && (
        <button type="button" className="game__skip" onClick={() => session.skipAnimations()}>
          Skip
        </button>
      )}
      {error && (
        <p className="game__error" role="status">
          {error}
        </p>
      )}
      {latest?.phase === 'mulligan' && (
        <MulliganOverlay view={latest} onConfirm={(uids) => void session.mulligan(uids)} />
      )}
      {view?.phase === 'over' && (
        <GameOverOverlay view={view} onPlayAgain={onPlayAgain} onMenu={onExit} />
      )}
      {import.meta.env.DEV && <DevPanel session={session} />}
    </>
  );
}

export function GameScreen({ playerClass, onExit }: GameScreenProps) {
  const [round, setRound] = useState(0);
  const [session, setSession] = useState<GameSession | null>(null);

  // From the starting hand on; another game starts it over.
  useEffect(() => {
    music.startMatch(MUSIC_DELAY_MS);
    return () => music.stop();
  }, [round]);

  useEffect(() => {
    // The session owns a Web Worker, so it is created here (once per game) and disposed on cleanup.
    const s = new GameSession({ ...testSeed(), classes: pickClasses(playerClass) });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- publishing an external resource
    setSession(s);
    if (import.meta.env.VITE_TEST_HOOKS === 'true') window.__cardGame = s;
    return () => {
      s.dispose();
      if (window.__cardGame === s) delete window.__cardGame;
    };
  }, [round, playerClass]);

  return (
    <main className="game" data-testid="game-screen">
      {session && (
        <Game
          key={session.id}
          session={session}
          onExit={onExit}
          onPlayAgain={() => setRound((r) => r + 1)}
        />
      )}
    </main>
  );
}

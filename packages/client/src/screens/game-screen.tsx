import { CLASS_IDS, type BossId, type ClassId } from '@card-game/engine';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { music } from '../audio/music.ts';
import { saveBossResult } from '../boss-records.ts';
import type { ServerConnection } from '../connection/server-connection.ts';
import { bossOf } from '../game-data.ts';
import { matchAssets } from '../preload/screen-assets.ts';
import { GameSession } from '../session.ts';
import { settingsStore } from '../settings/settings-store.ts';
import { BossSpeech } from './boss-speech.tsx';
import { CardLog } from './card-log.tsx';
import { ChatBox } from './chat-box.tsx';
import { DevPanel } from './dev-panel.tsx';
import { GameMenu } from './game-menu.tsx';
import { GameOverOverlay } from './game-over-overlay.tsx';
import { Preload } from './loading-screen.tsx';
import { MulliganOverlay } from './mulligan-overlay.tsx';
import { OnlineBar } from './online-bar.tsx';

// PixiJS is most of the bundle; load it only when a game starts so the menu appears fast.
const BoardStage = lazy(() =>
  import('../board/board-stage.tsx').then((m) => ({ default: m.BoardStage })),
);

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

/** Both sides have a class, or neither does (practice); a boss has none. */
function pickClasses(
  player: ClassId | null,
  boss: BossId | null,
): [ClassId | null, ClassId | null] {
  if (player === null || boss) return [player, null];
  const { opponentClass } = settingsStore.getState();
  const random = CLASS_IDS[Math.floor(Math.random() * CLASS_IDS.length)] ?? 'ninja';
  return [player, opponentClass === 'random' ? random : opponentClass];
}

interface GameScreenProps {
  playerClass: ClassId | null;
  boss: BossId | null;
  /** An online match that has already begun; null for a game against the computer. */
  online?: ServerConnection | null;
  onExit: () => void;
  /** "Play again" after an online match: back to the online screen. */
  onOnlineAgain?: () => void;
}

function Game({
  session,
  boss,
  onExit,
  onPlayAgain,
}: {
  session: GameSession;
  boss: BossId | null;
  onExit: () => void;
  onPlayAgain: () => void;
}) {
  const view = useStore(session.store, (s) => s.shownView);
  // The mulligan follows the real state: it closes on the click, before any animation.
  const latest = useStore(session.store, (s) => s.view);
  const animating = useStore(session.store, (s) => s.animating);
  const error = useStore(session.store, (s) => s.lastError);
  const rival = bossOf(boss);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Typing in the chat is not playing.
      if (e.target instanceof Element && e.target.closest('input, textarea')) return;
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
        <button
          type="button"
          className="game__control"
          // A click must not take the focus: the space bar skips animations and would press this too.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setMenuOpen(true)}
        >
          Menu
        </button>
      </div>
      {rival && <BossSpeech session={session} boss={rival} />}
      {session.isOnline && <OnlineBar session={session} />}
      {session.isOnline && <ChatBox session={session} />}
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
      {menuOpen && (
        <GameMenu online={session.isOnline} onResume={() => setMenuOpen(false)} onLeave={onExit} />
      )}
      {import.meta.env.DEV && <DevPanel session={session} />}
    </>
  );
}

export function GameScreen({
  playerClass,
  boss,
  online = null,
  onExit,
  onOnlineAgain,
}: GameScreenProps) {
  const [round, setRound] = useState(0);
  return (
    <Match
      key={round}
      playerClass={playerClass}
      boss={boss}
      online={online}
      onExit={onExit}
      onPlayAgain={online && onOnlineAgain ? onOnlineAgain : () => setRound((r) => r + 1)}
    />
  );
}

interface MatchProps {
  playerClass: ClassId | null;
  boss: BossId | null;
  online: ServerConnection | null;
  onExit: () => void;
  onPlayAgain: () => void;
}

/** One game: its cards, music and board are loaded first. */
function Match(props: MatchProps) {
  const { playerClass, boss, online } = props;
  // Chosen once per game, so the computer's class is the one whose cards were loaded.
  // The song it opens with, drawn at random ahead of it: the one that was preloaded.
  const [track] = useState(() => music.nextMatchTrack);
  const [classes] = useState<[ClassId | null, ClassId | null]>(() =>
    online ? onlineClasses(online) : pickClasses(playerClass, boss),
  );
  return (
    <Preload assets={matchAssets(classes, [boss], track)} title="Preparing the match…">
      <Playing {...props} classes={classes} track={track} />
    </Preload>
  );
}

/** Both classes of an online match, from the first view the server sent. */
function onlineClasses(online: ServerConnection): [ClassId | null, ClassId | null] {
  const players = online.view?.players ?? [];
  return [players[0]?.class ?? null, players[1]?.class ?? null];
}

function Playing({
  boss,
  playerClass,
  online,
  classes,
  track,
  onExit,
  onPlayAgain,
}: MatchProps & { classes: [ClassId | null, ClassId | null]; track: number }) {
  const [session, setSession] = useState<GameSession | null>(null);

  // From the starting hand on; another game starts it over.
  useEffect(() => {
    music.startMatch(track);
    return () => music.stop();
  }, [track]);

  useEffect(() => {
    // The session owns a Web Worker, so it is created here (once per game) and disposed on cleanup.
    const s = online
      ? new GameSession({ online })
      : new GameSession({ ...testSeed(), classes, ...(boss ? { boss } : {}) });
    let recorded = false;
    const stopRecording = s.store.subscribe(({ view }) => {
      const result = view?.result;
      if (recorded || !boss || !playerClass || result?.status !== 'win') return;
      recorded = true;
      saveBossResult(boss, playerClass, result.winner === s.localPlayer);
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- publishing an external resource
    setSession(s);
    if (import.meta.env.VITE_TEST_HOOKS === 'true') window.__cardGame = s;
    return () => {
      stopRecording();
      s.dispose();
      if (window.__cardGame === s) delete window.__cardGame;
    };
  }, [classes, playerClass, boss, online]);

  return (
    <main className="game" data-testid="game-screen">
      {session && (
        <Game
          key={session.id}
          session={session}
          boss={boss}
          onExit={onExit}
          onPlayAgain={onPlayAgain}
        />
      )}
    </main>
  );
}

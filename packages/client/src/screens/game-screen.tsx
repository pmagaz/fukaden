import { lazy, Suspense } from 'react';

// PixiJS is most of the bundle; load it only when a game starts so the menu appears fast.
const BoardStage = lazy(() =>
  import('../board/board-stage.tsx').then((m) => ({ default: m.BoardStage })),
);

interface GameScreenProps {
  onExit: () => void;
}

export function GameScreen({ onExit }: GameScreenProps) {
  return (
    <main className="game" data-testid="game-screen">
      <Suspense fallback={<p className="game__loading">Loading…</p>}>
        <BoardStage />
      </Suspense>
      <button type="button" className="game__exit" onClick={onExit}>
        Menu
      </button>
    </main>
  );
}

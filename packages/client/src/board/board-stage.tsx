import { Application, extend, useApplication } from '@pixi/react';
import { Container, Graphics } from 'pixi.js';
import { useEffect, useRef } from 'react';
import { gameData } from '../game-data.ts';
import { computeHighlights } from '../input/selection.ts';
import type { GameSession } from '../session.ts';
import { BoardScene } from './board-scene.ts';
import { fitDesignArea } from './layout.ts';
import { COLORS } from './theme.ts';

extend({ Container, Graphics });

function SceneHost({ session }: { session: GameSession }) {
  const { app, isInitialised } = useApplication();

  useEffect(() => {
    if (!isInitialised) return;
    const root = new Container();
    const scene = new BoardScene(gameData.db, session.localPlayer, {
      onClick: (click) => session.click(click),
      onEndTurn: () => void session.endTurn(),
    });
    root.addChild(scene);
    app.stage.addChild(root);

    const fit = () => {
      const f = fitDesignArea(app.screen.width, app.screen.height);
      root.position.set(f.x, f.y);
      root.scale.set(f.scale);
    };
    fit();
    app.renderer.on('resize', fit);

    const render = () => {
      const { view, legal, selection } = session.store.getState();
      if (view) scene.render(view, computeHighlights(legal, selection), selection);
    };
    render();
    const unsubscribe = session.store.subscribe(render);

    return () => {
      unsubscribe();
      // The Pixi application may already be destroyed when React unmounts children.
      app.renderer?.off('resize', fit);
      app.stage.removeChild(root);
      root.destroy({ children: true });
    };
  }, [app, isInitialised, session]);

  return null;
}

export function BoardStage({ session }: { session: GameSession }) {
  const hostRef = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={hostRef}
      className="board-stage"
      data-testid="board-stage"
      onContextMenu={(e) => e.preventDefault()}
    >
      <Application
        resizeTo={hostRef}
        background={COLORS.background}
        resolution={window.devicePixelRatio || 1}
        autoDensity
        antialias
      >
        <SceneHost session={session} />
      </Application>
    </div>
  );
}

import { launchSound, soundDelay, soundsFor, soundVolume, sounds } from '../audio/sound.ts';
import { CLASS_IDS } from '@card-game/engine';
import { Application, extend, useApplication } from '@pixi/react';
import { Container, Graphics, type Sprite, type Texture } from 'pixi.js';
import { useEffect, useRef } from 'react';
import { BOARDS } from '../boards.ts';
import { matchArtUrls } from '../card-art.ts';
import { AnimationQueue } from '../animation/animation-queue.ts';
import { gameData } from '../game-data.ts';
import { forecastDeaths } from '../input/forecast.ts';
import { computeHighlights, type Selection } from '../input/selection.ts';
import { usableActions } from '../input/usable-actions.ts';
import type { GameSession } from '../session.ts';
import { prefersReducedMotion, settingsStore } from '../settings/settings-store.ts';
import { warnsOfEnd } from '../turn-timer.ts';
import { BoardScene } from './board-scene.ts';
import { cardPainter } from './card-images.ts';
import { makeCardPainter } from './card-painter.ts';
import { Y } from './board-layout.ts';
import { fitDesignArea } from './layout.ts';
import { loadTable, makeTable, placeTable } from './table.ts';
import { drawEdges, makeTatami } from './tatami.ts';
import { preloadArt } from './views.ts';
import { COLORS } from './theme.ts';

extend({ Container, Graphics });

function SceneHost({ session }: { session: GameSession }) {
  const { app, isInitialised } = useApplication();

  useEffect(() => {
    if (!isInitialised) return;
    const root = new Container();
    const scene = new BoardScene(gameData.db, session.localPlayer, session.cardBacks, {
      onClick: (click) => session.click(click),
      onCardGrabbed: () => sounds.play('cardPlayed'),
      onHeroPowerPressed: () => sounds.play('select'),
      onEndTurn: () => {
        sounds.play('select');
        void session.endTurn();
      },
    });
    scene.renderer = app.renderer;
    // Behind the scene: the painted table, or the straw mat if the picture cannot be loaded.
    const ground = new Container();
    ground.eventMode = 'none';
    let matTexture: Texture | null = null;
    let closed = false;
    const { view: start } = session.store.getState();
    const classes = start?.players.map((p) => p.class) ?? CLASS_IDS;
    const bosses = start?.players.map((p) => p.boss) ?? [];
    // Its pictures of cards are kept, so the art must be there first.
    void preloadArt(matchArtUrls(classes, bosses)).then(() => {
      if (!closed) cardPainter.setState({ paint: makeCardPainter(app.renderer) });
    });
    const edges = new Graphics();
    edges.eventMode = 'none';
    root.addChild(ground, scene);
    app.stage.addChild(root);

    // Chosen before the match.
    const board = BOARDS[settingsStore.getState().board];
    let table: Sprite | null = null;

    const fit = () => {
      const f = fitDesignArea(app.screen.width, app.screen.height);
      root.position.set(f.x, f.y);
      root.scale.set(f.scale);
      // The whole screen, in design units.
      const screen = {
        x: -f.x / f.scale,
        y: -f.y / f.scale,
        w: app.screen.width / f.scale,
        h: app.screen.height / f.scale,
      };
      drawEdges(edges, screen, Y.divider);
      if (table) placeTable(table, board, screen);
    };
    fit();
    app.renderer.on('resize', fit);

    loadTable(board).then(
      (texture) => {
        if (closed) return;
        table = makeTable(texture);
        ground.addChild(table);
        fit();
      },
      (error: unknown) => {
        console.error('table picture failed to load', error);
        if (closed) return;
        const mat = makeTatami(app.renderer, new Graphics());
        matTexture = mat.texture;
        ground.addChild(mat, edges);
      },
    );

    const applySettings = () => {
      const reduced = prefersReducedMotion();
      scene.reducedMotion = reduced;
    };
    applySettings();
    const unsubscribeSettings = settingsStore.subscribe(applySettings);

    const queue = new AnimationQueue({
      scene,
      getSpeed: () => settingsStore.getState().speed,
      onBusy: (busy) => session.store.setState({ animating: busy }),
      onIdle: (view) => {
        // Re-render from the latest view to correct any drift (05-animations.md §1).
        session.store.setState({ shownView: view });
        scene.render(view);
      },
      onError: (error) => console.error('animation failed', error),
      onShown: (seq) => session.store.setState({ shownSeq: seq }),
      onEventLaunch: (event) => {
        const name = launchSound(event, scene);
        if (name) sounds.play(name);
      },
      onEventImpact: (event) => {
        for (const name of soundsFor(event, scene)) {
          const delay = soundDelay(name, event, scene) / settingsStore.getState().speed;
          sounds.play(name, delay, soundVolume(name, event, scene));
        }
      },
    });
    const detach = session.attachAnimator(
      (batch) => queue.enqueue(batch),
      () => queue.skip(),
    );

    const { shownView } = session.store.getState();
    if (shownView) scene.render(shownView, false);

    // The forecast runs the rules engine, so it is only rebuilt when the choice changes.
    let forecast: ReturnType<typeof forecastDeaths> = new Map();
    let forecastFor: [Selection, unknown] = [null, null];

    let clock: number | null = null;

    const sync = () => {
      const state = session.store.getState();
      const { shownView: view, selection, animating, secondsLeft } = state;
      const usable = usableActions(state, session.localPlayer);
      const myTurn =
        !!view && view.phase === 'playing' && view.activePlayer === session.localPlayer;
      const locked = !usable || !myTurn;
      // An attack during the animations meets the board as it will be after them.
      const ahead = state.view;
      if (forecastFor[0] !== selection || forecastFor[1] !== ahead) {
        forecastFor = [selection, ahead];
        forecast = !locked && ahead ? forecastDeaths(ahead, usable, selection) : new Map();
      }
      const highlights = computeHighlights(usable ?? [], selection);
      scene.setInteraction(locked, animating, highlights, selection, forecast);
      scene.setClock(secondsLeft);
      if (myTurn && warnsOfEnd(clock, secondsLeft)) sounds.play('endTurn');
      clock = secondsLeft;
      scene.setOpponentThinking(!animating && !!view && view.phase === 'playing' && !myTurn);
    };
    sync();
    const unsubscribe = session.store.subscribe(sync);

    return () => {
      closed = true;
      cardPainter.setState({ paint: null });
      unsubscribe();
      unsubscribeSettings();
      detach();
      queue.dispose();
      session.store.setState({ animating: false });
      session.showAll();
      // The Pixi application may already be destroyed when React unmounts children.
      app.renderer?.off('resize', fit);
      app.stage?.removeChild(root);
      root.destroy({ children: true });
      if (!edges.destroyed) edges.destroy();
      matTexture?.destroy(true);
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

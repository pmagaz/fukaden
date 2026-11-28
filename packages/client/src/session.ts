import type { BotLevel } from '@card-game/ai';
import type { Action, ClassId, EngineError, GameEvent, PlayerView } from '@card-game/engine';
import { createWorkerBotClient, type BotClient } from './connection/bot-client.ts';
import type { GameLogExport } from './connection/game-connection.ts';
import { LocalConnection } from './connection/local-connection.ts';
import { gameData } from './game-data.ts';
import { resolveClick, type Click } from './input/selection.ts';
import { settingsStore } from './settings/settings-store.ts';
import { createGameStore, type GameStore } from './store/game-store.ts';

export interface SessionOptions {
  level?: BotLevel;
  seed?: number;
  /** Own and opponent class; `null` (default) is classless practice. */
  classes?: readonly [ClassId | null, ClassId | null];
  botDelayMs?: number;
  /** Injectable for tests. */
  bot?: BotClient;
  sleep?: (ms: number) => Promise<void>;
}

/** One local game: wires a LocalConnection to a store and turns clicks into actions. */
let nextSessionId = 1;

export interface Batch {
  events: GameEvent[];
  view: PlayerView;
}

export class GameSession {
  /** Distinct per game, so React remounts the board for a new game. */
  readonly id = nextSessionId++;
  readonly store: GameStore;
  readonly #connection: LocalConnection;
  #animator: ((batch: Batch) => void) | null = null;
  #skip: (() => void) | null = null;
  #pendingEvents: GameEvent[] = [];

  constructor(options: SessionOptions = {}) {
    this.store = createGameStore();
    const botSeed = (options.seed ?? Math.floor(Math.random() * 2 ** 31)) ^ 0x5bd1e995;
    const classes: [ClassId | null, ClassId | null] = [...(options.classes ?? [null, null])];
    const deckOf = (c: ClassId | null) => (c ? gameData.classDecks[c] : gameData.starter);
    const connOptions = {
      classes,
      classDefinitions: gameData.classes,
      heroPowers: gameData.heroPowers,
      cards: gameData.cards,
      decks: [deckOf(classes[0]), deckOf(classes[1])] as [string[], string[]],
      bot:
        options.bot ??
        createWorkerBotClient(
          options.level ?? settingsStore.getState().difficulty,
          botSeed,
          gameData.cards,
          gameData.heroPowers,
        ),
      botDelayMs: options.botDelayMs ?? (Number(import.meta.env.VITE_BOT_DELAY_MS) || 550),
      ...(options.sleep ? { sleep: options.sleep } : {}),
    };
    this.#connection = new LocalConnection(connOptions);
    // The connection sends a batch's events first, then the view after them.
    this.#connection.onEvents((events) => {
      this.#pendingEvents.push(...events);
      this.store.setState((s) => ({ events: [...s.events, ...events] }));
    });
    this.#connection.onView((view) => {
      const events = this.#pendingEvents;
      this.#pendingEvents = [];
      this.store.setState({ view, legal: this.#connection.legalActions(), selection: null });
      if (this.#animator && events.length) this.#animator({ events, view });
      else if (!this.store.getState().animating) this.store.setState({ shownView: view });
    });
    this.#connection.onBotError((error) => this.store.setState({ lastError: error.message }));
    this.#connection.onBotDecision((ms) =>
      this.store.setState(({ botTiming: t }) => ({
        botTiming: {
          count: t.count + 1,
          averageMs: (t.averageMs * t.count + ms) / (t.count + 1),
          maxMs: Math.max(t.maxMs, ms),
        },
      })),
    );
    this.#connection.start(options.seed === undefined ? {} : { seed: options.seed });
    this.store.setState({ seed: this.#connection.seed });
  }

  get localPlayer() {
    return this.#connection.localPlayer;
  }

  /**
   * Routes future event batches to an animation queue. Until one is attached (or after it is
   * detached) the shown view simply follows the latest view.
   */
  attachAnimator(animate: (batch: Batch) => void, skip: () => void): () => void {
    this.#animator = animate;
    this.#skip = skip;
    return () => {
      if (this.#animator === animate) {
        this.#animator = null;
        this.#skip = null;
      }
    };
  }

  skipAnimations(): void {
    this.#skip?.();
  }

  click(click: Click): void {
    if (this.store.getState().animating && click.kind !== 'cancel') return;
    const { legal, selection } = this.store.getState();
    const result = resolveClick(legal, selection, click);
    this.store.setState({ selection: result.selection });
    if (result.action) void this.send(result.action);
  }

  async send(action: Action): Promise<EngineError | null> {
    const error = await this.#connection.send(action);
    this.store.setState({ lastError: error ? error.message : null });
    return error;
  }

  mulligan(uids: number[]): Promise<EngineError | null> {
    return this.send({ type: 'Mulligan', player: this.localPlayer, uids });
  }

  endTurn(): Promise<EngineError | null> {
    this.store.setState({ selection: null });
    return this.send({ type: 'EndTurn', player: this.localPlayer });
  }

  concede(): Promise<EngineError | null> {
    return this.send({ type: 'Concede', player: this.localPlayer });
  }

  legalActions(): Action[] {
    return this.#connection.legalActions();
  }

  exportLog(): GameLogExport {
    return this.#connection.exportLog();
  }

  dispose(): void {
    this.#connection.dispose();
  }
}

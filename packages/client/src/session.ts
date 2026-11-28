import type { BotLevel } from '@card-game/ai';
import type { Action, EngineError } from '@card-game/engine';
import { createWorkerBotClient, type BotClient } from './connection/bot-client.ts';
import type { GameLogExport } from './connection/game-connection.ts';
import { LocalConnection } from './connection/local-connection.ts';
import { gameData } from './game-data.ts';
import { resolveClick, type Click } from './input/selection.ts';
import { createGameStore, type GameStore } from './store/game-store.ts';

export interface SessionOptions {
  level?: BotLevel;
  seed?: number;
  botDelayMs?: number;
  /** Injectable for tests. */
  bot?: BotClient;
  sleep?: (ms: number) => Promise<void>;
}

/** One local game: wires a LocalConnection to a store and turns clicks into actions. */
let nextSessionId = 1;

export class GameSession {
  /** Distinct per game, so React remounts the board for a new game. */
  readonly id = nextSessionId++;
  readonly store: GameStore;
  readonly #connection: LocalConnection;

  constructor(options: SessionOptions = {}) {
    this.store = createGameStore();
    const botSeed = (options.seed ?? Math.floor(Math.random() * 2 ** 31)) ^ 0x5bd1e995;
    const connOptions = {
      cards: gameData.cards,
      decks: [gameData.starter, gameData.starter] as [string[], string[]],
      bot: options.bot ?? createWorkerBotClient(options.level ?? 'random', botSeed),
      botDelayMs: options.botDelayMs ?? (Number(import.meta.env.VITE_BOT_DELAY_MS) || 600),
      ...(options.sleep ? { sleep: options.sleep } : {}),
    };
    this.#connection = new LocalConnection(connOptions);
    this.#connection.onView((view) => {
      this.store.setState({ view, legal: this.#connection.legalActions(), selection: null });
    });
    this.#connection.onEvents((events) => {
      this.store.setState((s) => ({ events: [...s.events, ...events] }));
    });
    this.#connection.onBotError((error) => this.store.setState({ lastError: error.message }));
    this.#connection.start(options.seed === undefined ? {} : { seed: options.seed });
    this.store.setState({ seed: this.#connection.seed });
  }

  get localPlayer() {
    return this.#connection.localPlayer;
  }

  click(click: Click): void {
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

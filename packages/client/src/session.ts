import type { BotLevel } from '@card-game/ai';
import {
  TURN_SECONDS,
  type Action,
  type BossId,
  type ClassId,
  type EngineError,
  type GameEvent,
  type PlayerView,
} from '@card-game/engine';
import { rivalCardBack, type CardBackId } from './card-backs.ts';
import { createWorkerBotClient, type BotClient } from './connection/bot-client.ts';
import type { GameLogExport } from './connection/game-connection.ts';
import { LocalConnection } from './connection/local-connection.ts';
import { bossOf, gameData } from './game-data.ts';
import { resolveClick, type Click } from './input/selection.ts';
import { usableActions } from './input/usable-actions.ts';
import { settingsStore } from './settings/settings-store.ts';
import { createGameStore, type GameStore } from './store/game-store.ts';
import { lastSeq } from './store/played-cards.ts';
import { TurnTimer } from './turn-timer.ts';

export interface SessionOptions {
  level?: BotLevel;
  seed?: number;
  /** Own and opponent class; `null` (default) is classless practice. */
  classes?: readonly [ClassId | null, ClassId | null];
  /** The opponent is this boss (and has no class). */
  boss?: BossId;
  botDelayMs?: number;
  /** Time per turn; 0 = no limit. */
  turnSeconds?: number;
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
  /** Own and opponent card back; chosen before the match. */
  readonly cardBacks: readonly [CardBackId, CardBackId];
  readonly #connection: LocalConnection;
  #animator: ((batch: Batch) => void) | null = null;
  #skip: (() => void) | null = null;
  #pendingEvents: GameEvent[] = [];
  #timer: TurnTimer | null = null;
  #clock: ReturnType<typeof setInterval> | null = null;

  constructor(options: SessionOptions = {}) {
    this.store = createGameStore();
    const { cardBack } = settingsStore.getState();
    this.cardBacks = [cardBack, rivalCardBack(cardBack)];
    const botSeed = (options.seed ?? Math.floor(Math.random() * 2 ** 31)) ^ 0x5bd1e995;
    const classes: [ClassId | null, ClassId | null] = [...(options.classes ?? [null, null])];
    const deckOf = (c: ClassId | null) => (c ? gameData.classDecks[c] : gameData.starter);
    const boss = bossOf(options.boss ?? null);
    const turnSeconds =
      options.turnSeconds ?? Number(import.meta.env.VITE_TURN_SECONDS ?? TURN_SECONDS);
    const connOptions = {
      turnMs: turnSeconds * 1000,
      classes,
      classDefinitions: gameData.classes,
      heroPowers: gameData.heroPowers,
      ...(boss ? { boss } : {}),
      cards: gameData.cards,
      decks: [deckOf(classes[0]), boss ? boss.deck : deckOf(classes[1])] as [string[], string[]],
      bot:
        options.bot ??
        createWorkerBotClient(
          options.level ?? settingsStore.getState().difficulty,
          botSeed,
          gameData.cards,
          gameData.heroPowers,
          options.boss,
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
      else if (!this.store.getState().animating) this.showAll();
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
    if (turnSeconds > 0) this.#startClock(turnSeconds);
  }

  /** The time of a turn runs while the board is not animating (all that can be done during animations is to attack). */
  #startClock(seconds: number): void {
    const timer = new TurnTimer(seconds);
    this.#timer = timer;
    let last = performance.now();
    this.#clock = setInterval(() => {
      const now = performance.now();
      const passed = (now - last) / 1000;
      last = now;
      this.tickTurn(passed);
    }, 200);
  }

  /** Lets `seconds` of turn time pass; ends the player's turn when it is used up. */
  tickTurn(seconds: number): void {
    const timer = this.#timer;
    if (!timer) return;
    const { view, animating, secondsLeft } = this.store.getState();
    timer.setTurn(view?.phase === 'playing' ? view.turn : null);
    const over = !animating && timer.tick(seconds);
    if (timer.secondsLeft !== secondsLeft) {
      this.store.setState({ secondsLeft: timer.secondsLeft });
    }
    if (over && view?.activePlayer === this.localPlayer) void this.endTurn();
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

  /** Without a board to animate it, everything so far counts as shown. */
  showAll(): void {
    this.store.setState(({ view, events }) => ({ shownView: view, shownSeq: lastSeq(events) }));
  }

  skipAnimations(): void {
    this.#skip?.();
  }

  click(click: Click): void {
    const state = this.store.getState();
    const usable = usableActions(state, this.localPlayer);
    if (!usable && click.kind !== 'cancel') return;
    const result = resolveClick(usable ?? [], state.selection, click);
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
    if (this.#clock !== null) clearInterval(this.#clock);
    this.#connection.dispose();
  }
}

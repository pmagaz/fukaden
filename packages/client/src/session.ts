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
import type { GameConnection, GameLogExport } from './connection/game-connection.ts';
import { LocalConnection } from './connection/local-connection.ts';
import type { ServerConnection } from './connection/server-connection.ts';
import { bossOf, gameData } from './game-data.ts';
import { resolveClick, type Click } from './input/selection.ts';
import { usableActions } from './input/usable-actions.ts';
import { settingsStore } from './settings/settings-store.ts';
import { createGameStore, type GameStore, type GameStoreState } from './store/game-store.ts';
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
  /** Play this online match instead of a local game (the other options are then ignored). */
  online?: ServerConnection;
  /** Injectable for tests. */
  bot?: BotClient;
  sleep?: (ms: number) => Promise<void>;
}

/** One game, local or online: wires a connection to a store and turns clicks into actions. */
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
  readonly #connection: GameConnection;
  /** Set for a game against the computer. */
  readonly #local: LocalConnection | null = null;
  readonly #online: ServerConnection | null = null;
  #animator: ((batch: Batch) => void) | null = null;
  #skip: (() => void) | null = null;
  #pendingEvents: GameEvent[] = [];
  #timer: TurnTimer | null = null;
  #clock: ReturnType<typeof setInterval> | null = null;
  /** Listeners on the connection, removed on dispose. */
  #unsubscribe: (() => void)[] = [];

  constructor(options: SessionOptions = {}) {
    this.store = createGameStore();
    const { cardBack } = settingsStore.getState();
    this.cardBacks = [cardBack, rivalCardBack(cardBack)];
    if (options.online) {
      this.#online = options.online;
      this.#connection = options.online;
      this.#listen();
      this.#watchOnline(options.online);
      return;
    }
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
    const local = new LocalConnection(connOptions);
    this.#local = local;
    this.#connection = local;
    this.#listen();
    local.onBotError((error) => this.store.setState({ lastError: error.message }));
    local.onBotDecision((ms) =>
      this.store.setState(({ botTiming: t }) => ({
        botTiming: {
          count: t.count + 1,
          averageMs: (t.averageMs * t.count + ms) / (t.count + 1),
          maxMs: Math.max(t.maxMs, ms),
        },
      })),
    );
    local.start(options.seed === undefined ? {} : { seed: options.seed });
    this.store.setState({ seed: local.seed });
    if (turnSeconds > 0) this.#startClock(turnSeconds);
  }

  /** Both connections send a batch's events first, then the view after them. */
  #listen(): void {
    const offEvents = this.#connection.onEvents((events) => {
      this.#pendingEvents.push(...events);
      this.store.setState((s) => ({ events: [...s.events, ...events] }));
    });
    const offView = this.#connection.onView((view) => {
      const events = this.#pendingEvents;
      this.#pendingEvents = [];
      this.store.setState({ view, legal: this.#connection.legalActions(), selection: null });
      if (this.#animator && events.length) this.#animator({ events, view });
      else if (!this.store.getState().animating) this.showAll();
    });
    this.#unsubscribe.push(offEvents, offView);
  }

  /** Online, the server keeps the turn clock and ends turns; this only shows its time. */
  #watchOnline(online: ServerConnection): void {
    const sync = () => {
      const t = online.timer;
      const left =
        t && t.player !== null
          ? Math.max(0, Math.ceil((t.deadline - performance.now()) / 1000))
          : null;
      const patch: Partial<GameStoreState> = {};
      if (left !== this.store.getState().secondsLeft) patch.secondsLeft = left;
      if (online.info !== this.store.getState().online) patch.online = online.info;
      if (online.chat !== this.store.getState().chat) patch.chat = online.chat;
      if (Object.keys(patch).length) this.store.setState(patch);
    };
    this.#unsubscribe.push(online.onInfo(sync));
    sync();
    this.#clock = setInterval(sync, 200);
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

  /** Online only: sends a chat line; resolves with the reason when it was not sent. */
  sendChat(text: string): Promise<string | null> {
    return this.#online?.sendChat(text) ?? Promise.resolve('There is no chat in this game.');
  }

  /** Seed + decks + actions; only a local game has them (the server keeps its own). */
  exportLog(): GameLogExport | null {
    return this.#local?.exportLog() ?? null;
  }

  get isOnline(): boolean {
    return this.#online !== null;
  }

  /**
   * Stops this session. A local game ends with it; an online match does not: React may remount the
   * screen (StrictMode), so whoever owns the match leaves it (`ServerConnection.dispose`).
   */
  dispose(): void {
    if (this.#clock !== null) clearInterval(this.#clock);
    for (const off of this.#unsubscribe.splice(0)) off();
    if (!this.#online) this.#connection.dispose();
  }
}

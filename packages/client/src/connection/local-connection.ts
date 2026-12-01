import {
  applyAction,
  createGame,
  filterEventsFor,
  getLegalActions,
  getPlayerView,
  otherPlayer,
  type Action,
  type BossDefinition,
  type CardDefinition,
  type ClassDefinition,
  type ClassId,
  type EngineError,
  type GameEvent,
  type GameState,
  type HeroPowerDefinition,
  type PlayerId,
  type PlayerView,
} from '@card-game/engine';
import type { BotClient } from './bot-client.ts';
import type { GameConnection, GameLogExport, StartOptions } from './game-connection.ts';

export interface LocalConnectionOptions {
  cards: CardDefinition[];
  decks: [string[], string[]];
  /** Omitted = classless. */
  classes?: [ClassId | null, ClassId | null];
  classDefinitions?: ClassDefinition[];
  heroPowers?: HeroPowerDefinition[];
  /** The bot is this boss and plays second (17-bosses.md). */
  boss?: BossDefinition;
  bot: BotClient;
  /** Pause before each bot action so the player can follow (ms). */
  botDelayMs?: number;
  /** The bot ends its turn after this long (ms); 0 or omitted = no limit. */
  turnMs?: number;
  /** Seat of the human player. */
  localPlayer?: PlayerId;
  /** Random seed source; injectable for tests. */
  randomSeed?: () => number;
  /** Awaitable pause; injectable for tests. */
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function cryptoSeed(): number {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0] ?? 1;
}

/**
 * Iteration-1 connection: the engine runs in the browser. The full state stays in a private field;
 * listeners only ever get the local player's view and filtered events.
 */
export class LocalConnection implements GameConnection {
  readonly localPlayer: PlayerId;
  readonly #options: LocalConnectionOptions;
  #state: GameState | null = null;
  #seed = 0;
  #actions: Action[] = [];
  #eventListeners = new Set<(events: GameEvent[]) => void>();
  #viewListeners = new Set<(view: PlayerView) => void>();
  #disposed = false;
  #botRunning = false;
  /** The bot's current turn and when it began. */
  #botTurn = { turn: -1, start: 0 };
  #botError: ((error: Error) => void) | null = null;
  #botTiming: ((ms: number) => void) | null = null;

  constructor(options: LocalConnectionOptions) {
    this.#options = options;
    this.localPlayer = options.localPlayer ?? 0;
  }

  get botPlayer(): PlayerId {
    return otherPlayer(this.localPlayer);
  }

  get seed(): number {
    return this.#seed;
  }

  /** Called when the bot fails; the game cannot continue without it. */
  onBotError(callback: (error: Error) => void): void {
    this.#botError = callback;
  }
  /** Reports how long each bot decision took, worker round trip included (phase 5.8). */
  onBotDecision(listener: (ms: number) => void): void {
    this.#botTiming = listener;
  }

  start(options: StartOptions = {}): void {
    this.#seed = options.seed ?? (this.#options.randomSeed ?? cryptoSeed)();
    const { classes, classDefinitions, heroPowers, boss } = this.#options;
    const me = this.localPlayer;
    const created = createGame({
      ...(classes ? { classes } : {}),
      ...(classDefinitions ? { classDefinitions } : {}),
      ...(heroPowers ? { heroPowers } : {}),
      ...(boss
        ? { bosses: me === 0 ? ([null, boss] as const) : ([boss, null] as const), firstPlayer: me }
        : {}),
      seed: this.#seed,
      decks: this.#options.decks,
      cards: this.#options.cards,
    });
    if (!created.ok) throw new Error(created.errors.join('\n'));
    this.#state = created.state;
    this.#actions = [];
    this.#publish([]);
    void this.#runBot();
  }

  async send(action: Action): Promise<EngineError | null> {
    if (action.player !== this.localPlayer) {
      return { code: 'NOT_YOUR_TURN', message: 'You can only act for yourself.' };
    }
    const error = this.#apply(action);
    if (!error) void this.#runBot();
    return error;
  }

  onEvents(callback: (events: GameEvent[]) => void): () => void {
    this.#eventListeners.add(callback);
    return () => this.#eventListeners.delete(callback);
  }

  onView(callback: (view: PlayerView) => void): () => void {
    this.#viewListeners.add(callback);
    if (this.#state) callback(getPlayerView(this.#state, this.localPlayer));
    return () => this.#viewListeners.delete(callback);
  }

  legalActions(): Action[] {
    return this.#state ? getLegalActions(this.#state, this.localPlayer) : [];
  }

  /** Seed + decks + actions: enough to reproduce the game exactly (dev tools, bug reports). */
  exportLog(): GameLogExport {
    return {
      seed: this.#seed,
      decks: [[...this.#options.decks[0]], [...this.#options.decks[1]]],
      classes: this.#options.classes ?? [null, null],
      ...(this.#options.boss ? { boss: this.#options.boss.id } : {}),
      actions: this.#actions.map((a) => structuredClone(a)),
    };
  }

  dispose(): void {
    this.#disposed = true;
    this.#options.bot.dispose();
    this.#eventListeners.clear();
    this.#viewListeners.clear();
  }

  #apply(action: Action): EngineError | null {
    if (!this.#state || this.#disposed) {
      return { code: 'GAME_OVER', message: 'No game is running.' };
    }
    const r = applyAction(this.#state, action);
    if (!r.ok) return r.error;
    this.#state = r.state;
    this.#actions.push(action);
    this.#publish(r.events);
    return null;
  }

  #publish(events: GameEvent[]): void {
    const state = this.#state;
    if (!state) return;
    const filtered = filterEventsFor(events, this.localPlayer);
    const view = getPlayerView(state, this.localPlayer);
    if (filtered.length) for (const cb of this.#eventListeners) cb(filtered);
    for (const cb of this.#viewListeners) cb(view);
  }

  /** Lets the bot act until it is the human's turn (or the game ends). */
  async #runBot(): Promise<void> {
    if (this.#botRunning) return;
    this.#botRunning = true;
    const bot = this.#options.bot;
    const me = this.botPlayer;
    const sleep = this.#options.sleep ?? defaultSleep;
    try {
      for (;;) {
        const state = this.#state;
        if (!state || this.#disposed || state.phase === 'over') return;
        const view = getPlayerView(state, me);
        const legal = getLegalActions(state, me);
        let action: Action;
        if (state.phase === 'mulligan') {
          if (state.players[me].mulliganDone) return;
          action = await bot.chooseMulligan(view, legal);
        } else {
          if (state.activePlayer !== me) return;
          // Think pause (phase 4.10): the base delay plus up to 70 % jitter, so 550 ms → 0.55–0.94 s.
          const base = this.#options.botDelayMs ?? 0;
          await sleep(base > 0 ? base * (1 + Math.random() * 0.7) : 0);
          if (this.#disposed) return;
          const started = performance.now();
          if (this.#botTurn.turn !== state.turn) {
            this.#botTurn = { turn: state.turn, start: started };
          }
          const limit = this.#options.turnMs ?? 0;
          const endTurn = legal.find((a) => a.type === 'EndTurn');
          const late = limit > 0 && started - this.#botTurn.start >= limit;
          action = late && endTurn ? endTurn : await bot.chooseAction(view, legal);
          this.#botTiming?.(performance.now() - started);
        }
        if (this.#disposed) return;
        // The human may have acted meanwhile (e.g. conceded); decide again on the new state.
        if (this.#state !== state) continue;
        const error = this.#apply(action);
        if (error) throw new Error(`bot chose an illegal action: ${error.code}`);
      }
    } catch (error) {
      if (!this.#disposed)
        this.#botError?.(error instanceof Error ? error : new Error(String(error)));
    } finally {
      this.#botRunning = false;
    }
  }
}

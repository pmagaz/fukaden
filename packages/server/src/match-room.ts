import { randomInt } from 'node:crypto';
import { ErrorCode, Room, ServerError, type Client } from '@colyseus/core';
import {
  ENGINE_VERSION,
  otherPlayer,
  type Action,
  type GameEvent,
  type PlayerId,
} from '@card-game/engine';
import {
  ClientMessage,
  parseActionMessage,
  parseChatText,
  parseJoinOptions,
  PROTOCOL_VERSION,
  ServerMessage,
  type ActionReply,
  type ChatHistoryMessage,
  type ChatLine,
  type ChatReply,
  type JoinedMessage,
  type JoinOptions,
  type OpponentStatus,
  type OpponentStatusMessage,
  type PingReply,
  type TurnTimerMessage,
  type UpdateMessage,
} from '@card-game/protocol';
import type { ChatStore } from './chat-store.ts';
import type { Config } from './config.ts';
import type { ServerGameData } from './game-data.ts';
import { Match } from './match.ts';
import type { MatchStore } from './match-store.ts';

export interface MatchRoomDeps {
  config: Config['match'];
  data: ServerGameData;
  store: MatchStore;
  chatConfig: Config['chat'];
  chat: ChatStore;
  /** Seed source; injectable for tests. */
  randomSeed?: () => number;
  now?: () => number;
  logger?: RoomLogger;
}

/** Problems only: the normal course of a match is not logged. */
export interface RoomLogger {
  warn: (message: string) => void;
  error: (message: string, error?: unknown) => void;
}

const consoleLogger: RoomLogger = {
  warn: (m) => console.warn(m),
  error: (m, e) => console.error(m, e ?? ''),
};

interface Seat {
  sessionId: string;
  options: JoinOptions;
  nickname: string;
  /** False while the player is inside the reconnection grace period. */
  connected: boolean;
}

interface Timer {
  key: string;
  deadline: number;
  warned: boolean;
  handles: ReturnType<typeof setTimeout>[];
}

const SEATS = [0, 1] as const;

/**
 * Builds the room class for one server. Dependencies are closed over rather than passed as room
 * options, because room options come from clients.
 */
export function createMatchRoom(deps: MatchRoomDeps): new () => Room {
  const cfg = deps.config;
  const now = deps.now ?? Date.now;
  const logger = deps.logger ?? consoleLogger;
  const log = logger.error;
  const randomSeed = deps.randomSeed ?? (() => randomInt(1, 2 ** 32 - 1));
  const guestName = () => `Guest-${randomInt(1000, 10000)}`;

  return class MatchRoom extends Room {
    override maxClients = 2;
    override maxMessagesPerSecond = cfg.maxMessagesPerSecond;

    #seats: [Seat | null, Seat | null] = [null, null];
    #match: Match | null = null;
    #timer: Timer | null = null;
    /** Someone's connection reached the room; false when only a reserved seat ever existed. */
    #connected = false;
    /** A join was refused (and logged); a room left empty by it is no surprise. */
    #rejected = false;
    /** Snapshot writes run one after another, so an older one never overwrites a newer one. */
    #saving: Promise<void> = Promise.resolve();
    /** Chat writes, in order; a history read waits for the writes before it. */
    #chatSaving: Promise<void> = Promise.resolve();
    #chatId = 0;
    /** When each seat sent its recent chat lines (rate limit). */
    #chatTimes: [number[], number[]] = [[], []];

    override onCreate(options: unknown): void {
      const priv = (options as { private?: unknown } | null)?.private === true;
      if (priv) void this.setPrivate(true);

      this.onMessage(ClientMessage.Action, (client: Client, payload: unknown): ActionReply => {
        return { error: this.#handleAction(client, payload) };
      });
      this.onMessage(ClientMessage.Ping, (): PingReply => ({ serverTime: now() }));
      this.onMessage(ClientMessage.Chat, (client: Client, payload: unknown): ChatReply => {
        return { error: this.#handleChat(client, payload) };
      });
    }

    /** Runs before a seat is reserved: bad versions or classes never take a seat. */
    override onAuth(_client: Client, options: unknown): JoinOptions {
      const parsed = parseJoinOptions(options, {
        protocolVersion: PROTOCOL_VERSION,
        engineVersion: ENGINE_VERSION,
      });
      if (!parsed.ok) {
        // Mostly an outdated client (protocol or engine version).
        logger.warn(`match ${this.roomId}: join rejected: ${parsed.error}`);
        this.#rejected = true;
        throw new ServerError(ErrorCode.AUTH_FAILED, parsed.error);
      }
      return parsed.value;
    }

    override onJoin(client: Client): void {
      const seat: PlayerId = this.#seats[0] === null ? 0 : 1;
      if (this.#seats[seat] !== null || this.#match) {
        logger.warn(`match ${this.roomId}: join rejected: the match is full`);
        throw new ServerError(ErrorCode.APPLICATION_ERROR, 'This match is full.');
      }
      const options = client.auth as JoinOptions;
      const info: Seat = {
        sessionId: client.sessionId,
        options,
        nickname: options.nickname ?? guestName(),
        connected: true,
      };
      this.#seats[seat] = info;
      this.#connected = true;
      client.userData = { seat };
      this.#sendJoined(seat);
      const other = this.#seats[otherPlayer(seat)];
      this.#sendStatus(seat, other ? 'connected' : 'waiting');
      if (other) this.#sendStatus(otherPlayer(seat), 'connected');
      this.#sendChatHistory(seat);
      if (this.#seats[0] && this.#seats[1]) this.#startMatch();
    }

    override onDrop(client: Client): void {
      const seat = this.#seatOf(client);
      const match = this.#match;
      if (seat === null || !match || match.isOver) return;
      const info = this.#seats[seat];
      if (info) info.connected = false;
      this.#sendStatus(otherPlayer(seat), 'reconnecting');
      // Rejected when the grace period ends (or the room closes); Colyseus then calls onLeave.
      this.allowReconnection(client, cfg.reconnectGraceSeconds).catch(() => {});
    }

    override onReconnect(client: Client): void {
      const seat = this.#seatOf(client);
      if (seat === null) return;
      const info = this.#seats[seat];
      if (info) info.connected = true;
      this.#sendJoined(seat);
      this.#sendStatus(seat, 'connected');
      this.#sendStatus(otherPlayer(seat), 'connected');
      if (this.#match) {
        this.#send<UpdateMessage>(seat, ServerMessage.Update, {
          events: [],
          view: this.#match.viewFor(seat),
          legal: this.#match.legalFor(seat),
        });
      }
      this.#sendTimer(seat);
      this.#sendChatHistory(seat);
    }

    /** Left for good: on purpose, or the grace period ran out. A running match is forfeited. */
    override onLeave(client: Client): void {
      const seat = this.#seatOf(client);
      if (seat === null) return;
      const match = this.#match;
      if (!match) {
        this.#seats[seat] = null; // Still waiting for an opponent: free the seat.
        return;
      }
      const info = this.#seats[seat];
      // Dropped earlier and the grace period ran out (a player who quits is still connected).
      if (info && !info.connected && !match.isOver) {
        logger.warn(
          `match ${match.matchId}: seat ${seat} lost the connection and did not return within ${cfg.reconnectGraceSeconds}s, forfeited`,
        );
      }
      if (info) info.connected = false;
      this.#sendStatus(otherPlayer(seat), 'left');
      if (!match.isOver) this.#applyAndPublish(seat, { type: 'Concede', player: seat });
    }

    override async onDispose(): Promise<void> {
      this.#clearTimer();
      if (!this.#connected && !this.#rejected) {
        // Matchmaking reserved a seat, but the player's connection (WebSocket) never came: the
        // client shows "Could not connect to the game". Usually a proxy or the player's network.
        logger.warn(
          `match ${this.roomId}: closed unused, the reserved seat's connection never arrived (WebSocket blocked or failed?)`,
        );
      }
      if (this.#match) {
        await this.#saving;
        await deps.store.end(this.#match.matchId).catch((e) => log('match end failed', e));
      }
    }

    // -----------------------------------------------------------------------

    #startMatch(): void {
      const [a, b] = this.#seats;
      if (!a || !b) return;
      this.#match = new Match(deps.data, {
        matchId: this.roomId,
        seed: randomSeed(),
        classes: [a.options.classId, b.options.classId],
        startedAt: now(),
      });
      // Nobody takes a seat freed by a player who leaves mid-match.
      void this.lock();
      this.#persist();
      this.#publish([]);
      this.#syncTimer();
    }

    #handleAction(client: Client, payload: unknown): ActionReply['error'] {
      const seat = this.#seatOf(client);
      const match = this.#match;
      if (seat === null || !match) {
        return { code: 'WRONG_PHASE', message: 'The match has not started.' };
      }
      const action = parseActionMessage(payload);
      if (!action) return { code: 'INVALID_ACTION', message: 'Malformed action.' };
      return this.#applyAndPublish(seat, action);
    }

    #applyAndPublish(seat: PlayerId, action: Action): ActionReply['error'] {
      const match = this.#match;
      if (!match) return { code: 'WRONG_PHASE', message: 'The match has not started.' };
      const r = match.apply(seat, action);
      if (!r.ok) return r.error;
      this.#persist();
      this.#publish(r.events);
      this.#syncTimer();
      if (match.isOver) this.#finish();
      return null;
    }

    /** Each player gets only their own view and their filtered events (rules §13). */
    #publish(events: GameEvent[]): void {
      const match = this.#match;
      if (!match) return;
      for (const seat of SEATS) {
        this.#send<UpdateMessage>(seat, ServerMessage.Update, {
          events: match.eventsFor(events, seat),
          view: match.viewFor(seat),
          legal: match.legalFor(seat),
        });
      }
    }

    #persist(): void {
      const match = this.#match;
      if (!match) return;
      const snapshot = match.snapshot(now());
      this.#saving = this.#saving
        .then(() => deps.store.save(snapshot))
        .catch((e) => log(`snapshot save failed for match ${match.matchId}`, e));
    }

    #finish(): void {
      this.#clearTimer();
      const match = this.#match;
      if (!match) return;
      this.#saving = this.#saving
        .then(() => deps.store.end(match.matchId))
        .catch((e) => log(`match end failed for ${match.matchId}`, e));
    }

    // Turn timer (phase 7.7) ------------------------------------------------

    /** Starts a new timer when a turn (or the mulligan) starts; keeps it otherwise. */
    #syncTimer(): void {
      const key = this.#match?.timerKey() ?? null;
      if (key === this.#timer?.key) return;
      this.#clearTimer();
      if (key === null) return;
      const started = now();
      const timer: Timer = { key, deadline: started + cfg.turnMs, warned: false, handles: [] };
      this.#timer = timer;
      if (cfg.warningMs > 0) {
        timer.handles.push(
          setTimeout(() => {
            timer.warned = true;
            for (const seat of SEATS) this.#sendTimer(seat);
          }, cfg.turnMs - cfg.warningMs),
        );
      }
      timer.handles.push(setTimeout(() => this.#onTimeout(key), cfg.turnMs));
      for (const seat of SEATS) this.#sendTimer(seat);
    }

    #onTimeout(key: string): void {
      const match = this.#match;
      if (!match || this.#timer?.key !== key) return;
      for (const action of match.timeoutActions()) {
        const error = this.#applyAndPublish(action.player, action);
        if (error) log(`timeout action rejected in ${match.matchId}: ${error.code}`);
      }
    }

    #clearTimer(): void {
      for (const h of this.#timer?.handles ?? []) clearTimeout(h);
      this.#timer = null;
    }

    #sendTimer(seat: PlayerId): void {
      const timer = this.#timer;
      const match = this.#match;
      if (!timer || !match) return;
      this.#send<TurnTimerMessage>(seat, ServerMessage.TurnTimer, {
        player: match.phase === 'mulligan' ? null : match.activePlayer,
        remainingMs: Math.max(0, timer.deadline - now()),
        totalMs: cfg.turnMs,
        warning: timer.warned,
      });
    }

    // Chat --------------------------------------------------------------------

    /** Sends the line to both players at once; Redis keeps it for whoever (re)joins later. */
    #handleChat(client: Client, payload: unknown): ChatReply['error'] {
      const seat = this.#seatOf(client);
      const info = seat === null ? null : this.#seats[seat];
      if (seat === null || !info) return 'Not in this match.';
      const text = parseChatText(payload);
      if (text === null) return 'Empty or too long message.';
      const at = now();
      const recent = this.#chatTimes[seat].filter((t) => at - t < 10_000);
      if (recent.length >= deps.chatConfig.maxLinesPer10s) {
        this.#chatTimes[seat] = recent;
        return 'Slow down: too many messages.';
      }
      this.#chatTimes[seat] = [...recent, at];
      const line: ChatLine = { id: ++this.#chatId, seat, nickname: info.nickname, text, at };
      for (const s of SEATS) this.#send<ChatLine>(s, ServerMessage.Chat, line);
      const roomId = this.roomId;
      this.#chatSaving = this.#chatSaving
        .then(() => deps.chat.append(roomId, line))
        .catch((e) => log(`chat save failed for match ${roomId}`, e));
      return null;
    }

    #sendChatHistory(seat: PlayerId): void {
      const roomId = this.roomId;
      this.#chatSaving = this.#chatSaving
        .then(async () => {
          const lines = await deps.chat.history(roomId);
          if (lines.length)
            this.#send<ChatHistoryMessage>(seat, ServerMessage.ChatHistory, { lines });
        })
        .catch((e) => log(`chat history failed for match ${roomId}`, e));
    }

    // Helpers ---------------------------------------------------------------

    #seatOf(client: Client): PlayerId | null {
      for (const seat of SEATS) {
        if (this.#seats[seat]?.sessionId === client.sessionId) return seat;
      }
      return null;
    }

    #send<T>(seat: PlayerId, type: string, message: T): void {
      const info = this.#seats[seat];
      if (!info) return;
      this.clients.getById(info.sessionId)?.send(type, message);
    }

    #sendJoined(seat: PlayerId): void {
      const info = this.#seats[seat];
      if (!info) return;
      this.#send<JoinedMessage>(seat, ServerMessage.Joined, {
        matchId: this.roomId,
        seat,
        nickname: info.nickname,
      });
    }

    #sendStatus(seat: PlayerId, status: OpponentStatus): void {
      const nickname = this.#seats[otherPlayer(seat)]?.nickname ?? null;
      this.#send<OpponentStatusMessage>(seat, ServerMessage.OpponentStatus, { status, nickname });
    }
  };
}

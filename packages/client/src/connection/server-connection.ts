import {
  ENGINE_VERSION,
  type Action,
  type ClassId,
  type EngineError,
  type GameEvent,
  type PlayerId,
  type PlayerView,
} from '@card-game/engine';
import {
  ClientMessage,
  MATCH_ROOM,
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
  type TurnTimerMessage,
  type UpdateMessage,
} from '@card-game/protocol';
import { Client, type Room } from '@colyseus/sdk';
import type { GameConnection } from './game-connection.ts';

/** The part of a Colyseus room the connection uses; a fake one stands in for it in tests. */
export interface MatchRoomLike {
  readonly roomId: string;
  onMessage(type: string, callback: (payload: unknown) => void): unknown;
  send(type: string, payload: unknown, callback: (reply: unknown, error?: Error) => void): void;
  leave(consented?: boolean): Promise<unknown>;
  onLeave(callback: (code: number) => void): unknown;
  onDrop(callback: () => void): unknown;
  onReconnect(callback: () => void): unknown;
}

export interface OnlineInfo {
  matchId: string;
  /** Own display name, as the server knows it. */
  nickname: string | null;
  opponent: string | null;
  opponentStatus: OpponentStatus;
  /** Our own link to the server. */
  link: 'connected' | 'reconnecting' | 'closed';
}

/** The server's turn clock; `deadline` is on this page's `performance.now()` scale. */
export interface OnlineTimer {
  player: PlayerId | null;
  deadline: number;
  warning: boolean;
}

/** Lines kept on the client; the server keeps fewer, so this only bounds a very long match. */
const CHAT_KEEP = 200;

/** Adds lines to the chat, once each (history and live lines overlap), in the server's order. */
export function mergeChat(chat: readonly ChatLine[], lines: readonly ChatLine[]): ChatLine[] {
  const byId = new Map(chat.map((l) => [l.id, l]));
  for (const l of lines) byId.set(l.id, l);
  return [...byId.values()].sort((a, b) => a.id - b.id).slice(-CHAT_KEEP);
}

/**
 * Iteration-2 connection (phase 7.5): the server runs the engine; this only forwards actions and
 * hands on what the server sends. It never has the full state, so legal actions come from the server.
 */
export class ServerConnection implements GameConnection {
  readonly #room: MatchRoomLike;
  readonly #now: () => number;
  #seat: PlayerId = 0;
  #latest: UpdateMessage | null = null;
  #info: OnlineInfo;
  #timer: OnlineTimer | null = null;
  #chat: ChatLine[] = [];
  #eventListeners = new Set<(events: GameEvent[]) => void>();
  #viewListeners = new Set<(view: PlayerView) => void>();
  #infoListeners = new Set<() => void>();
  #disposed = false;

  /** Create it right after joining, so no message from the server is missed. */
  constructor(room: MatchRoomLike, now: () => number = () => performance.now()) {
    this.#room = room;
    this.#now = now;
    this.#info = {
      matchId: room.roomId,
      nickname: null,
      opponent: null,
      opponentStatus: 'waiting',
      link: 'connected',
    };
    room.onMessage(ServerMessage.Joined, (p) => {
      const m = p as JoinedMessage;
      this.#seat = m.seat;
      this.#setInfo({ nickname: m.nickname });
    });
    room.onMessage(ServerMessage.OpponentStatus, (p) => {
      const m = p as OpponentStatusMessage;
      this.#setInfo({ opponentStatus: m.status, opponent: m.nickname });
    });
    room.onMessage(ServerMessage.TurnTimer, (p) => {
      const m = p as TurnTimerMessage;
      this.#timer = { player: m.player, deadline: this.#now() + m.remainingMs, warning: m.warning };
      this.#emitInfo();
    });
    room.onMessage(ServerMessage.Update, (p) => this.#onUpdate(p as UpdateMessage));
    room.onMessage(ServerMessage.Chat, (p) => this.#addChat([p as ChatLine]));
    room.onMessage(ServerMessage.ChatHistory, (p) =>
      this.#addChat((p as ChatHistoryMessage).lines),
    );
    room.onDrop(() => this.#setInfo({ link: 'reconnecting' }));
    room.onReconnect(() => this.#setInfo({ link: 'connected' }));
    room.onLeave(() => this.#setInfo({ link: 'closed' }));
  }

  get localPlayer(): PlayerId {
    return this.#seat;
  }
  get info(): OnlineInfo {
    return this.#info;
  }
  get timer(): OnlineTimer | null {
    return this.#timer;
  }
  /** The room's chat, oldest first; a new array on every change. */
  get chat(): readonly ChatLine[] {
    return this.#chat;
  }
  /** What this player sees of the match; null before it begins. */
  get view(): PlayerView | null {
    return this.#latest?.view ?? null;
  }
  /** The match has begun: both seats are filled and the first view arrived. */
  get started(): boolean {
    return this.#latest !== null;
  }

  /** The room was joined before this object existed, so there is nothing to start. */
  start(): void {}

  send(action: Action): Promise<EngineError | null> {
    if (this.#disposed || this.#info.link === 'closed') {
      return Promise.resolve({ code: 'GAME_OVER', message: 'Not connected to the match.' });
    }
    return new Promise((resolve) => {
      this.#room.send(ClientMessage.Action, action, (reply, error) => {
        if (error) resolve({ code: 'INVALID_ACTION', message: 'Connection lost; try again.' });
        else resolve((reply as ActionReply).error);
      });
    });
  }

  /** Sends a chat line; resolves with the server's reason when it was refused. */
  sendChat(text: string): Promise<string | null> {
    if (this.#disposed || this.#info.link !== 'connected') {
      return Promise.resolve('Not connected to the match.');
    }
    return new Promise((resolve) => {
      this.#room.send(ClientMessage.Chat, text, (reply, error) => {
        if (error) resolve('Connection lost; try again.');
        else resolve((reply as ChatReply).error);
      });
    });
  }

  onEvents(callback: (events: GameEvent[]) => void): () => void {
    this.#eventListeners.add(callback);
    return () => this.#eventListeners.delete(callback);
  }

  onView(callback: (view: PlayerView) => void): () => void {
    this.#viewListeners.add(callback);
    if (this.#latest) callback(this.#latest.view);
    return () => this.#viewListeners.delete(callback);
  }

  /** Names, opponent status, link state, timer or chat changed. */
  onInfo(callback: () => void): () => void {
    this.#infoListeners.add(callback);
    return () => this.#infoListeners.delete(callback);
  }

  legalActions(): Action[] {
    return this.#latest?.legal ?? [];
  }

  /** Leaves the match; the server counts a running match as conceded. */
  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#eventListeners.clear();
    this.#viewListeners.clear();
    this.#infoListeners.clear();
    if (this.#info.link !== 'closed') void this.#room.leave(true).catch(() => {});
  }

  #onUpdate(m: UpdateMessage): void {
    this.#latest = m;
    if (m.events.length) for (const cb of this.#eventListeners) cb(m.events);
    for (const cb of this.#viewListeners) cb(m.view);
  }

  #addChat(lines: readonly ChatLine[]): void {
    this.#chat = mergeChat(this.#chat, lines);
    this.#emitInfo();
  }

  #setInfo(patch: Partial<OnlineInfo>): void {
    this.#info = { ...this.#info, ...patch };
    this.#emitInfo();
  }

  #emitInfo(): void {
    for (const cb of this.#infoListeners) cb();
  }
}

// ---------------------------------------------------------------------------
// Joining
// ---------------------------------------------------------------------------

export type OnlineMode =
  /** Any open public room, or a new one: the first player waits for the next. */
  | { kind: 'quick' }
  /** A private room; its id is the code to share. */
  | { kind: 'create' }
  | { kind: 'code'; code: string };

export interface JoinRequest {
  mode: OnlineMode;
  classId: ClassId | null;
  /** Blank = the server picks a guest name. */
  nickname: string;
}

/**
 * Where the match server is: `VITE_SERVER_URL`, or `/api` on the page's own origin. The site's web
 * server (and Vite's dev and preview servers) forward `/api` to the match server.
 */
export function serverUrl(): string {
  const configured = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (configured) return configured;
  return `${window.location.origin}/api`;
}

/** Joins a match room. Rejects with a readable message (version mismatch, unknown code, server down). */
export async function joinOnline(
  request: JoinRequest,
  client: Client = new Client(serverUrl()),
): Promise<ServerConnection> {
  const options: JoinOptions = {
    protocolVersion: PROTOCOL_VERSION,
    engineVersion: ENGINE_VERSION,
    classId: request.classId,
    ...(request.nickname.trim() ? { nickname: request.nickname.trim() } : {}),
  };
  let room: Room;
  try {
    const { mode } = request;
    room =
      mode.kind === 'quick'
        ? await client.joinOrCreate(MATCH_ROOM, options)
        : mode.kind === 'create'
          ? await client.create(MATCH_ROOM, { ...options, private: true })
          : await client.joinById(mode.code.trim(), options);
  } catch (error) {
    throw new Error(joinErrorMessage(error, request.mode), { cause: error });
  }
  return new ServerConnection(room as unknown as MatchRoomLike);
}

function joinErrorMessage(error: unknown, mode: OnlineMode): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/version|nickname|class/i.test(message)) return message;
  if (mode.kind === 'code' && /not found|invalid|locked|full|expired/i.test(message)) {
    return 'No open game with that code.';
  }
  if (/fetch|network|ECONNREFUSED|Failed|connect/i.test(message)) {
    return import.meta.env.DEV
      ? 'Cannot reach the game server. Start it with `npm run dev` (or `pnpm server`).'
      : 'Cannot reach the game server.';
  }
  if (message) return message;
  // The seat was reserved but its connection (WebSocket) failed: browsers give no reason, at most
  // a close code. Shown, and logged, so the cause can be found.
  const code = (error as { code?: unknown } | null)?.code;
  console.error('join failed after matchmaking: the game connection (WebSocket) closed', error);
  return typeof code === 'number'
    ? `Could not connect to the game (code ${code}).`
    : 'Could not connect to the game (connection failed).';
}

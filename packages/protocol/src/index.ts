/**
 * Messages between the browser and the match server (phase 7.1). Everything on the wire is plain
 * JSON-compatible data; the server validates every client message before it trusts it.
 */
import {
  CLASS_IDS,
  parseAction,
  type Action,
  type ClassId,
  type EngineError,
  type GameEvent,
  type PlayerId,
  type PlayerView,
} from '@card-game/engine';

/** Bump when a message changes shape. The server rejects joins with any other version. */
export const PROTOCOL_VERSION = 1;

/** Name the match room is registered under. */
export const MATCH_ROOM = 'match';

// ---------------------------------------------------------------------------
// Client → server
// ---------------------------------------------------------------------------

/** Sent with `create`, `join`, `joinById` or `joinOrCreate`. */
export interface JoinOptions {
  protocolVersion: number;
  engineVersion: string;
  /** `null` plays the classless starter deck. */
  classId: ClassId | null;
  /** Only read when the room is created: a private room is joined by its id (invite code). */
  private?: boolean;
  /** Display name; omitted or blank gets a generated `Guest-1234`. Not unique (no accounts yet). */
  nickname?: string;
}

export const NICKNAME_MIN = 3;
export const NICKNAME_MAX = 16;
const NICKNAME_RE = /^[A-Za-z0-9_-]+$/;

/** `null` for a blank name (a guest name is generated); an error message for a bad one. */
export function checkNickname(
  input: string,
): { ok: true; value: string | null } | { ok: false; error: string } {
  const name = input.trim();
  if (!name) return { ok: true, value: null };
  if (name.length < NICKNAME_MIN || name.length > NICKNAME_MAX) {
    return { ok: false, error: `Nickname must be ${NICKNAME_MIN}–${NICKNAME_MAX} characters.` };
  }
  if (!NICKNAME_RE.test(name)) {
    return { ok: false, error: 'Nickname may use letters, numbers, _ and - only.' };
  }
  return { ok: true, value: name };
}

export type JoinOptionsResult = { ok: true; value: JoinOptions } | { ok: false; error: string };

export function parseJoinOptions(
  input: unknown,
  expected: { protocolVersion: number; engineVersion: string },
): JoinOptionsResult {
  if (typeof input !== 'object' || input === null) return { ok: false, error: 'Missing options.' };
  const o = input as Record<string, unknown>;
  if (o['protocolVersion'] !== expected.protocolVersion) {
    return { ok: false, error: 'Protocol version mismatch: reload the page.' };
  }
  if (o['engineVersion'] !== expected.engineVersion) {
    return { ok: false, error: 'Game version mismatch: reload the page.' };
  }
  const classId = o['classId'] ?? null;
  if (classId !== null && !(CLASS_IDS as readonly unknown[]).includes(classId)) {
    return { ok: false, error: 'Unknown class.' };
  }
  const priv = o['private'];
  if (priv !== undefined && typeof priv !== 'boolean') {
    return { ok: false, error: 'Invalid options.' };
  }
  const rawName = o['nickname'];
  if (rawName !== undefined && typeof rawName !== 'string') {
    return { ok: false, error: 'Invalid nickname.' };
  }
  const name = checkNickname(rawName ?? '');
  if (!name.ok) return name;
  return {
    ok: true,
    value: {
      protocolVersion: expected.protocolVersion,
      engineVersion: expected.engineVersion,
      classId: classId as ClassId | null,
      ...(priv === undefined ? {} : { private: priv }),
      ...(name.value === null ? {} : { nickname: name.value }),
    },
  };
}

/** Client → server message types. */
export const ClientMessage = {
  /** Payload: an engine `Action` (mulligan, play, attack, hero power, end turn, concede). Replies with `ActionReply`. */
  Action: 'action',
  /** No payload. Replies with `PingReply`. */
  Ping: 'ping',
} as const;

/** Validates an action payload from the network; `null` if malformed. */
export function parseActionMessage(input: unknown): Action | null {
  return parseAction(input);
}

/** Reply to an `action` message: `null` when the engine accepted it. */
export interface ActionReply {
  error: EngineError | null;
}

export interface PingReply {
  serverTime: number;
}

// ---------------------------------------------------------------------------
// Server → client
// ---------------------------------------------------------------------------

/** Server → client message types. */
export const ServerMessage = {
  Joined: 'joined',
  Update: 'update',
  OpponentStatus: 'opponentStatus',
  TurnTimer: 'turnTimer',
} as const;

/** Sent on join and on every reconnect. */
export interface JoinedMessage {
  matchId: string;
  seat: PlayerId;
  /** Own display name (generated if none was given). */
  nickname: string;
}

/**
 * Events since the last update (already filtered for this player), the resulting view, and this
 * player's legal actions. Legal actions come from the server because computing them needs the full
 * state, which never leaves it.
 */
export interface UpdateMessage {
  events: GameEvent[];
  view: PlayerView;
  legal: Action[];
}

export type OpponentStatus =
  /** No opponent has joined yet. */
  | 'waiting'
  | 'connected'
  /** Dropped; may rejoin within the grace period. */
  | 'reconnecting'
  /** Left for good (the match was forfeited if it was running). */
  | 'left';

export interface OpponentStatusMessage {
  status: OpponentStatus;
  /** `null` while waiting for an opponent. */
  nickname: string | null;
}

/** Sent when a turn (or the mulligan) starts, when the warning time is reached, and on reconnect. */
export interface TurnTimerMessage {
  /** Whose turn; `null` during the mulligan (both players). */
  player: PlayerId | null;
  /** Time left when the message was sent. */
  remainingMs: number;
  totalMs: number;
  /** True once the warning time is reached (rope animation). */
  warning: boolean;
}

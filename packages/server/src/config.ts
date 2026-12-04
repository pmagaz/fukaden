import { TURN_SECONDS } from '@card-game/engine';

/** Everything the server reads from the environment (`.env` at the repo root; see `.env.example`). */
export interface Config {
  server: { host: string; port: number };
  match: {
    turnMs: number;
    /** Time left on the turn when the warning (rope) starts. */
    warningMs: number;
    reconnectGraceSeconds: number;
    /** 0 deletes a match's data from Redis when it ends; otherwise it expires after this long. */
    ttlAfterEndSeconds: number;
    /** Safety net for a running match whose server died: its snapshot expires after this long. */
    snapshotTtlSeconds: number;
    maxMessagesPerSecond: number;
    maxMessageBytes: number;
  };
  chat: {
    /** A room's chat expires from Redis this long after its last line. */
    ttlSeconds: number;
    /** Newest lines kept per room (and sent to a player who joins or reconnects). */
    maxLines: number;
    /** Lines one player may send per 10 seconds; more are refused. */
    maxLinesPer10s: number;
  };
  mongo: {
    uri: string;
    username: string | null;
    password: string | null;
    dbName: string;
    collections: { users: string; decks: string };
  };
  redis: {
    host: string;
    port: number;
    db: number;
    username: string | null;
    password: string | null;
    keyPrefix: string;
  };
}

export type Env = Readonly<Record<string, string | undefined>>;

export class ConfigError extends Error {
  override name = 'ConfigError';
}

/** Reads and validates the configuration. Throws a `ConfigError` listing every problem. */
export function loadConfig(env: Env): Config {
  const problems: string[] = [];

  const str = (key: string, fallback?: string): string => {
    const v = env[key]?.trim();
    if (v) return v;
    if (fallback !== undefined) return fallback;
    problems.push(`${key} is required`);
    return '';
  };
  const optional = (key: string): string | null => env[key]?.trim() || null;
  const int = (key: string, fallback: number, min: number, max: number): number => {
    const raw = env[key]?.trim();
    if (!raw) return fallback;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < min || n > max) {
      problems.push(`${key} must be an integer from ${min} to ${max} (got "${raw}")`);
      return fallback;
    }
    return n;
  };

  const turnSeconds = int('MATCH_TURN_SECONDS', TURN_SECONDS, 5, 600);
  const warningSeconds = int('MATCH_TURN_WARNING_SECONDS', 15, 0, 600);
  if (warningSeconds >= turnSeconds) {
    problems.push('MATCH_TURN_WARNING_SECONDS must be smaller than MATCH_TURN_SECONDS');
  }

  const config: Config = {
    server: {
      host: str('SERVER_HOST', '0.0.0.0'),
      port: int('SERVER_PORT', 2567, 1, 65535),
    },
    match: {
      turnMs: turnSeconds * 1000,
      warningMs: warningSeconds * 1000,
      reconnectGraceSeconds: int('MATCH_RECONNECT_GRACE_SECONDS', 90, 5, 600),
      ttlAfterEndSeconds: int('MATCH_TTL_AFTER_END_SECONDS', 0, 0, 30 * 24 * 3600),
      snapshotTtlSeconds: int('MATCH_SNAPSHOT_TTL_SECONDS', 4 * 3600, 60, 7 * 24 * 3600),
      maxMessagesPerSecond: int('MATCH_MAX_MESSAGES_PER_SECOND', 20, 1, 1000),
      maxMessageBytes: int('MATCH_MAX_MESSAGE_BYTES', 8192, 256, 1024 * 1024),
    },
    chat: {
      ttlSeconds: int('CHAT_TTL_SECONDS', 3600, 60, 7 * 24 * 3600),
      maxLines: int('CHAT_MAX_LINES', 50, 1, 1000),
      maxLinesPer10s: int('CHAT_MAX_LINES_PER_10S', 8, 1, 100),
    },
    mongo: {
      uri: str('DB_URI'),
      username: optional('DB_USERNAME'),
      password: optional('DB_PASSWORD'),
      dbName: str('DB_NAME', 'card-game'),
      collections: {
        users: str('DB_COLLECTION_USERS', 'users'),
        decks: str('DB_COLLECTION_DECKS', 'decks'),
      },
    },
    redis: {
      host: str('REDIS_HOST', '127.0.0.1'),
      port: int('REDIS_PORT', 6379, 1, 65535),
      db: int('REDIS_DB', 0, 0, 15),
      username: optional('REDIS_USERNAME'),
      password: optional('REDIS_PASSWORD'),
      keyPrefix: str('REDIS_KEY_PREFIX', 'card-game:'),
    },
  };

  if (config.mongo.uri && !/^mongodb(\+srv)?:\/\//.test(config.mongo.uri)) {
    problems.push('DB_URI must start with mongodb:// or mongodb+srv://');
  }
  if (problems.length) throw new ConfigError(`Invalid configuration:\n- ${problems.join('\n- ')}`);
  return config;
}

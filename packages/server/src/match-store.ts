import type { Action, ClassId, GameResult } from '@card-game/engine';
import type { Redis } from 'ioredis';

/**
 * Everything needed to rebuild a match exactly: the engine is deterministic, so seed + decks +
 * actions replay to the same state (03-architecture.md §3). Server-side only: it holds the seed
 * and deck order, so it is never sent to a client.
 */
export interface MatchSnapshot {
  matchId: string;
  engineVersion: string;
  seed: number;
  decks: [string[], string[]];
  classes: [ClassId | null, ClassId | null];
  actions: Action[];
  result: GameResult;
  startedAt: number;
  updatedAt: number;
}

/** Where running matches live (D2: Redis only; nothing is kept long term). */
export interface MatchStore {
  save(snapshot: MatchSnapshot): Promise<void>;
  load(matchId: string): Promise<MatchSnapshot | null>;
  /** The match ended (or its room closed): delete it, or let it expire per configuration. */
  end(matchId: string): Promise<void>;
}

export interface RedisMatchStoreOptions {
  keyPrefix: string;
  /** Expiry of a running match's snapshot, refreshed on every save. */
  snapshotTtlSeconds: number;
  /** 0 = delete when the match ends. */
  ttlAfterEndSeconds: number;
}

export class RedisMatchStore implements MatchStore {
  readonly #redis: Redis;
  readonly #options: RedisMatchStoreOptions;

  constructor(redis: Redis, options: RedisMatchStoreOptions) {
    this.#redis = redis;
    this.#options = options;
  }

  key(matchId: string): string {
    return `${this.#options.keyPrefix}match:${matchId}`;
  }

  async save(snapshot: MatchSnapshot): Promise<void> {
    await this.#redis.set(
      this.key(snapshot.matchId),
      JSON.stringify(snapshot),
      'EX',
      this.#options.snapshotTtlSeconds,
    );
  }

  async load(matchId: string): Promise<MatchSnapshot | null> {
    const raw = await this.#redis.get(this.key(matchId));
    return raw ? (JSON.parse(raw) as MatchSnapshot) : null;
  }

  async end(matchId: string): Promise<void> {
    const ttl = this.#options.ttlAfterEndSeconds;
    if (ttl > 0) await this.#redis.expire(this.key(matchId), ttl);
    else await this.#redis.del(this.key(matchId));
  }
}

/** For tests and for running without Redis. */
export class MemoryMatchStore implements MatchStore {
  readonly snapshots = new Map<string, MatchSnapshot>();

  async save(snapshot: MatchSnapshot): Promise<void> {
    this.snapshots.set(snapshot.matchId, structuredClone(snapshot));
  }

  async load(matchId: string): Promise<MatchSnapshot | null> {
    const s = this.snapshots.get(matchId);
    return s ? structuredClone(s) : null;
  }

  async end(matchId: string): Promise<void> {
    this.snapshots.delete(matchId);
  }
}

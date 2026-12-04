import type { ChatLine } from '@card-game/protocol';
import type { Redis } from 'ioredis';

/** Where a room's chat lives: a short list per room that expires by itself. */
export interface ChatStore {
  append(roomId: string, line: ChatLine): Promise<void>;
  /** Oldest first; empty for an unknown or expired room. */
  history(roomId: string): Promise<ChatLine[]>;
}

export interface RedisChatStoreOptions {
  keyPrefix: string;
  /** Expiry of a room's chat, refreshed on every line. */
  ttlSeconds: number;
  /** Only the newest lines are kept. */
  maxLines: number;
}

export class RedisChatStore implements ChatStore {
  readonly #redis: Redis;
  readonly #options: RedisChatStoreOptions;

  constructor(redis: Redis, options: RedisChatStoreOptions) {
    this.#redis = redis;
    this.#options = options;
  }

  key(roomId: string): string {
    return `${this.#options.keyPrefix}chat:${roomId}`;
  }

  async append(roomId: string, line: ChatLine): Promise<void> {
    const key = this.key(roomId);
    await this.#redis
      .multi()
      .rpush(key, JSON.stringify(line))
      .ltrim(key, -this.#options.maxLines, -1)
      .expire(key, this.#options.ttlSeconds)
      .exec();
  }

  async history(roomId: string): Promise<ChatLine[]> {
    const raw = await this.#redis.lrange(this.key(roomId), 0, -1);
    return raw.map((r) => JSON.parse(r) as ChatLine);
  }
}

/** For tests and for running without Redis. */
export class MemoryChatStore implements ChatStore {
  readonly rooms = new Map<string, ChatLine[]>();
  readonly #maxLines: number;

  constructor(maxLines = 50) {
    this.#maxLines = maxLines;
  }

  async append(roomId: string, line: ChatLine): Promise<void> {
    const lines = [...(this.rooms.get(roomId) ?? []), structuredClone(line)];
    this.rooms.set(roomId, lines.slice(-this.#maxLines));
  }

  async history(roomId: string): Promise<ChatLine[]> {
    return structuredClone(this.rooms.get(roomId) ?? []);
  }
}

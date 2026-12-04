import type { ChatLine } from '@card-game/protocol';
import type { Redis } from 'ioredis';
import { describe, expect, it } from 'vitest';
import { MemoryChatStore, RedisChatStore } from './chat-store.ts';

/** Just the list commands the store uses, with expiry recorded instead of run. */
class FakeRedis {
  readonly lists = new Map<string, string[]>();
  readonly ttl = new Map<string, number>();

  multi() {
    const ops: (() => void)[] = [];
    const chain = {
      rpush: (key: string, value: string) => {
        ops.push(() => this.lists.set(key, [...(this.lists.get(key) ?? []), value]));
        return chain;
      },
      ltrim: (key: string, start: number, stop: number) => {
        ops.push(() => {
          const list = this.lists.get(key) ?? [];
          this.lists.set(
            key,
            list.slice(start < 0 ? list.length + start : start, stop + 1 || undefined),
          );
        });
        return chain;
      },
      expire: (key: string, seconds: number) => {
        ops.push(() => this.ttl.set(key, seconds));
        return chain;
      },
      exec: async () => ops.map((op) => op()),
    };
    return chain;
  }

  async lrange(key: string): Promise<string[]> {
    return this.lists.get(key) ?? [];
  }
}

const line = (id: number): ChatLine => ({
  id,
  seat: 0,
  nickname: 'Kenji',
  text: `hi ${id}`,
  at: id,
});

describe('RedisChatStore', () => {
  it('keeps the newest lines of a room under its own key, and refreshes the expiry', async () => {
    const redis = new FakeRedis();
    const store = new RedisChatStore(redis as unknown as Redis, {
      keyPrefix: 'cg:',
      ttlSeconds: 600,
      maxLines: 2,
    });
    for (const id of [1, 2, 3]) await store.append('ROOM', line(id));
    expect(store.key('ROOM')).toBe('cg:chat:ROOM');
    expect(redis.ttl.get('cg:chat:ROOM')).toBe(600);
    expect(await store.history('ROOM')).toEqual([line(2), line(3)]);
    expect(await store.history('OTHER')).toEqual([]);
  });
});

describe('MemoryChatStore', () => {
  it('keeps the newest lines per room', async () => {
    const store = new MemoryChatStore(2);
    for (const id of [1, 2, 3]) await store.append('ROOM', line(id));
    expect(await store.history('ROOM')).toEqual([line(2), line(3)]);
  });
});

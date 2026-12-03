import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './config.ts';

const minimal = { DB_URI: 'mongodb://localhost:27017/?authSource=admin' };

describe('loadConfig', () => {
  it('fills defaults', () => {
    const c = loadConfig(minimal);
    expect(c.server).toEqual({ host: '0.0.0.0', port: 2567 });
    expect(c.match.turnMs).toBe(60_000);
    expect(c.match.ttlAfterEndSeconds).toBe(0);
    expect(c.mongo).toMatchObject({
      dbName: 'card-game',
      username: null,
      collections: { users: 'users', decks: 'decks' },
    });
    expect(c.redis).toMatchObject({
      host: '127.0.0.1',
      port: 6379,
      db: 0,
      keyPrefix: 'card-game:',
    });
  });

  it('reads every variable', () => {
    const c = loadConfig({
      ...minimal,
      SERVER_PORT: '3000',
      MATCH_TURN_SECONDS: '30',
      MATCH_TURN_WARNING_SECONDS: '10',
      DB_USERNAME: 'admin',
      DB_PASSWORD: 'pw',
      DB_NAME: 'game',
      DB_COLLECTION_USERS: 'u',
      DB_COLLECTION_DECKS: 'd',
      REDIS_DB: '2',
      REDIS_PASSWORD: 'secret',
      REDIS_KEY_PREFIX: 'cg:',
    });
    expect(c.server.port).toBe(3000);
    expect(c.match).toMatchObject({ turnMs: 30_000, warningMs: 10_000 });
    expect(c.mongo).toMatchObject({ username: 'admin', password: 'pw', dbName: 'game' });
    expect(c.mongo.collections).toEqual({ users: 'u', decks: 'd' });
    expect(c.redis).toMatchObject({ db: 2, password: 'secret', username: null, keyPrefix: 'cg:' });
  });

  it('lists every problem at once', () => {
    let error: unknown;
    try {
      loadConfig({
        SERVER_PORT: 'abc',
        MATCH_TURN_SECONDS: '10',
        MATCH_TURN_WARNING_SECONDS: '20',
      });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(ConfigError);
    const msg = (error as Error).message;
    expect(msg).toContain('DB_URI is required');
    expect(msg).toContain('SERVER_PORT');
    expect(msg).toContain('MATCH_TURN_WARNING_SECONDS must be smaller');
  });

  it('rejects a URI that is not MongoDB', () => {
    expect(() => loadConfig({ DB_URI: 'http://x' })).toThrow(/DB_URI must start/);
  });
});

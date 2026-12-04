import { createGameServer } from './app.ts';
import { ConfigError, loadConfig } from './config.ts';
import { loadGameData } from './game-data.ts';
import { initLogging } from './logging.ts';
import { RedisChatStore } from './chat-store.ts';
import { RedisMatchStore } from './match-store.ts';
import { connectMongo, createRedis } from './stores.ts';

// First of all, so every line after it (ours and the libraries') reaches Loki.
const logging = initLogging(process.env);

async function main(): Promise<void> {
  const config = loadConfig(process.env);
  const data = loadGameData();

  const redis = createRedis(config.redis);
  await redis.connect();
  await redis.ping();
  const mongo = await connectMongo(config.mongo);
  console.log(`redis ${config.redis.host}:${config.redis.port}/${config.redis.db} ok`);
  console.log(`mongo ${config.mongo.dbName} ok`);

  const store = new RedisMatchStore(redis, {
    keyPrefix: config.redis.keyPrefix,
    snapshotTtlSeconds: config.match.snapshotTtlSeconds,
    ttlAfterEndSeconds: config.match.ttlAfterEndSeconds,
  });
  const chat = new RedisChatStore(redis, {
    keyPrefix: config.redis.keyPrefix,
    ttlSeconds: config.chat.ttlSeconds,
    maxLines: config.chat.maxLines,
  });
  const server = createGameServer({ config, data, store, chat });
  await server.listen(config.server.port, config.server.host);
  console.log(`match server listening on ws://${config.server.host}:${config.server.port}`);

  let stopping = false;
  const stop = async (signal: string) => {
    if (stopping) return;
    stopping = true;
    console.log(`${signal}: shutting down`);
    await server.gracefullyShutdown(false).catch((e) => console.error(e));
    await Promise.allSettled([redis.quit(), mongo.client.close()]);
    await logging.flush();
    process.exit(0);
  };
  process.on('SIGINT', () => void stop('SIGINT'));
  process.on('SIGTERM', () => void stop('SIGTERM'));
}

main().catch(async (error: unknown) => {
  console.error(error instanceof ConfigError ? error.message : error);
  await logging.flush();
  process.exit(1);
});

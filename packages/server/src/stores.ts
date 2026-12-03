import { MongoClient, type Collection, type Db } from 'mongodb';
import { Redis } from 'ioredis';
import type { Config } from './config.ts';

export function createRedis(config: Config['redis']): Redis {
  return new Redis({
    host: config.host,
    port: config.port,
    db: config.db,
    ...(config.username ? { username: config.username } : {}),
    ...(config.password ? { password: config.password } : {}),
    lazyConnect: true,
    maxRetriesPerRequest: 3,
  });
}

/** A player account (phase 8). */
export interface UserDocument {
  username: string;
  createdAt: Date;
  wins: number;
  losses: number;
  schemaVersion: 1;
}

/** A saved deck; the card list is embedded (phase 8). */
export interface DeckDocument {
  ownerId: string;
  name: string;
  classId: string | null;
  cards: string[];
  updatedAt: Date;
  schemaVersion: 1;
}

export interface Mongo {
  client: MongoClient;
  db: Db;
  users: Collection<UserDocument>;
  decks: Collection<DeckDocument>;
}

/** MongoDB keeps only users and decks (D2). Matches are never written here. */
export async function connectMongo(config: Config['mongo']): Promise<Mongo> {
  const client = new MongoClient(config.uri, {
    ...(config.username && config.password
      ? { auth: { username: config.username, password: config.password } }
      : {}),
    serverSelectionTimeoutMS: 5000,
  });
  await client.connect();
  const db = client.db(config.dbName);
  await db.command({ ping: 1 });
  const users = db.collection<UserDocument>(config.collections.users);
  const decks = db.collection<DeckDocument>(config.collections.decks);
  await users.createIndex({ username: 1 }, { unique: true });
  await decks.createIndex({ ownerId: 1, updatedAt: -1 });
  return { client, db, users, decks };
}

import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { MATCH_ROOM } from '@card-game/protocol';
import type { ChatStore } from './chat-store.ts';
import type { Config } from './config.ts';
import type { ServerGameData } from './game-data.ts';
import { createMatchRoom, type MatchRoomDeps } from './match-room.ts';
import type { MatchStore } from './match-store.ts';

export interface GameServerDeps {
  config: Config;
  data: ServerGameData;
  store: MatchStore;
  chat: ChatStore;
  randomSeed?: MatchRoomDeps['randomSeed'];
  logger?: MatchRoomDeps['logger'];
}

/** The Colyseus server with the match room registered. Call `listen(port)` to start it. */
export function createGameServer(deps: GameServerDeps): Server {
  const server = new Server({
    transport: new WebSocketTransport({ maxPayload: deps.config.match.maxMessageBytes }),
    greet: false,
    gracefullyShutdown: false,
  });
  server.define(
    MATCH_ROOM,
    createMatchRoom({
      config: deps.config.match,
      data: deps.data,
      store: deps.store,
      chatConfig: deps.config.chat,
      chat: deps.chat,
      ...(deps.randomSeed ? { randomSeed: deps.randomSeed } : {}),
      ...(deps.logger ? { logger: deps.logger } : {}),
    }),
  );
  return server;
}

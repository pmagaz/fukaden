import type { AddressInfo } from 'node:net';
import { createEasyBot, type Bot } from '@card-game/ai';
import {
  applyAction,
  createGame,
  ENGINE_VERSION,
  filterEventsFor,
  getLegalActions,
  getPlayerView,
  hashState,
  type Action,
  type ClassId,
  type EngineError,
  type GameEvent,
  type GameState,
  type PlayerId,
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
  type OpponentStatus,
  type OpponentStatusMessage,
  type TurnTimerMessage,
  type UpdateMessage,
} from '@card-game/protocol';
import { matchMaker, type Server } from '@colyseus/core';
import { Client, type Room } from '@colyseus/sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createGameServer } from './app.ts';
import { MemoryChatStore } from './chat-store.ts';
import { loadConfig, type Config } from './config.ts';
import { loadGameData } from './game-data.ts';
import { MemoryMatchStore, type MatchSnapshot } from './match-store.ts';

const data = loadGameData();

/** Keeps every snapshot ever saved, so finished (deleted) matches can still be checked. */
class RecordingStore extends MemoryMatchStore {
  readonly last = new Map<string, MatchSnapshot>();
  readonly ended = new Set<string>();
  override async save(s: MatchSnapshot): Promise<void> {
    this.last.set(s.matchId, structuredClone(s));
    await super.save(s);
  }
  override async end(id: string): Promise<void> {
    this.ended.add(id);
    await super.end(id);
  }
}

const base = loadConfig({ DB_URI: 'mongodb://unused' });
const config: Config = {
  ...base,
  match: {
    ...base.match,
    turnMs: 1500,
    warningMs: 500,
    reconnectGraceSeconds: 1,
    maxMessagesPerSecond: 1000,
  },
  chat: { ...base.chat, maxLinesPer10s: 3 },
};

let server: Server;
let store: RecordingStore;
let chatStore: MemoryChatStore;
let endpoint: string;
let seedCounter = 1000;
/** What the room logged as a warning. */
const warnings: string[] = [];

beforeAll(async () => {
  store = new RecordingStore();
  chatStore = new MemoryChatStore();
  server = createGameServer({
    config,
    data,
    store,
    chat: chatStore,
    randomSeed: () => seedCounter++,
    logger: { warn: (m) => void warnings.push(m), error: () => {} },
  });
  await server.listen(0, '127.0.0.1');
  const address = (
    server.transport as unknown as { server: { address(): AddressInfo } }
  ).server.address();
  endpoint = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await server.gracefullyShutdown(false);
});

// ---------------------------------------------------------------------------
// Test client
// ---------------------------------------------------------------------------

interface Player {
  room: Room;
  seat: PlayerId;
  /** Every message received, in order (for the leak test). */
  messages: { type: string | number; payload: unknown }[];
  updates: UpdateMessage[];
  statuses: OpponentStatus[];
  timers: TurnTimerMessage[];
  /** Live chat lines, then the histories received. */
  chat: ChatLine[];
  histories: ChatLine[][];
  nicknames: { me: string | null; opponent: string | null };
  last(): UpdateMessage | undefined;
  /** Called after every update. */
  onUpdate(listener: () => void): void;
  send(action: Action): Promise<EngineError | null>;
  say(text: unknown): Promise<string | null>;
  /** Resolves with the first update that matches. */
  waitFor(pred: (u: UpdateMessage) => boolean, ms?: number): Promise<UpdateMessage>;
}

const joinOptions = (classId: ClassId | null, extra: Record<string, unknown> = {}) => ({
  protocolVersion: PROTOCOL_VERSION,
  engineVersion: ENGINE_VERSION,
  classId,
  ...extra,
});

async function wrap(room: Room): Promise<Player> {
  const messages: Player['messages'] = [];
  const updates: UpdateMessage[] = [];
  const statuses: OpponentStatus[] = [];
  const timers: TurnTimerMessage[] = [];
  const chat: ChatLine[] = [];
  const histories: ChatLine[][] = [];
  const listeners: (() => void)[] = [];
  const waiters: { pred: (u: UpdateMessage) => boolean; resolve: (u: UpdateMessage) => void }[] =
    [];
  let seat: PlayerId | null = null;
  const nicknames: Player['nicknames'] = { me: null, opponent: null };
  let joined!: () => void;
  const joinedP = new Promise<void>((r) => (joined = r));

  room.onMessage('*', (type, payload) => {
    messages.push({ type, payload });
    if (type === ServerMessage.Joined) {
      seat = (payload as JoinedMessage).seat;
      nicknames.me = (payload as JoinedMessage).nickname;
      joined();
    } else if (type === ServerMessage.Update) {
      const u = payload as UpdateMessage;
      updates.push(u);
      for (const w of [...waiters]) {
        if (w.pred(u)) {
          waiters.splice(waiters.indexOf(w), 1);
          w.resolve(u);
        }
      }
      for (const l of listeners) l();
    } else if (type === ServerMessage.OpponentStatus) {
      const m = payload as OpponentStatusMessage;
      statuses.push(m.status);
      nicknames.opponent = m.nickname;
    } else if (type === ServerMessage.TurnTimer) {
      timers.push(payload as TurnTimerMessage);
    } else if (type === ServerMessage.Chat) {
      chat.push(payload as ChatLine);
    } else if (type === ServerMessage.ChatHistory) {
      histories.push((payload as ChatHistoryMessage).lines);
    }
  });
  await joinedP;

  return {
    room,
    seat: seat as unknown as PlayerId,
    messages,
    updates,
    statuses,
    timers,
    chat,
    histories,
    nicknames,
    last: () => updates.at(-1),
    onUpdate: (l) => void listeners.push(l),
    send: (action) =>
      new Promise((resolve, reject) => {
        room.send(ClientMessage.Action, action, (reply: ActionReply, error?: Error) => {
          if (error) reject(error);
          else resolve(reply.error);
        });
      }),
    say: (text) =>
      new Promise((resolve, reject) => {
        room.send(ClientMessage.Chat, text, (reply: ChatReply, error?: Error) => {
          if (error) reject(error);
          else resolve(reply.error);
        });
      }),
    waitFor: (pred, ms = 5000) => {
      const hit = updates.find(pred);
      if (hit) return Promise.resolve(hit);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timed out waiting for update')), ms);
        waiters.push({
          pred,
          resolve: (u) => {
            clearTimeout(timer);
            resolve(u);
          },
        });
      });
    },
  };
}

async function pair(
  classes: [ClassId | null, ClassId | null] = ['ninja', 'ronin'],
): Promise<[Player, Player]> {
  const a = await wrap(
    await new Client(endpoint).create(MATCH_ROOM, joinOptions(classes[0], { private: true })),
  );
  const b = await wrap(await new Client(endpoint).joinById(a.room.roomId, joinOptions(classes[1])));
  await a.waitFor(() => true);
  await b.waitFor(() => true);
  return a.seat === 0 ? [a, b] : [b, a];
}

/** Plays with a bot from this player's view and legal actions until the game ends. */
function autoplay(p: Player, bot: Bot): Promise<void> {
  let busy = false;
  return new Promise((resolve, reject) => {
    const act = async () => {
      const u = p.last();
      if (busy || !u) return;
      if (u.view.phase === 'over') return resolve();
      const me = u.view.players[p.seat];
      const myMulligan = u.view.phase === 'mulligan' && !me.mulliganDone;
      const myTurn = u.view.phase === 'playing' && u.view.activePlayer === p.seat;
      if (!myMulligan && !myTurn) return;
      busy = true;
      try {
        const action = myMulligan
          ? bot.chooseMulligan(u.view, u.legal)
          : bot.chooseAction(u.view, u.legal);
        // A turn timeout may beat us to it; the server then rejects the action, which is fine.
        await p.send(action);
      } catch (e) {
        reject(e as Error);
      } finally {
        busy = false;
        setImmediate(() => void act());
      }
    };
    p.onUpdate(() => void act());
    void act();
  });
}

function rebuild(snap: MatchSnapshot): GameState[] {
  const created = createGame({
    seed: snap.seed,
    decks: snap.decks,
    cards: data.cards,
    classes: snap.classes,
    classDefinitions: data.classes,
    heroPowers: data.heroPowers,
  });
  if (!created.ok) throw new Error('createGame failed');
  const states = [created.state];
  for (const a of snap.actions) {
    const r = applyAction(states.at(-1) as GameState, a);
    if (!r.ok) throw new Error(`replay rejected ${a.type}: ${r.error.code}`);
    states.push(r.state);
  }
  return states;
}

/** The events each action produced, replayed. */
function replayEvents(snap: MatchSnapshot, states: GameState[]): GameEvent[][] {
  return snap.actions.map((a, i) => {
    const r = applyAction(states[i] as GameState, a);
    if (!r.ok) throw new Error('replay failed');
    return r.events;
  });
}

const leave = (...players: Player[]) =>
  Promise.all(players.map((p) => p.room.leave(true).catch(() => 0)));

// ---------------------------------------------------------------------------

describe('match room', () => {
  it('warns when a reserved seat is never connected to (the client could not open its WebSocket)', async () => {
    const response = await fetch(`${endpoint}/matchmake/create/match`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(joinOptions('ninja', { private: true })),
    });
    const { roomId } = (await response.json()) as { roomId: string };
    expect(warnings.some((w) => w.includes(roomId))).toBe(false);
    await matchMaker.getLocalRoomById(roomId).disconnect();
    expect(warnings).toContainEqual(expect.stringContaining(`match ${roomId}: closed unused`));
  });

  it('rejects joins with another protocol or engine version', async () => {
    await expect(
      new Client(endpoint).create(MATCH_ROOM, { ...joinOptions(null), engineVersion: 'old' }),
    ).rejects.toThrow(/version/i);
    await expect(
      new Client(endpoint).create(MATCH_ROOM, { ...joinOptions(null), protocolVersion: -1 }),
    ).rejects.toThrow(/version/i);
  });

  it('seats two players and sends each only their own view', async () => {
    const [a, b] = await pair();
    expect(a.statuses).toContain('connected');
    expect(b.statuses).toContain('connected');
    const va = a.last()?.view;
    const vb = b.last()?.view;
    expect(va?.viewer).toBe(0);
    expect(vb?.viewer).toBe(1);
    expect(va?.phase).toBe('mulligan');
    expect(va?.hand.every((e) => e.owner === 0)).toBe(true);
    expect(a.last()?.legal.every((x) => x.player === 0)).toBe(true);
    expect(a.timers.at(-1)).toMatchObject({ player: null, totalMs: config.match.turnMs });
    await leave(a, b);
  });

  it('rejects illegal and foreign actions without changing the match', async () => {
    const [a, b] = await pair();
    const before = store.last.get(a.room.roomId)?.actions.length;
    expect(await a.send({ type: 'Mulligan', player: 1, uids: [] })).toMatchObject({
      code: 'NOT_YOUR_TURN',
    });
    expect(await a.send({ type: 'EndTurn', player: 0 })).toMatchObject({ code: 'WRONG_PHASE' });
    expect(await a.send({ nonsense: true } as unknown as Action)).toMatchObject({
      code: 'INVALID_ACTION',
    });
    expect(store.last.get(a.room.roomId)?.actions.length).toBe(before);
    await leave(a, b);
  });

  it('plays full bot matches with no leaks and replayable logs', { timeout: 120_000 }, async () => {
    const classes: [ClassId | null, ClassId | null][] = [
      ['ninja', 'ronin'],
      ['archer', 'ninja'],
      ['ronin', 'archer'],
      [null, null],
    ];
    for (const [i, pairClasses] of classes.entries()) {
      const [a, b] = await pair(pairClasses);
      const matchId = a.room.roomId;
      await Promise.all([
        autoplay(a, createEasyBot(data.cards, 10 + i, data.heroPowers)),
        autoplay(b, createEasyBot(data.cards, 20 + i, data.heroPowers)),
      ]);
      const snap = store.last.get(matchId);
      if (!snap) throw new Error('no snapshot');
      expect(snap.result.status).not.toBe('ongoing');

      // Replay: the stored log rebuilds the same final state.
      const states = rebuild(snap);
      const final = states.at(-1) as GameState;
      expect(final.phase).toBe('over');

      // Leak test: each player received exactly their filtered events and view, nothing more.
      const events = replayEvents(snap, states);
      for (const p of [a, b]) {
        // First update is the start; then one per action.
        const expected = [
          { events: [], view: getPlayerView(states[0] as GameState, p.seat) },
          ...events.map((ev, k) => ({
            events: filterEventsFor(ev, p.seat),
            view: getPlayerView(states[k + 1] as GameState, p.seat),
          })),
        ];
        expect(p.updates.map(({ events: e, view }) => ({ events: e, view }))).toEqual(expected);
        expect(p.updates.map((u) => u.legal)).toEqual(
          [states[0], ...states.slice(1)].map((s) => getLegalActions(s as GameState, p.seat)),
        );
        const wire = JSON.stringify(p.messages);
        expect(wire).not.toMatch(/"seed":\d/);
        expect(wire).not.toContain('"rng"');
        expect(wire).not.toContain('"deck"');
      }
      expect(hashState(final)).toBe(hashState(rebuild(snap).at(-1) as GameState));
      await leave(a, b);
      await new Promise((r) => setTimeout(r, 50));
      expect(store.ended.has(matchId)).toBe(true);
      expect(await store.load(matchId)).toBeNull();
    }
  });

  it(
    'ends the turn for a player who runs out of time, with a warning first',
    { timeout: 15_000 },
    async () => {
      const [a, b] = await pair();
      await a.send({ type: 'Mulligan', player: 0, uids: [] });
      await b.send({ type: 'Mulligan', player: 1, uids: [] });
      const playing = await a.waitFor((u) => u.view.phase === 'playing');
      const first = playing.view.activePlayer;
      const turn = playing.view.turn;
      const next = await a.waitFor((u) => u.view.phase === 'playing' && u.view.turn > turn, 4000);
      expect(next.view.activePlayer).not.toBe(first);
      expect(a.timers.some((t) => t.warning && t.player === first)).toBe(true);
      await leave(a, b);
    },
  );

  it("keeps nobody's mulligan waiting forever", { timeout: 10_000 }, async () => {
    const [a, b] = await pair();
    const playing = await a.waitFor((u) => u.view.phase === 'playing', 4000);
    expect(playing.view.players[0].mulliganDone && playing.view.players[1].mulliganDone).toBe(true);
    await leave(a, b);
  });

  it('forfeits the match of a player who leaves', async () => {
    const [a, b] = await pair();
    await a.room.leave(true);
    const over = await b.waitFor((u) => u.view.phase === 'over');
    expect(over.view.result).toEqual({ status: 'win', winner: 1 });
    await new Promise((r) => setTimeout(r, 50));
    expect(b.statuses).toContain('left');
    await leave(b);
  });

  it('lets a dropped player rejoin within the grace period', { timeout: 10_000 }, async () => {
    const [a, b] = await pair();
    const token = a.room.reconnectionToken;
    a.room.reconnection.enabled = false;
    a.room.connection.close(1000, 'test drop');
    await waitUntil(() => b.statuses.at(-1) === 'reconnecting');
    const back = await wrap(await new Client(endpoint).reconnect(token));
    expect(back.seat).toBe(0);
    const u = await back.waitFor(() => true);
    expect(u.view.viewer).toBe(0);
    expect(u.view.phase).toBe('mulligan');
    await waitUntil(() => b.statuses.at(-1) === 'connected');
    expect(await back.send({ type: 'Mulligan', player: 0, uids: [] })).toBeNull();
    await leave(back, b);
  });

  it('forfeits a dropped player after the grace period', { timeout: 10_000 }, async () => {
    const [a, b] = await pair();
    a.room.reconnection.enabled = false;
    a.room.connection.close(1000, 'test drop');
    await waitUntil(() => b.statuses.at(-1) === 'reconnecting');
    const over = await b.waitFor((u) => u.view.phase === 'over', 4000);
    expect(over.view.result).toEqual({ status: 'win', winner: 1 });
    expect(b.statuses.at(-1)).toBe('left');
    await leave(b);
  });

  it("shows each player the other one's nickname, or a guest name", async () => {
    const a = await wrap(
      await new Client(endpoint).create(
        MATCH_ROOM,
        joinOptions('ninja', { private: true, nickname: 'Kenji' }),
      ),
    );
    const b = await wrap(await new Client(endpoint).joinById(a.room.roomId, joinOptions('ronin')));
    await waitUntil(() => a.nicknames.opponent !== null && b.nicknames.opponent !== null);
    expect(a.nicknames.me).toBe('Kenji');
    expect(b.nicknames.me).toMatch(/^Guest-\d{4}$/);
    expect(a.nicknames.opponent).toBe(b.nicknames.me);
    expect(b.nicknames.opponent).toBe('Kenji');
    await leave(a, b);
  });

  it('rejects a bad nickname before taking a seat', async () => {
    await expect(
      new Client(endpoint).create(MATCH_ROOM, joinOptions(null, { nickname: '<script>' })),
    ).rejects.toThrow(/nickname/i);
  });

  it('relays chat lines to both players and keeps them for the room', async () => {
    const [a, b] = await pair();
    expect(await a.say('  good luck\n have fun ')).toBeNull();
    expect(await b.say('gl hf')).toBeNull();
    await waitUntil(() => a.chat.length === 2 && b.chat.length === 2);
    expect(a.chat).toEqual(b.chat);
    expect(a.chat.map(({ seat, nickname, text }) => ({ seat, nickname, text }))).toEqual([
      { seat: 0, nickname: a.nicknames.me, text: 'good luck have fun' },
      { seat: 1, nickname: b.nicknames.me, text: 'gl hf' },
    ]);
    expect(a.chat[1]?.id).toBeGreaterThan(a.chat[0]?.id ?? Infinity);
    await waitUntil(() => (chatStore.rooms.get(a.room.roomId)?.length ?? 0) === 2);
    expect(chatStore.rooms.get(a.room.roomId)).toEqual(a.chat);
    await leave(a, b);
  });

  it('refuses blank, malformed and too many chat lines', async () => {
    const [a, b] = await pair();
    expect(await a.say('   ')).toMatch(/empty/i);
    expect(await a.say({ text: 'hi' })).toMatch(/empty/i);
    expect(await a.say('x'.repeat(201))).toMatch(/too long/i);
    for (const n of [1, 2, 3]) expect(await a.say(`line ${n}`)).toBeNull();
    expect(await a.say('line 4')).toMatch(/slow down/i);
    // The limit is per player.
    expect(await b.say('still fine')).toBeNull();
    await waitUntil(() => b.chat.length === 4);
    expect(b.chat.map((l) => l.text)).toEqual(['line 1', 'line 2', 'line 3', 'still fine']);
    await leave(a, b);
  });

  it('sends the chat so far to a player who reconnects', { timeout: 10_000 }, async () => {
    const [a, b] = await pair();
    expect(await b.say('are you there?')).toBeNull();
    const token = a.room.reconnectionToken;
    a.room.reconnection.enabled = false;
    a.room.connection.close(1000, 'test drop');
    await waitUntil(() => b.statuses.at(-1) === 'reconnecting');
    expect(await b.say('hello?')).toBeNull();
    const back = await wrap(await new Client(endpoint).reconnect(token));
    await waitUntil(() => back.histories.length > 0);
    expect(back.histories.at(-1)?.map((l) => l.text)).toEqual(['are you there?', 'hello?']);
    await leave(back, b);
  });

  it('pairs strangers through a public room', async () => {
    const a = await wrap(await new Client(endpoint).joinOrCreate(MATCH_ROOM, joinOptions('ninja')));
    const b = await wrap(await new Client(endpoint).joinOrCreate(MATCH_ROOM, joinOptions('ronin')));
    expect(a.room.roomId).toBe(b.room.roomId);
    await leave(a, b);
  });
});

async function waitUntil(cond: () => boolean, ms = 4000): Promise<void> {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error('condition not met in time');
    await new Promise((r) => setTimeout(r, 20));
  }
}

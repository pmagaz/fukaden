import type { Action, GameEvent, PlayerView } from '@card-game/engine';
import { ServerMessage, type UpdateMessage } from '@card-game/protocol';
import { describe, expect, it, vi } from 'vitest';
import { GameSession } from '../session.ts';
import { FakeRoom } from './fake-room.ts';
import { mergeChat, ServerConnection } from './server-connection.ts';

const view = (over: Partial<PlayerView> = {}): PlayerView =>
  ({
    viewer: 1,
    phase: 'mulligan',
    turn: 0,
    activePlayer: 0,
    firstPlayer: 0,
    result: { status: 'ongoing' },
    players: [],
    hand: [],
    ...over,
  }) as unknown as PlayerView;

const update = (u: Partial<UpdateMessage> = {}): UpdateMessage => ({
  events: [],
  view: view(),
  legal: [{ type: 'Mulligan', player: 1, uids: [] }],
  ...u,
});

function joined(room: FakeRoom) {
  room.emit(ServerMessage.Joined, { matchId: room.roomId, seat: 1, nickname: 'Guest-1234' });
  room.emit(ServerMessage.OpponentStatus, { status: 'connected', nickname: 'Kenji' });
}

describe('ServerConnection', () => {
  it('takes its seat, names and opponent status from the server', () => {
    const room = new FakeRoom();
    const c = new ServerConnection(room);
    const changes = vi.fn();
    c.onInfo(changes);
    expect(c.info).toMatchObject({ matchId: 'ROOM42', opponentStatus: 'waiting' });
    joined(room);
    expect(c.localPlayer).toBe(1);
    expect(c.info).toMatchObject({
      nickname: 'Guest-1234',
      opponent: 'Kenji',
      opponentStatus: 'connected',
    });
    expect(changes).toHaveBeenCalledTimes(2);
    expect(c.started).toBe(false);
  });

  it('passes events, then the view; legal actions come from the server', () => {
    const room = new FakeRoom();
    const c = new ServerConnection(room);
    const order: string[] = [];
    c.onEvents(() => order.push('events'));
    c.onView(() => order.push('view'));
    const events = [{ seq: 1, type: 'TurnStarted', player: 0, turn: 1 }] as GameEvent[];
    room.emit(ServerMessage.Update, update({ events }));
    expect(order).toEqual(['events', 'view']);
    expect(c.started).toBe(true);
    expect(c.legalActions()).toEqual([{ type: 'Mulligan', player: 1, uids: [] }]);
    // A late listener gets the current view at once.
    const late = vi.fn();
    c.onView(late);
    expect(late).toHaveBeenCalledWith(update().view);
  });

  it('resolves send with the server reply', async () => {
    const room = new FakeRoom();
    const c = new ServerConnection(room);
    const action: Action = { type: 'EndTurn', player: 1 };
    const ok = c.send(action);
    expect(room.sent[0]).toMatchObject({ type: 'action', payload: action });
    room.sent[0]?.reply({ error: null });
    await expect(ok).resolves.toBeNull();
    const bad = c.send(action);
    room.sent[1]?.reply({ error: { code: 'NOT_YOUR_TURN', message: 'no' } });
    await expect(bad).resolves.toMatchObject({ code: 'NOT_YOUR_TURN' });
    const lost = c.send(action);
    room.sent[2]?.reply(undefined, new Error('closed'));
    await expect(lost).resolves.toMatchObject({ code: 'INVALID_ACTION' });
  });

  it('tracks its own link and refuses to send once closed', async () => {
    const room = new FakeRoom();
    const c = new ServerConnection(room);
    room.drop();
    expect(c.info.link).toBe('reconnecting');
    room.reconnect();
    expect(c.info.link).toBe('connected');
    room.close();
    expect(c.info.link).toBe('closed');
    await expect(c.send({ type: 'EndTurn', player: 0 })).resolves.toMatchObject({
      code: 'GAME_OVER',
    });
    expect(room.sent).toHaveLength(0);
  });

  it('keeps the server turn clock on the local time scale', () => {
    const room = new FakeRoom();
    let now = 1000;
    const c = new ServerConnection(room, () => now);
    room.emit(ServerMessage.TurnTimer, {
      player: 0,
      remainingMs: 30_000,
      totalMs: 60_000,
      warning: false,
    });
    expect(c.timer).toEqual({ player: 0, deadline: 31_000, warning: false });
    now = 2000;
    room.emit(ServerMessage.TurnTimer, {
      player: 0,
      remainingMs: 5000,
      totalMs: 60_000,
      warning: true,
    });
    expect(c.timer).toEqual({ player: 0, deadline: 7000, warning: true });
  });

  it('leaves the room on dispose (the server counts it as conceding)', () => {
    const room = new FakeRoom();
    const c = new ServerConnection(room);
    c.dispose();
    expect(room.left).toBe(true);
  });
});

const chatLine = (id: number, text = `line ${id}`) => ({
  id,
  seat: (id % 2) as 0 | 1,
  nickname: id % 2 ? 'Guest-1234' : 'Kenji',
  text,
  at: id,
});

describe('ServerConnection chat', () => {
  it('merges the history and live lines once each, in order', () => {
    const room = new FakeRoom();
    const c = new ServerConnection(room);
    const changes = vi.fn();
    c.onInfo(changes);
    room.emit(ServerMessage.Chat, chatLine(3));
    room.emit(ServerMessage.ChatHistory, { lines: [chatLine(1), chatLine(2), chatLine(3)] });
    room.emit(ServerMessage.Chat, chatLine(4));
    expect(c.chat.map((l) => l.id)).toEqual([1, 2, 3, 4]);
    expect(changes).toHaveBeenCalledTimes(3);
  });

  it('keeps the newest lines only', () => {
    const lines = Array.from({ length: 250 }, (_, i) => chatLine(i + 1));
    const merged = mergeChat([], lines);
    expect(merged).toHaveLength(200);
    expect(merged[0]?.id).toBe(51);
  });

  it("sends a line and resolves with the server's refusal, if any", async () => {
    const room = new FakeRoom();
    const c = new ServerConnection(room);
    const sent = c.sendChat('gg');
    expect(room.sent[0]).toMatchObject({ type: 'chat', payload: 'gg' });
    room.sent[0]?.reply({ error: 'Slow down: too many messages.' });
    expect(await sent).toBe('Slow down: too many messages.');
    room.close();
    expect(await c.sendChat('hello?')).toMatch(/not connected/i);
  });
});

describe('GameSession online', () => {
  it('puts the chat in the store and sends lines through the connection', async () => {
    const room = new FakeRoom();
    const c = new ServerConnection(room);
    const s = new GameSession({ online: c });
    room.emit(ServerMessage.Chat, chatLine(1, 'hi'));
    expect(s.store.getState().chat.map((l) => l.text)).toEqual(['hi']);
    const sent = s.sendChat('hello');
    room.sent.at(-1)?.reply({ error: null });
    expect(await sent).toBeNull();
    s.dispose();
  });

  it('shows the server view, names and clock, and sends actions to the server', async () => {
    const room = new FakeRoom();
    const c = new ServerConnection(room);
    joined(room);
    room.emit(ServerMessage.Update, update());
    room.emit(ServerMessage.TurnTimer, {
      player: 1,
      remainingMs: 42_000,
      totalMs: 60_000,
      warning: false,
    });
    const s = new GameSession({ online: c });
    expect(s.isOnline).toBe(true);
    expect(s.localPlayer).toBe(1);
    const state = s.store.getState();
    expect(state.view).toEqual(update().view);
    expect(state.legal).toEqual(update().legal);
    expect(state.online).toMatchObject({ nickname: 'Guest-1234', opponent: 'Kenji' });
    expect(state.secondsLeft).toBe(42);
    expect(s.exportLog()).toBeNull();

    const sent = s.mulligan([]);
    expect(room.sent[0]?.payload).toEqual({ type: 'Mulligan', player: 1, uids: [] });
    room.sent[0]?.reply({ error: null });
    await expect(sent).resolves.toBeNull();

    room.emit(ServerMessage.OpponentStatus, { status: 'reconnecting', nickname: 'Kenji' });
    expect(s.store.getState().online?.opponentStatus).toBe('reconnecting');
    // The session only lets go; the match is left by whoever owns the connection.
    s.dispose();
    expect(room.left).toBeUndefined();
    room.emit(ServerMessage.OpponentStatus, { status: 'left', nickname: 'Kenji' });
    expect(s.store.getState().online?.opponentStatus).toBe('reconnecting');
    c.dispose();
    expect(room.left).toBe(true);
  });
});

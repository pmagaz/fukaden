import { ServerMessage } from '@card-game/protocol';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeRoom } from '../connection/fake-room.ts';
import { ServerConnection, type JoinRequest } from '../connection/server-connection.ts';
import { settingsStore } from '../settings/settings-store.ts';
import { OnlineScreen } from './online-screen.tsx';

afterEach(cleanup);
beforeEach(() => settingsStore.setState({ nickname: '', onlineClass: 'ninja' }));

function setup() {
  const room = new FakeRoom();
  const requests: JoinRequest[] = [];
  const join = vi.fn(async (r: JoinRequest) => {
    requests.push(r);
    return new ServerConnection(room);
  });
  const onMatched = vi.fn();
  const onBack = vi.fn();
  render(<OnlineScreen join={join} onMatched={onMatched} onBack={onBack} />);
  return { room, requests, join, onMatched, onBack };
}

const startMatch = (room: FakeRoom) =>
  act(() => {
    room.emit(ServerMessage.Update, { events: [], view: { phase: 'mulligan' }, legal: [] });
  });

describe('OnlineScreen', () => {
  it('quick match sends the class and nickname, waits, then hands over the match', async () => {
    const { room, requests, onMatched } = setup();
    fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'Kenji' } });
    fireEvent.click(screen.getByLabelText('Ronin'));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Quick match' })));
    expect(requests[0]).toEqual({ mode: { kind: 'quick' }, classId: 'ronin', nickname: 'Kenji' });
    expect(screen.getByRole('heading', { name: 'Looking for an opponent…' })).toBeTruthy();
    expect(settingsStore.getState()).toMatchObject({ nickname: 'Kenji', onlineClass: 'ronin' });
    startMatch(room);
    expect(onMatched).toHaveBeenCalledTimes(1);
    expect(room.left).toBeUndefined();
  });

  it('a blank nickname is fine; a bad one blocks joining', async () => {
    const { join } = setup();
    fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'a!' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Quick match' })));
    expect(join).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/Nickname/);
    fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: '' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Quick match' })));
    expect(join).toHaveBeenCalledTimes(1);
  });

  it('creating a game shows the code to share', async () => {
    const { requests } = setup();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Create a game' })));
    expect(requests[0]?.mode).toEqual({ kind: 'create' });
    expect(screen.getByTestId('game-code').textContent).toBe('ROOM42');
  });

  it('joins by code', async () => {
    const { requests } = setup();
    fireEvent.change(screen.getByLabelText('Game code'), { target: { value: ' abc123 ' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Join' })));
    expect(requests[0]?.mode).toEqual({ kind: 'code', code: ' abc123 ' });
  });

  it('cancel leaves the room and returns to the form', async () => {
    const { room } = setup();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Quick match' })));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(room.left).toBe(true);
    expect(screen.getByRole('button', { name: 'Quick match' })).toBeTruthy();
  });

  it('shows why joining failed', async () => {
    const join = vi.fn(async () => {
      throw new Error('No open game with that code.');
    });
    render(<OnlineScreen join={join} onMatched={vi.fn()} onBack={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Game code'), { target: { value: 'nope' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Join' })));
    expect(screen.getByRole('alert').textContent).toBe('No open game with that code.');
  });
});

import { ServerMessage } from '@card-game/protocol';
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeRoom } from '../connection/fake-room.ts';
import { ServerConnection, type JoinRequest } from '../connection/server-connection.ts';
import { settingsStore } from '../settings/settings-store.ts';
import { OnlineScreen } from './online-screen.tsx';

afterEach(cleanup);
beforeEach(() => settingsStore.setState({ nickname: '' }));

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

const click = (name: string) =>
  act(async () => fireEvent.click(screen.getByRole('button', { name })));

describe('OnlineScreen', () => {
  it('quick match: clicking a class joins with it and the nickname, then hands over the match', async () => {
    const { room, requests, onMatched } = setup();
    fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'Kenji' } });
    await click('Play Ronin');
    expect(requests[0]).toEqual({ mode: { kind: 'quick' }, classId: 'ronin', nickname: 'Kenji' });
    expect(screen.getByRole('heading', { name: 'Looking for an opponent…' })).toBeTruthy();
    expect(settingsStore.getState().nickname).toBe('Kenji');
    startMatch(room);
    expect(onMatched).toHaveBeenCalledTimes(1);
    expect(room.left).toBeUndefined();
  });

  it('survives a StrictMode remount while waiting', async () => {
    const room = new FakeRoom();
    const join = vi.fn(async () => new ServerConnection(room));
    const onMatched = vi.fn();
    render(
      <StrictMode>
        <OnlineScreen join={join} onMatched={onMatched} onBack={vi.fn()} />
      </StrictMode>,
    );
    await click('Play Ninja');
    expect(room.left).toBeUndefined();
    expect(screen.queryByRole('alert')).toBeNull();
    startMatch(room);
    expect(onMatched).toHaveBeenCalled();
  });

  it('has the single-player look: class panels and card back, no board for now', () => {
    setup();
    expect(screen.getByRole('heading', { name: 'Choose your class' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Play Ninja' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Board' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Card back' })).toBeTruthy();
  });

  it('a blank nickname is fine; a bad one blocks joining', async () => {
    const { join } = setup();
    fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'a!' } });
    expect(screen.getByRole('alert').textContent).toMatch(/Nickname/);
    await click('Play Ninja');
    expect(join).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: '' } });
    await click('Play Ninja');
    expect(join).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Play without a class' })).toBeNull();
  });

  it('creating a game shows the code to share', async () => {
    const { requests } = setup();
    fireEvent.click(screen.getByLabelText('Create a game'));
    await click('Play Archer');
    expect(requests[0]?.mode).toEqual({ kind: 'create' });
    expect(screen.getByTestId('game-code').textContent).toBe('ROOM42');
    expect(screen.getByRole('button', { name: 'Copy code' })).toBeTruthy();
  });

  it('joins by code', async () => {
    const { requests, join } = setup();
    fireEvent.click(screen.getByLabelText('Join a game'));
    await click('Play Ninja');
    expect(join).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/code/);
    fireEvent.change(screen.getByLabelText('Game code'), { target: { value: ' abc123 ' } });
    await click('Play Ninja');
    expect(requests[0]?.mode).toEqual({ kind: 'code', code: ' abc123 ' });
  });

  it('cancel leaves the room and returns to the class choice', async () => {
    const { room } = setup();
    await click('Play Ninja');
    await click('Cancel');
    expect(room.left).toBe(true);
    expect(screen.getByRole('heading', { name: 'Choose your class' })).toBeTruthy();
  });

  it('shows why joining failed', async () => {
    const join = vi.fn(async () => {
      throw new Error('Cannot reach the game server.');
    });
    render(<OnlineScreen join={join} onMatched={vi.fn()} onBack={vi.fn()} />);
    await click('Play Ninja');
    expect(screen.getByRole('alert').textContent).toBe('Cannot reach the game server.');
  });
});

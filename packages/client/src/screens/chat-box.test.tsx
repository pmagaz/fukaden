import { ServerMessage } from '@card-game/protocol';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FakeRoom } from '../connection/fake-room.ts';
import { ServerConnection } from '../connection/server-connection.ts';
import { GameSession } from '../session.ts';
import { ChatBox } from './chat-box.tsx';

afterEach(cleanup);

function setup() {
  const room = new FakeRoom();
  const session = new GameSession({ online: new ServerConnection(room) });
  room.emit(ServerMessage.Joined, { matchId: room.roomId, seat: 0, nickname: 'Kenji' });
  render(<ChatBox session={session} />);
  return { room, session };
}

const line = (id: number, seat: 0 | 1, text: string) => ({
  id,
  seat,
  nickname: seat === 0 ? 'Kenji' : 'Guest-1234',
  text,
  at: id,
});

describe('ChatBox', () => {
  it("shows both players' lines, the own name marked", () => {
    const { room } = setup();
    act(() => {
      room.emit(ServerMessage.Chat, line(1, 1, 'good luck'));
      room.emit(ServerMessage.Chat, line(2, 0, 'you too'));
    });
    const names = screen.getAllByText(/^(Kenji|Guest-1234)$/);
    expect(names.map((n) => n.textContent)).toEqual(['Guest-1234', 'Kenji']);
    expect(names[1]?.className).toContain('chat__name--mine');
    expect(screen.getByText('you too')).toBeTruthy();
  });

  it('Enter focuses the input; submitting sends the line and clears it', async () => {
    const { room } = setup();
    const input = screen.getByLabelText('Chat message') as HTMLInputElement;
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: '  gg  ' } });
    fireEvent.submit(input);
    expect(room.sent.at(-1)).toMatchObject({ type: 'chat', payload: 'gg' });
    await act(async () => room.sent.at(-1)?.reply({ error: null }));
    expect(input.value).toBe('');
  });

  it('keeps the text and shows why when the server refuses it', async () => {
    const { room } = setup();
    const input = screen.getByLabelText('Chat message') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'spam' } });
    fireEvent.submit(input);
    await act(async () => room.sent.at(-1)?.reply({ error: 'Slow down: too many messages.' }));
    expect(input.value).toBe('spam');
    expect(screen.getByRole('status').textContent).toMatch(/slow down/i);
  });

  it('is disabled while the link to the server is down', () => {
    const { room } = setup();
    act(() => room.drop());
    expect((screen.getByLabelText('Chat message') as HTMLInputElement).disabled).toBe(true);
  });
});

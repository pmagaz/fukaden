import { createRandomBot } from '@card-game/ai';
import type { GameEvent } from '@card-game/engine';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createInlineBotClient } from '../connection/bot-client.ts';
import { gameData } from '../game-data.ts';
import { parseSettings } from '../settings/settings-store.ts';
import { GameSession } from '../session.ts';
import { CardLog } from './card-log.tsx';

const ev = (seq: number, body: Record<string, unknown>) => ({ seq, ...body }) as GameEvent;
const MINION = gameData.cards.find((c) => c.type === 'minion');
const TRAP = gameData.cards.find((c) => c.type === 'trap');

let session: GameSession;
afterEach(() => {
  cleanup();
  session.dispose();
});

describe('CardLog', () => {
  it('shows the played cards and one of them large', () => {
    session = new GameSession({ seed: 1, bot: createInlineBotClient(createRandomBot(1)) });
    const { container } = render(<CardLog session={session} />);
    expect(screen.queryAllByRole('listitem')).toEqual([]);

    const played = [
      ev(901, { type: 'CardPlayed', player: 0, uid: 5, cardId: MINION?.id }),
      ev(902, { type: 'CardPlayed', player: 1, uid: 9, cardId: null, faceDown: true }),
      ev(903, { type: 'TrapTriggered', player: 1, trapUid: 9, cardId: TRAP?.id }),
    ];
    act(() => session.store.setState({ events: played, shownSeq: 902 }));
    const names = () => screen.getAllByRole('listitem').map((li) => li.getAttribute('aria-label'));
    expect(names()).toEqual(['Opponent played a hidden Trap', `You played ${MINION?.name}`]);

    const large = () => container.querySelector('.card-log__large');
    const [trap] = screen.getAllByRole('listitem');
    if (!trap) throw new Error('no cards');
    fireEvent.pointerMove(trap, { buttons: 1 });
    expect(large()).toBeNull();
    fireEvent.focus(trap);
    expect(large()?.textContent).toContain('Opponent · hidden Trap');

    act(() => session.store.setState({ shownSeq: 903 }));
    expect(names()[0]).toBe(`Opponent played ${TRAP?.name}`);
    fireEvent.blur(trap);
    expect(large()).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Hide cards played' }));
    expect(screen.queryAllByRole('listitem')).toEqual([]);
    expect(
      parseSettings(JSON.parse(localStorage.getItem('card-game.settings.v1') ?? '{}')).cardLog,
    ).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Show cards played' }));
    expect(names()).toHaveLength(2);
  });
});

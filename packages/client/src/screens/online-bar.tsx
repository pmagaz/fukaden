import { useStore } from 'zustand';
import type { GameSession } from '../session.ts';

/** Names and connection state above the board in an online match. */
export function OnlineBar({ session }: { session: GameSession }) {
  const info = useStore(session.store, (s) => s.online);
  if (!info) return null;
  const notice =
    info.link === 'reconnecting'
      ? 'Connection lost — reconnecting…'
      : info.link === 'closed'
        ? 'Disconnected from the match.'
        : info.opponentStatus === 'reconnecting'
          ? `${info.opponent ?? 'Opponent'} lost the connection — waiting for them to return…`
          : info.opponentStatus === 'left'
            ? `${info.opponent ?? 'Opponent'} left the match.`
            : null;
  return (
    <div className="online-bar" data-testid="online-bar">
      <span className="online-bar__names">
        <strong>{info.nickname ?? 'You'}</strong> vs <strong>{info.opponent ?? '…'}</strong>
      </span>
      {notice && (
        <span className="online-bar__notice" role="status">
          {notice}
        </span>
      )}
    </div>
  );
}

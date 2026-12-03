import { checkNickname, NICKNAME_MAX } from '@card-game/protocol';
import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import {
  joinOnline,
  type JoinRequest,
  type OnlineMode,
  type ServerConnection,
} from '../connection/server-connection.ts';
import { gameData } from '../game-data.ts';
import { settingsStore } from '../settings/settings-store.ts';
import { FallingPetals } from './falling-petals.tsx';
import { PanelButton } from './panel-button.tsx';

interface Props {
  onBack: () => void;
  /** Both seats are filled and the match has begun. */
  onMatched: (connection: ServerConnection) => void;
  /** Injectable for tests. */
  join?: (request: JoinRequest) => Promise<ServerConnection>;
}

type Phase =
  | { kind: 'form' }
  | { kind: 'joining' }
  | { kind: 'waiting'; connection: ServerConnection; mode: OnlineMode };

/** Play Online (phase 7.5): nickname, class, then quick match or a game with a friend by code. */
export function OnlineScreen({ onBack, onMatched, join = joinOnline }: Props) {
  const nickname = useStore(settingsStore, (s) => s.nickname);
  const onlineClass = useStore(settingsStore, (s) => s.onlineClass);
  const [code, setCode] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'form' });
  const [error, setError] = useState<string | null>(null);
  const nameCheck = checkNickname(nickname);

  const start = async (mode: OnlineMode) => {
    if (!nameCheck.ok) return setError(nameCheck.error);
    setError(null);
    setPhase({ kind: 'joining' });
    try {
      const connection = await join({ mode, classId: onlineClass, nickname });
      setPhase({ kind: 'waiting', connection, mode });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase({ kind: 'form' });
    }
  };

  if (phase.kind === 'waiting') {
    return (
      <Waiting
        connection={phase.connection}
        mode={phase.mode}
        onMatched={onMatched}
        onCancel={(message) => {
          setError(message);
          setPhase({ kind: 'form' });
        }}
      />
    );
  }

  const busy = phase.kind === 'joining';
  return (
    <main className="menu online">
      <FallingPetals />
      <h1 className="menu__title">Play Online</h1>
      <form className="settings__form" onSubmit={(e) => e.preventDefault()}>
        <fieldset className="settings__group">
          <legend>Nickname</legend>
          <input
            className="online__input"
            aria-label="Nickname"
            placeholder="Optional — blank gives a guest name"
            maxLength={NICKNAME_MAX}
            value={nickname}
            onChange={(e) => settingsStore.setState({ nickname: e.target.value })}
          />
          {!nameCheck.ok && <p className="settings__hint">{nameCheck.error}</p>}
        </fieldset>
        <fieldset className="settings__group">
          <legend>Class</legend>
          <div className="settings__choices">
            {[
              ...gameData.classes.map((c) => ({ id: c.id, name: c.name })),
              { id: null, name: 'No class' },
            ].map((c) => (
              <label key={c.id ?? 'none'} className="settings__choice">
                <input
                  type="radio"
                  data-sound="select"
                  name="online-class"
                  checked={onlineClass === c.id}
                  onChange={() => settingsStore.setState({ onlineClass: c.id })}
                />
                {c.name}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="settings__group">
          <legend>Play with a friend</legend>
          <div className="online__row">
            <button
              type="button"
              className="game__control"
              disabled={busy}
              onClick={() => void start({ kind: 'create' })}
            >
              Create a game
            </button>
            <span className="settings__hint online__or">or</span>
            <input
              className="online__input online__code"
              aria-label="Game code"
              placeholder="Code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <button
              type="button"
              className="game__control"
              disabled={busy || !code.trim()}
              onClick={() => void start({ kind: 'code', code })}
            >
              Join
            </button>
          </div>
        </fieldset>
      </form>
      {error && (
        <p className="online__error" role="alert">
          {error}
        </p>
      )}
      <nav className="menu__actions">
        <PanelButton label="Back" onClick={onBack} />
        <PanelButton
          label={busy ? 'Connecting…' : 'Quick match'}
          onClick={() => !busy && void start({ kind: 'quick' })}
        />
      </nav>
    </main>
  );
}

function Waiting({
  connection,
  mode,
  onMatched,
  onCancel,
}: {
  connection: ServerConnection;
  mode: OnlineMode;
  onMatched: (c: ServerConnection) => void;
  onCancel: (message: string | null) => void;
}) {
  const [seconds, setSeconds] = useState(0);
  const [copied, setCopied] = useState(false);
  const [, setInfo] = useState(connection.info);
  const handedOver = useRef(false);
  // The effect below must run once per connection: its cleanup frees the seat.
  const callbacks = useRef({ onMatched, onCancel });
  useEffect(() => {
    callbacks.current = { onMatched, onCancel };
  });

  useEffect(() => {
    const tick = setInterval(() => setSeconds((s) => s + 1), 1000);
    const offView = connection.onView(() => {
      handedOver.current = true;
      callbacks.current.onMatched(connection);
    });
    const offInfo = connection.onInfo(() => {
      setInfo(connection.info);
      if (connection.info.link === 'closed' && !handedOver.current) {
        callbacks.current.onCancel('Lost the connection to the server.');
      }
    });
    return () => {
      clearInterval(tick);
      offView();
      offInfo();
      // Leaving this screen without a match frees the seat.
      if (!handedOver.current) connection.dispose();
    };
  }, [connection]);

  const code = connection.info.matchId;
  const copy = async () => {
    try {
      await navigator.clipboard?.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked: the code is on screen to copy by hand.
    }
  };

  return (
    <main className="menu online">
      <FallingPetals />
      <h1 className="menu__title">
        {mode.kind === 'quick' ? 'Looking for an opponent…' : 'Waiting for your friend…'}
      </h1>
      {mode.kind === 'create' && (
        <div className="online__share">
          <span className="settings__hint">Share this code</span>
          <strong className="online__shared-code" data-testid="game-code">
            {code}
          </strong>
          <button type="button" className="game__control" onClick={() => void copy()}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}
      <p className="overlay__hint" aria-live="polite">
        {connection.info.nickname ? `Playing as ${connection.info.nickname} · ` : ''}
        {formatWait(seconds)}
      </p>
      <nav className="menu__actions">
        <PanelButton label="Cancel" onClick={() => onCancel(null)} />
      </nav>
    </main>
  );
}

const formatWait = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

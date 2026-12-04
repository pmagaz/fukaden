import type { ClassId } from '@card-game/engine';
import { checkNickname, NICKNAME_MAX } from '@card-game/protocol';
import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import {
  joinOnline,
  type JoinRequest,
  type OnlineMode,
  type ServerConnection,
} from '../connection/server-connection.ts';
import { preloader } from '../preload/preloader.ts';
import { classScreenAssets, matchAssets } from '../preload/screen-assets.ts';
import { settingsStore } from '../settings/settings-store.ts';
import {
  CardBackChoice,
  ClassPanels,
  TileChoices,
  TileField,
  type TileChoice,
} from './class-choices.tsx';
import { FallingPetals } from './falling-petals.tsx';
import { ProgressBar, usePreload } from './loading-screen.tsx';
import { PanelButton } from './panel-button.tsx';

interface Props {
  onBack: () => void;
  /** Both seats are filled and the match has begun. */
  onMatched: (connection: ServerConnection) => void;
  /** Injectable for tests. */
  join?: (request: JoinRequest) => Promise<ServerConnection>;
}

type MatchKind = OnlineMode['kind'];

const MATCH_KINDS: readonly TileChoice<MatchKind>[] = [
  { value: 'quick', label: 'Quick match', band: null },
  { value: 'create', label: 'Create a game', band: null, bandType: 'spell' },
  { value: 'code', label: 'Join a game', band: null, bandType: 'spell' },
];

type Phase =
  | { kind: 'choose' }
  | { kind: 'joining' }
  | { kind: 'waiting'; connection: ServerConnection; mode: OnlineMode; classId: ClassId };

/**
 * Player vs Player (phase 7.5), in the look of the single-player class screen: pick how to find an
 * opponent, then click a class to start.
 */
export function OnlineScreen({ onBack, onMatched, join = joinOnline }: Props) {
  const nickname = useStore(settingsStore, (s) => s.nickname);
  const [kind, setKind] = useState<MatchKind>('quick');
  const [code, setCode] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'choose' });
  const [error, setError] = useState<string | null>(null);
  const nameCheck = checkNickname(nickname);
  const shownError = error ?? (nameCheck.ok ? null : nameCheck.error);

  // While the class is chosen; its cards follow once it is.
  useEffect(() => {
    preloader.load(classScreenAssets(null));
  }, []);

  const start = async (classId: ClassId) => {
    if (phase.kind !== 'choose') return;
    if (!nameCheck.ok) return setError(nameCheck.error);
    if (kind === 'code' && !code.trim()) return setError('Enter the code of the game to join.');
    const mode: OnlineMode = kind === 'code' ? { kind, code } : { kind };
    setError(null);
    setPhase({ kind: 'joining' });
    preloader.load(matchAssets([classId], []));
    try {
      const connection = await join({ mode, classId, nickname });
      setPhase({ kind: 'waiting', connection, mode, classId });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase({ kind: 'choose' });
    }
  };

  if (phase.kind === 'waiting') {
    return (
      <Waiting
        connection={phase.connection}
        mode={phase.mode}
        classId={phase.classId}
        onMatched={onMatched}
        onCancel={(message) => {
          setError(message);
          setPhase({ kind: 'choose' });
        }}
      />
    );
  }

  return (
    <main className="menu classes">
      <FallingPetals />
      <h1 className="classes__title">
        {phase.kind === 'joining' ? 'Connecting…' : 'Choose your class'}
      </h1>
      <div className="classes__options">
        <TileField legend="Nickname">
          <input
            className="menu__tile menu__tile--field"
            aria-label="Nickname"
            placeholder="Guest"
            maxLength={NICKNAME_MAX}
            value={nickname}
            onChange={(e) => {
              setError(null);
              settingsStore.setState({ nickname: e.target.value });
            }}
          />
        </TileField>
        <TileChoices
          legend="Opponent"
          name="match-kind"
          choices={MATCH_KINDS}
          value={kind}
          onChange={(k) => {
            setError(null);
            setKind(k);
          }}
        />
        {kind === 'code' && (
          <TileField legend="Game code">
            <input
              className="menu__tile menu__tile--field"
              aria-label="Game code"
              placeholder="Code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </TileField>
        )}
      </div>
      <ClassPanels onChoose={(cls) => void start(cls)} />
      <div className="classes__options">
        {/* The board choice (BoardChoice) is hidden for now. */}
        <CardBackChoice />
      </div>
      {shownError && (
        <p className="online__error" role="alert">
          {shownError}
        </p>
      )}
      <div className="classes__footer">
        <PanelButton label="Back" onClick={onBack} />
      </div>
    </main>
  );
}

function Waiting({
  connection,
  mode,
  classId,
  onMatched,
  onCancel,
}: {
  connection: ServerConnection;
  mode: OnlineMode;
  classId: ClassId;
  onMatched: (c: ServerConnection) => void;
  onCancel: (message: string | null) => void;
}) {
  const [seconds, setSeconds] = useState(0);
  const [copied, setCopied] = useState(false);
  const [, setInfo] = useState(connection.info);
  // Own cards, music and board load while the opponent is awaited.
  const loaded = usePreload(matchAssets([classId], []));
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
    // No leaving here: StrictMode remounts the screen. Cancel leaves the room.
    return () => {
      clearInterval(tick);
      offView();
      offInfo();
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
    <main className="menu classes">
      <FallingPetals />
      <h1 className="classes__title">
        {mode.kind === 'quick' ? 'Looking for an opponent…' : 'Waiting for your friend…'}
      </h1>
      {mode.kind === 'create' && (
        <div className="classes__options">
          <TileField legend="Share this code">
            <span className="menu__tile menu__tile--field online__code" data-testid="game-code">
              {code}
            </span>
          </TileField>
        </div>
      )}
      {loaded < 1 && <ProgressBar progress={loaded} label="Loading the game" />}
      <p className="overlay__hint" aria-live="polite">
        {connection.info.nickname ? `Playing as ${connection.info.nickname} · ` : ''}
        {formatWait(seconds)}
      </p>
      <div className="classes__footer">
        <PanelButton
          label="Cancel"
          onClick={() => {
            connection.dispose();
            onCancel(null);
          }}
        />
        {mode.kind === 'create' && (
          <PanelButton label={copied ? 'Copied' : 'Copy code'} onClick={() => void copy()} />
        )}
      </div>
    </main>
  );
}

const formatWait = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

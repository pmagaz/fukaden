import { CHAT_MAX_LENGTH } from '@card-game/protocol';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useStore } from 'zustand';
import type { GameSession } from '../session.ts';

/** How long a refused line's reason stays. */
const ERROR_MS = 3000;

/**
 * The online match's chat, at the bottom left of the board. Enter opens it (or sends), Escape
 * leaves it, so the keys of the game keep working.
 */
export function ChatBox({ session }: { session: GameSession }) {
  const lines = useStore(session.store, (s) => s.chat);
  const link = useStore(session.store, (s) => s.online?.link ?? 'closed');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  /** The list follows new lines unless the player scrolled up to read older ones. */
  const atBottom = useRef(true);

  useLayoutEffect(() => {
    const el = list.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [lines]);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), ERROR_MS);
    return () => clearTimeout(t);
  }, [error]);

  // Enter anywhere in the game starts typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.defaultPrevented) return;
      const { target } = e;
      if (
        target instanceof Element &&
        target.closest('input, textarea, button, select, [contenteditable]')
      ) {
        return;
      }
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const line = text.trim();
    if (!line || sending) return;
    setSending(true);
    const refused = await session.sendChat(line);
    setSending(false);
    if (refused) setError(refused);
    else {
      setText('');
      atBottom.current = true;
    }
  };

  const me = session.localPlayer;
  const offline = link !== 'connected';
  return (
    <section className="chat" aria-label="Chat" data-testid="chat">
      {lines.length > 0 && (
        <ol
          ref={list}
          className="chat__lines"
          aria-live="polite"
          onScroll={(e) => {
            const el = e.currentTarget;
            atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 4;
          }}
        >
          {lines.map((l) => (
            <li key={l.id} className="chat__line">
              <span className={l.seat === me ? 'chat__name chat__name--mine' : 'chat__name'}>
                {l.nickname}
              </span>{' '}
              {l.text}
            </li>
          ))}
        </ol>
      )}
      {error && (
        <p className="chat__error" role="status">
          {error}
        </p>
      )}
      <form className="chat__form" onSubmit={(e) => void submit(e)}>
        <input
          ref={input}
          className="chat__input"
          type="text"
          aria-label="Chat message"
          placeholder={offline ? 'Chat unavailable' : lines.length ? '' : 'Press Enter to chat'}
          autoComplete="off"
          spellCheck={false}
          maxLength={CHAT_MAX_LENGTH}
          disabled={offline}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') e.currentTarget.blur();
          }}
        />
      </form>
    </section>
  );
}

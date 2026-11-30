import type { CardDefinition, PlayerId } from '@card-game/engine';
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useStore } from 'zustand';
import { CARD_H, CARD_W, deckSpan } from '../board/board-layout.ts';
import { DESIGN_HEIGHT } from '../board/layout.ts';
import type { CardBackId } from '../card-backs.ts';
import { gameData } from '../game-data.ts';
import type { GameSession } from '../session.ts';
import { settingsStore } from '../settings/settings-store.ts';
import { playedCards, type PlayedCard } from '../store/played-cards.ts';
import { cardBackStyle } from './card-back-style.ts';
import { CardPicture, useCardImage } from './card-picture.tsx';

function Face({ card }: { card: CardDefinition }) {
  return <CardPicture card={card} image={useCardImage(card)} />;
}

function Picture({ played, backs }: { played: PlayedCard; backs: readonly CardBackId[] }) {
  const card = played.cardId === null ? undefined : gameData.db[played.cardId];
  if (card) return <Face card={card} />;
  const back = backs[played.player];
  return <span className="card-log__back" style={back && cardBackStyle(back)} />;
}

function label(played: PlayedCard, me: PlayerId): string {
  const name = played.cardId === null ? 'a hidden Trap' : gameData.db[played.cardId]?.name;
  return `${played.player === me ? 'You' : 'Opponent'} played ${name ?? played.cardId}`;
}

/** Miniatures that fit in the list; the older ones are scrolled to. */
const VISIBLE = 5;
/** Width of a miniature, in design-area units. */
const MINI_W = 74;
const MINI_H = (MINI_W * CARD_H) / CARD_W;

interface Pointed {
  seq: number;
  item: HTMLElement;
  /** Middle of the miniature, from the top of the window. */
  y: number;
  /** Right edge of the list. */
  x: number;
}

function pointAt(seq: number, item: HTMLElement): Pointed {
  const r = item.getBoundingClientRect();
  return { seq, item, y: r.top + r.height / 2, x: r.right };
}

/** The cards both sides have played, newest first. Pointing at a miniature shows it large. */
export function CardLog({ session }: { session: GameSession }) {
  const events = useStore(session.store, (s) => s.events);
  const shownSeq = useStore(session.store, (s) => s.shownSeq);
  const cards = useMemo(() => playedCards(events, shownSeq), [events, shownSeq]);
  const [pointed, setPointed] = useState<Pointed | null>(null);
  const rivalDeck = useStore(session.store, (s) => {
    const view = s.shownView;
    return view ? view.players[view.viewer === 0 ? 1 : 0].deckCount : 0;
  });
  const open = useStore(settingsStore, (s) => s.cardLog);
  const list = useRef<HTMLOListElement>(null);
  const height = useRef(0);
  const mouse = useRef<{ x: number; y: number } | null>(null);

  /** The miniatures have moved: under a resting mouse there is another one now. */
  const follow = () => {
    const at = mouse.current;
    const item = at && document.elementFromPoint(at.x, at.y)?.closest('li');
    if (!at) setPointed((p) => p && pointAt(p.seq, p.item));
    else setPointed(item ? pointAt(Number(item.dataset['seq']), item) : null);
  };

  // A new card pushes the others down: at the top the list shows it, further down the cards that
  // are being looked at stay where they are.
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const grown = el.scrollHeight - height.current;
    height.current = el.scrollHeight;
    if (el.scrollTop > 0 && grown > 0) el.scrollTop += grown;
    follow();
  }, [cards.length, open]);

  // As high as both decks together, on the other side of the board.
  const { top, bottom } = deckSpan(rivalDeck);
  const frame = {
    '--mini': MINI_W,
    '--top': top - DESIGN_HEIGHT / 2,
    '--height': bottom - top,
    '--gap': (bottom - top - VISIBLE * MINI_H) / (VISIBLE + 1),
  } as CSSProperties;
  const large = open && pointed && cards.find((c) => c.seq === pointed.seq);

  return (
    <aside
      className={`card-log${open ? '' : ' card-log--hidden'}`}
      aria-label="Cards played"
      style={frame}
    >
      <button
        type="button"
        className="card-log__toggle"
        aria-label={open ? 'Hide cards played' : 'Show cards played'}
        aria-expanded={open}
        title={open ? 'Hide cards played' : 'Show cards played'}
        onClick={() => {
          mouse.current = null;
          setPointed(null);
          settingsStore.setState({ cardLog: !open });
        }}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d={open ? 'M4.5 4.5l7 7m0-7l-7 7' : 'M6 3.5l4.5 4.5L6 12.5'} />
        </svg>
      </button>
      {open && (
        <ol
          ref={list}
          className="card-log__list"
          onScroll={follow}
          onPointerLeave={() => {
            mouse.current = null;
            setPointed(null);
          }}
        >
          {cards.map((c) => (
            <li
              key={c.seq}
              data-seq={c.seq}
              className={`card-log__card card-log__card--${c.player === session.localPlayer ? 'mine' : 'rival'}`}
              tabIndex={0}
              aria-label={label(c, session.localPlayer)}
              onPointerMove={(e) => {
                // Not while something is dragged across the list.
                if (e.buttons !== 0) return;
                mouse.current = { x: e.clientX, y: e.clientY };
                if (pointed?.seq !== c.seq) setPointed(pointAt(c.seq, e.currentTarget));
              }}
              onFocus={(e) => setPointed(pointAt(c.seq, e.currentTarget))}
              onBlur={() => setPointed(null)}
            >
              <Picture played={c} backs={session.cardBacks} />
            </li>
          ))}
        </ol>
      )}
      {pointed && large && (
        <div
          className="card-log__large"
          aria-hidden="true"
          style={{ '--y': `${pointed.y}px`, left: pointed.x } as CSSProperties}
        >
          <p className="card-log__who">
            {large.player === session.localPlayer ? 'You' : 'Opponent'}
            {large.cardId === null && ' · hidden Trap'}
          </p>
          <div className="card-log__face">
            <Picture played={large} backs={session.cardBacks} />
          </div>
        </div>
      )}
    </aside>
  );
}

import type { GameEvent, PlayerId } from '@card-game/engine';

/** A card played during the match, for the list at the side of the board. */
export interface PlayedCard {
  /** Of the event; a minion that was thrown back to the hand can be played twice. */
  seq: number;
  player: PlayerId;
  /** `null` while it is the rival's hidden Trap. */
  cardId: string | null;
}

/** The last event in a list; -1 when there is none. */
export const lastSeq = (events: readonly GameEvent[]): number => events.at(-1)?.seq ?? -1;

/**
 * Cards played up to the event `shownSeq`, newest first. A hidden Trap gets its name when it
 * triggers.
 */
export function playedCards(events: readonly GameEvent[], shownSeq: number): PlayedCard[] {
  const revealed = new Map<number, string>();
  const played: (PlayedCard & { uid: number })[] = [];
  for (const e of events) {
    if (e.seq > shownSeq) break;
    if (e.type === 'TrapTriggered') revealed.set(e.trapUid, e.cardId);
    if (e.type === 'CardPlayed') {
      played.push({ seq: e.seq, player: e.player, cardId: e.cardId, uid: e.uid });
    }
  }
  return played
    .map(({ uid, ...card }) => ({ ...card, cardId: card.cardId ?? revealed.get(uid) ?? null }))
    .reverse();
}

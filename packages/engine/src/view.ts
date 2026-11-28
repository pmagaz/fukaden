import { ent, heroOf } from './mechanics.ts';
import type {
  Entity,
  GameEvent,
  GameResult,
  GameState,
  PlayerId,
  PlayerPublicView,
  PlayerView,
} from './types.ts';

const copy = (e: Entity): Entity => ({
  ...e,
  keywords: [...e.keywords],
  enchantments: e.enchantments.map((x) => ({ ...x })),
});

function publicView(state: GameState, id: PlayerId): PlayerPublicView {
  const p = state.players[id];
  const list = (uids: number[]) => uids.map((uid) => copy(ent(state, uid)));
  return {
    id,
    hero: copy(heroOf(state, id)),
    mana: p.mana,
    maxMana: p.maxMana,
    fatigue: p.fatigue,
    heroPowerUsed: p.heroPowerUsed,
    mulliganDone: p.mulliganDone,
    deckCount: p.deck.length,
    handCount: p.hand.length,
    board: list(p.board),
    graveyard: list(p.graveyard),
  };
}

/**
 * What `viewer` may know (rules §13): no opponent hand, no deck order or contents, and no
 * generator state (it would predict future draws).
 */
export function getPlayerView(state: GameState, viewer: PlayerId): PlayerView {
  return {
    viewer,
    phase: state.phase,
    turn: state.turn,
    activePlayer: state.activePlayer,
    firstPlayer: state.firstPlayer,
    result: { ...state.result } as GameResult,
    players: [publicView(state, 0), publicView(state, 1)],
    hand: state.players[viewer].hand.map((uid) => copy(ent(state, uid))),
  };
}

/** Removes details `viewer` must not see from an event list (rules §13). */
export function filterEventsFor(events: readonly GameEvent[], viewer: PlayerId): GameEvent[] {
  return events.map((e) => {
    if (e.type === 'CardDrawn' && e.player !== viewer) return { ...e, cardId: null };
    if (e.type === 'MulliganDone' && e.player !== viewer) return { ...e, replacedUids: [] };
    return e;
  });
}

export function getResult(state: GameState): GameResult {
  return { ...state.result } as GameResult;
}

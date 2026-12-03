import { ent, heroOf } from './mechanics.ts';
import { cloneEntity } from './state.ts';
import type {
  Entity,
  GameEvent,
  GameResult,
  GameState,
  PlayerId,
  PlayerPublicView,
  PlayerView,
} from './types.ts';

/** Face-down Traps keep their identity from the opponent, even in the graveyard (rules §13). */
function copyFor(e: Entity, viewer: PlayerId): Entity {
  const c = cloneEntity(e);
  if (c.faceDown && c.owner !== viewer) c.cardId = null;
  return c;
}

function publicView(state: GameState, id: PlayerId, viewer: PlayerId): PlayerPublicView {
  const copy = (e: Entity) => copyFor(e, viewer);
  const p = state.players[id];
  const list = (uids: number[]) => uids.map((uid) => copy(ent(state, uid)));
  return {
    id,
    hero: copy(heroOf(state, id)),
    class: p.class,
    boss: p.boss,
    heroPowerId: p.heroPowerId,
    heroPowerCost: p.heroPowerCost,
    lastHeroVanishTurn: p.lastHeroVanishTurn,
    spirit: p.spirit,
    maxSpirit: p.maxSpirit,
    fatigue: p.fatigue,
    heroPowerUsed: p.heroPowerUsed,
    mulliganDone: p.mulliganDone,
    deckCount: p.deck.length,
    handCount: p.hand.length,
    board: list(p.board),
    graveyard: list(p.graveyard),
    traps: list(p.traps),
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
    players: [publicView(state, 0, viewer), publicView(state, 1, viewer)],
    hand: state.players[viewer].hand.map((uid) => cloneEntity(ent(state, uid))),
  };
}

/** Removes details `viewer` must not see from an event list (rules §13). */
export function filterEventsFor(events: readonly GameEvent[], viewer: PlayerId): GameEvent[] {
  return events.map((e) => {
    // The seed reveals both deck orders (the deck lists are public), so no player ever gets it.
    if (e.type === 'GameStarted') return { ...e, seed: null };
    if (!('player' in e) || e.player === viewer) return e;
    if (e.type === 'CardDrawn') return { ...e, cardId: null };
    if (e.type === 'CardGenerated' && e.hidden) return { ...e, cardId: null };
    if (e.type === 'CardPlayed' && e.faceDown) return { ...e, cardId: null };
    if (e.type === 'TrapAttached' || e.type === 'TrapDestroyed') return { ...e, cardId: null };
    if (e.type === 'MulliganDone') return { ...e, replacedUids: [] };
    return e;
  });
}

export function getResult(state: GameState): GameResult {
  return { ...state.result } as GameResult;
}

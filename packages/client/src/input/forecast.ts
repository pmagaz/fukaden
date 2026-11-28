import { buildBotCardDb, buildHeroPowerDb, determinize } from '@card-game/ai';
import {
  applyAction,
  seedRng,
  type Action,
  type GameEvent,
  type PlayerView,
} from '@card-game/engine';
import { gameData } from '../game-data.ts';
import type { Selection } from './selection.ts';

/** What would die, per target of the current selection; `null` = played without a target. */
export type Forecast = ReadonlyMap<number | null, ReadonlySet<number>>;

const CARDS = buildBotCardDb(gameData.cards);
const POWERS = buildHeroPowerDb(gameData.heroPowers);
/** Random effects only count when the character dies in every sample. */
const SAMPLES = [1, 2, 3, 4].map((n) => seedRng(n * 7919));

function targetOf(a: Action, sel: NonNullable<Selection>): number | null | undefined {
  if (sel.kind === 'attacker') {
    return a.type === 'Attack' && a.attacker === sel.uid ? a.defender : undefined;
  }
  if (sel.kind === 'heroPower') return a.type === 'HeroPower' ? (a.target ?? null) : undefined;
  if (a.type !== 'PlayCard' || a.uid !== sel.uid) return undefined;
  if (sel.position !== undefined && a.position !== sel.position) return undefined;
  if (a.target2 !== undefined) return a.target === sel.target ? a.target2 : undefined;
  // A minion that has not been placed yet has nothing to aim at.
  if (a.position !== undefined && sel.position === undefined) return undefined;
  return a.target ?? null;
}

const diedIn = (events: readonly GameEvent[]) =>
  events.flatMap((e) =>
    e.type === 'MinionDied'
      ? [e.uid]
      : // Heroes do not die, they end the game.
        e.type === 'DamageDealt' && e.healthAfter <= 0
        ? [e.target]
        : [],
  );

/**
 * Asks the rules engine what each choice would kill, using only what the player can see (hidden
 * cards and Traps are placeholders), so no rule is re-implemented here.
 */
export function forecastDeaths(
  view: PlayerView,
  legal: readonly Action[],
  selection: Selection,
): Forecast {
  const out = new Map<number | null, ReadonlySet<number>>();
  if (!selection || view.phase !== 'playing') return out;
  const base = determinize(view, CARDS, POWERS);
  for (const action of legal) {
    const target = targetOf(action, selection);
    if (target === undefined || out.has(target)) continue;
    let dead: Set<number> | null = null;
    for (const rng of SAMPLES) {
      const r = applyAction({ ...base, rng: [...rng] }, action);
      const sample = new Set(r.ok ? diedIn(r.events) : []);
      const before: Set<number> = dead ?? sample;
      dead = new Set([...before].filter((u) => sample.has(u)));
      if (dead.size === 0) break;
    }
    if (dead?.size) out.set(target, dead);
  }
  return out;
}

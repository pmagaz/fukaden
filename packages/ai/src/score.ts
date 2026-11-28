import type { Entity, GameState, PlayerId } from '@card-game/engine';
import { WEIGHTS, type Weights } from './weights.ts';

const ent = (s: GameState, uid: number) => s.entities[uid] as Entity;

/** Damage the enemy could deal to `me`'s hero next turn with what is already on the board. */
export function visibleThreat(s: GameState, me: PlayerId): number {
  const foe = s.players[1 - me];
  if (!foe) return 0;
  let total = ent(s, foe.heroUid).attack;
  for (const uid of foe.board) {
    const m = ent(s, uid);
    if (m.frozen || m.attack <= 0) continue;
    total += m.keywords.includes('windfury') ? m.attack * 2 : m.attack;
  }
  return total;
}

/** Board score from `me`'s point of view (06-ai-opponent.md §4). Higher is better. */
export function scoreState(s: GameState, me: PlayerId, w: Weights = WEIGHTS): number {
  if (s.result.status === 'win') return s.result.winner === me ? w.enemyHeroDead : w.ownHeroDead;
  if (s.result.status === 'draw') return w.ownHeroDead / 2;

  const own = s.players[me];
  const foe = s.players[1 - me] ?? own;
  let score = 0;
  score += w.ownHeroHealth * ent(s, own.heroUid).health;
  score += w.enemyHeroHealth * ent(s, foe.heroUid).health;

  let ownTaunts = 0;
  for (const uid of own.board) {
    const m = ent(s, uid);
    score += w.ownMinionStats * (m.attack + m.health);
    if (m.keywords.includes('taunt')) {
      score += w.ownTaunt;
      ownTaunts += 1;
    }
    if (m.keywords.includes('divine_shield')) score += w.ownDivineShield;
  }
  for (const uid of foe.board) {
    const m = ent(s, uid);
    score += w.enemyMinionStats * (m.attack + m.health);
    if (m.keywords.includes('taunt')) score += w.enemyTaunt;
    if (m.keywords.includes('divine_shield')) score += w.enemyDivineShield;
  }
  score += w.handCard * own.hand.length;

  if (ownTaunts === 0 && visibleThreat(s, me) >= ent(s, own.heroUid).health) {
    score += w.lethalThreat;
  }
  return score;
}

import type { Entity, GameState, PlayerId } from '@card-game/engine';
import { WEIGHTS, type Weights } from './weights.ts';

const ent = (s: GameState, uid: number) => s.entities[uid] as Entity;

/** Damage a class hero power deals to the enemy hero each turn (Katana Strike, Long Shot). */
function heroPowerThreat(s: GameState, player: number): number {
  const p = s.players[player];
  if (!p || p.class === null) return 0;
  const power = s.heroPowers[p.heroPowerId];
  if (!power) return 0;
  if (power.strike) return power.strike.hero;
  return power.effects.reduce(
    (sum, e) =>
      e.action.type === 'damage' && e.target === 'enemy_hero' ? sum + e.action.amount : sum,
    0,
  );
}

/** Attack the enemy minions could use next turn. */
function boardThreat(s: GameState, me: PlayerId): number {
  let total = 0;
  for (const uid of (s.players[1 - me] as GameState['players'][0]).board) {
    const m = ent(s, uid);
    if (m.frozen || m.reloading || m.challengedBy !== null || m.attack <= 0) continue;
    total += m.keywords.includes('twin_strike') ? m.attack * 2 : m.attack;
  }
  return total;
}

/** Damage the enemy could deal to `me`'s hero next turn with what is already on the board. */
export function visibleThreat(s: GameState, me: PlayerId): number {
  // Nothing in play can reach a stealthed hero.
  if (ent(s, s.players[me].heroUid).keywords.includes('stealth')) return 0;
  return boardThreat(s, me) + heroPowerThreat(s, 1 - me);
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

  /** Value of wave-2 keywords and Freeze on one minion, from its owner's point of view. */
  const extras = (m: Entity): number => {
    let v = 0;
    if (m.keywords.includes('twin_strike')) v += w.twinStrikePerAttack * m.attack;
    if (m.keywords.includes('stealth')) {
      v += w.stealth + w.stealthPerStat * (m.attack + m.health);
    }
    if (m.keywords.includes('lifesteal')) v += w.lifesteal;
    if (m.keywords.includes('poisonous')) v += w.poisonous;
    v += w.spellDamage * m.spellDamage;
    if (m.frozen) v -= w.frozenPerAttack * m.attack;
    if (m.reloading) v -= w.reloadPerAttack * m.attack;
    if (m.challengedBy !== null) {
      // Worth less when it would kill the challenger.
      const safe = ent(s, m.challengedBy).health > m.attack;
      v -= w.challengedPerAttack * m.attack * (safe ? 1 : 0.5);
    }
    // Attack lost until the next turn counts for that turn only: nothing on a minion that could not
    // attack anyway, and a little more on the strongest one (Sand in the Eyes).
    for (const x of m.enchantments) {
      if (x.untilTurnStartOf === undefined) continue;
      const usable = !m.frozen && !m.reloading && m.challengedBy === null;
      const hits = m.keywords.includes('twin_strike') ? 2 : 1;
      v += usable ? 0.1 * hits * (x.attack - m.attack) : -x.attack;
    }
    // Attack that is gone at the end of the turn is worth nothing on its own (Reversal).
    for (const x of m.enchantments) if (x.untilEndOfTurn) v -= w.ownMinionStats * x.attack;
    return v;
  };

  let ownGuards = 0;
  for (const uid of own.board) {
    const m = ent(s, uid);
    score += w.ownMinionStats * (m.attack + m.health);
    if (m.keywords.includes('guard')) {
      score += w.ownGuard;
      ownGuards += 1;
    }
    if (m.keywords.includes('omamori')) score += w.ownOmamori;
    score += extras(m);
  }
  for (const uid of foe.board) {
    const m = ent(s, uid);
    score += w.enemyMinionStats * (m.attack + m.health);
    if (m.keywords.includes('guard')) score += w.enemyGuard;
    if (m.keywords.includes('omamori')) score += w.enemyOmamori;
    score -= extras(m);
    if (m.frozen) score += w.frozenEnemy;
  }
  score += w.handCard * own.hand.length;
  score += w.ownTrap * own.traps.length + w.enemyTrap * foe.traps.length;

  const hero = ent(s, own.heroUid);
  if (hero.keywords.includes('stealth')) {
    const threat = boardThreat(s, me);
    if (threat >= hero.health / 3) score += w.heroStealthPerThreat * threat;
  }

  if (ownGuards === 0 && visibleThreat(s, me) >= ent(s, own.heroUid).health) {
    score += w.lethalThreat;
  }
  return score;
}

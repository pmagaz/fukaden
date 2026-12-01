/**
 * Board score weights (06-ai-opponent.md §4). All tuning happens here so balance runs only touch
 * one file. Values are points per unit (per health point, per minion, per card).
 */
export interface Weights {
  ownHeroHealth: number;
  enemyHeroHealth: number;
  /** Per point of attack + health of each own minion. */
  ownMinionStats: number;
  /** Per point of attack + health of each enemy minion (negative). */
  enemyMinionStats: number;
  ownGuard: number;
  ownOmamori: number;
  enemyGuard: number;
  enemyOmamori: number;
  /** Wave-2 keywords (phase 6.4), applied with + for own minions and − for enemy minions. */
  /** Twin Strike: per point of attack (the second attack is worth the attack again). */
  twinStrikePerAttack: number;
  stealth: number;
  lifesteal: number;
  poisonous: number;
  /** Per point of Spell Damage. */
  spellDamage: number;
  /** Frozen minions: per point of attack that cannot be used next turn. */
  frozenPerAttack: number;
  /** Stealth: extra per point of attack + health, so Vanish picks the most valuable minion. */
  stealthPerStat: number;
  /** Own hero stealthed while the enemy board could deal a third of its health: per threat point. */
  heroStealthPerThreat: number;
  /** Per own attached Trap (more than a card in hand, so Traps get played). */
  ownTrap: number;
  enemyTrap: number;
  /** Expected cost of attacking a character with a hidden Trap. */
  attackIntoTrap: number;
  /** Reloading minions: per point of attack that cannot be used next turn. */
  reloadPerAttack: number;
  /** Challenged minions: per point of attack that can only be used on the challenger. */
  challengedPerAttack: number;
  /** Per paralyzed enemy minion. */
  frozenEnemy: number;
  /** Per card in the bot's own hand. */
  handCard: number;
  enemyHeroDead: number;
  ownHeroDead: number;
  /** Applied when the enemy's visible attack on board could kill the bot's hero next turn. */
  lethalThreat: number;
}

export const WEIGHTS: Weights = {
  ownHeroHealth: 1,
  enemyHeroHealth: -1,
  ownMinionStats: 1,
  enemyMinionStats: -1,
  ownGuard: 2,
  ownOmamori: 2,
  enemyGuard: -2,
  enemyOmamori: -2,
  twinStrikePerAttack: 1,
  stealth: 1,
  lifesteal: 2,
  poisonous: 3,
  spellDamage: 1,
  frozenPerAttack: 0.5,
  stealthPerStat: 0.1,
  heroStealthPerThreat: 0.5,
  ownTrap: 2,
  enemyTrap: -1,
  attackIntoTrap: -3,
  reloadPerAttack: 0.25,
  challengedPerAttack: 0.4,
  frozenEnemy: 0,
  handCard: 1,
  enemyHeroDead: 1000,
  ownHeroDead: -1000,
  lethalThreat: -200,
};

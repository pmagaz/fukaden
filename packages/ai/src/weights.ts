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
  ownTaunt: number;
  ownDivineShield: number;
  enemyTaunt: number;
  enemyDivineShield: number;
  /** Wave-2 keywords (phase 6.4), applied with + for own minions and − for enemy minions. */
  /** Windfury: per point of attack (the second attack is worth the attack again). */
  windfuryPerAttack: number;
  stealth: number;
  lifesteal: number;
  poisonous: number;
  /** Per point of Spell Damage. */
  spellDamage: number;
  /** Frozen minions: per point of attack that cannot be used next turn. */
  frozenPerAttack: number;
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
  ownTaunt: 2,
  ownDivineShield: 2,
  enemyTaunt: -2,
  enemyDivineShield: -2,
  windfuryPerAttack: 1,
  stealth: 1,
  lifesteal: 2,
  poisonous: 3,
  spellDamage: 1,
  frozenPerAttack: 0.5,
  handCard: 1,
  enemyHeroDead: 1000,
  ownHeroDead: -1000,
  lethalThreat: -200,
};

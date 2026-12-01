import type { BossId } from '@card-game/engine';
import { NORMAL, type GreedyOptions } from './greedy-bot.ts';
import { WEIGHTS } from './weights.ts';

/** How each boss plays: the Normal bot with its own priorities (17-bosses.md §6.4). */
export const BOSS_OPTIONS: Readonly<Record<BossId, GreedyOptions>> = {
  old_fox: { ...NORMAL, weights: { ...WEIGHTS, frozenEnemy: 2 } },
  mountain: {
    ...NORMAL,
    weights: { ...WEIGHTS, ownHeroHealth: WEIGHTS.ownHeroHealth * 1.5 },
    heroPowerFirst: true,
  },
  witch: {
    ...NORMAL,
    weights: { ...WEIGHTS, handCard: WEIGHTS.handCard + 1 },
    hold: { blue_flame_storm: 3 },
  },
};

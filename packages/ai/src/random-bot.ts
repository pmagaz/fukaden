import { pick, seedRng, type Action, type PlayerView } from '@card-game/engine';
import type { Bot } from './types.ts';

/** Safety net so a random bot never loops forever inside one turn. */
export const RANDOM_BOT_ACTION_CAP = 30;

/**
 * Uniformly random legal play (06-ai-opponent.md §1, level "Random"). Seeded so simulations are
 * reproducible. Never concedes.
 */
export function createRandomBot(seed: number): Bot {
  const rng = seedRng(seed);
  let turnKey = '';
  let actionsThisTurn = 0;

  const choose = (legal: readonly Action[]): Action => {
    const choice = pick(rng, legal);
    if (!choice) throw new Error('random bot: no legal action to choose from');
    return choice;
  };

  return {
    name: 'random',
    chooseMulligan(_view, legal) {
      return choose(legal.filter((a) => a.type === 'Mulligan'));
    },
    chooseAction(view: PlayerView, legal) {
      const key = `${view.turn}`;
      if (key !== turnKey) {
        turnKey = key;
        actionsThisTurn = 0;
      }
      const endTurn = legal.find((a) => a.type === 'EndTurn');
      const options = legal.filter((a) => a.type !== 'EndTurn' && a.type !== 'Concede');
      if (endTurn && (options.length === 0 || actionsThisTurn >= RANDOM_BOT_ACTION_CAP)) {
        return endTurn;
      }
      actionsThisTurn += 1;
      return choose(options.length > 0 ? options : legal);
    },
  };
}

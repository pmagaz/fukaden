import { writeFileSync } from 'node:fs';
import { createRandomBot } from '@card-game/ai';
import { loadGameData } from './game-data.ts';
import { runGame } from './run-game.ts';

/**
 * Regenerates the replay fixtures. Run only when a rule or card change is intended to change game
 * outcomes, and say so in the commit message.
 */
export const FIXTURE_SEEDS = [11, 22, 33, 44, 55];

const { cards, starter } = loadGameData();
for (const seed of FIXTURE_SEEDS) {
  const outcome = runGame({
    seed,
    cards,
    decks: [starter, starter],
    bots: [createRandomBot(seed * 2 + 1), createRandomBot(seed * 2 + 2)],
  });
  const file = new URL(`../fixtures/game-${seed}.json`, import.meta.url);
  writeFileSync(file, `${JSON.stringify(outcome.log)}\n`);
  console.log(
    `seed ${seed}: ${outcome.actions} actions, ${outcome.result.status}, ${outcome.log.finalHash}`,
  );
}

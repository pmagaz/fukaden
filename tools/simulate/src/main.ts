import { parseArgs } from 'node:util';
import { BOTS, formatReport, simulate } from './simulate.ts';

const { values } = parseArgs({
  options: {
    games: { type: 'string', default: '1000' },
    seed: { type: 'string', default: '1' },
    bots: { type: 'string', default: 'random,random' },
  },
});

const games = Number(values.games);
const startSeed = Number(values.seed);
const [a, b] = values.bots.split(',');
const botA = BOTS[a ?? ''];
const botB = BOTS[b ?? a ?? ''];
if (!Number.isInteger(games) || games < 1 || !Number.isInteger(startSeed) || !botA || !botB) {
  console.error(
    `usage: simulate --games N --seed S --bots A,B   (bots: ${Object.keys(BOTS).join(', ')})`,
  );
  process.exit(2);
}

const started = performance.now();
const report = simulate({ games, startSeed, bots: [botA, botB] });
console.log(formatReport(report));
console.log(`time:               ${((performance.now() - started) / 1000).toFixed(1)} s`);
process.exit(report.crashes.length || report.invariantFailures.length ? 1 : 0);

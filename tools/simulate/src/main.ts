import { parseArgs } from 'node:util';
import { BOTS, formatReport, simulate, type BotFactory } from './simulate.ts';

const { values } = parseArgs({
  options: {
    games: { type: 'string', default: '1000' },
    seed: { type: 'string', default: '1' },
    bots: { type: 'string', default: 'random,random' },
    deck: { type: 'string', default: 'starter' },
    /** Fail unless the first bot wins at least this share of games in every seat order. */
    'expect-win': { type: 'string' },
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

// Different bots play both seat orders so seat advantage cannot hide a weak bot (phase 5.7).
const orders: [string, string][] =
  a === (b ?? a)
    ? [[a ?? '', a ?? '']]
    : [
        [a ?? '', b ?? ''],
        [b ?? '', a ?? ''],
      ];
let failed = false;
for (const [x, y] of orders) {
  const started = performance.now();
  const report = simulate({
    games,
    startSeed,
    deck: values.deck,
    bots: [BOTS[x] as BotFactory, BOTS[y] as BotFactory],
  });
  console.log(`\n== seat 0: ${x}   seat 1: ${y} ==`);
  console.log(formatReport(report));
  console.log(`time:               ${((performance.now() - started) / 1000).toFixed(1)} s`);
  failed ||= report.crashes.length > 0 || report.invariantFailures.length > 0;
  if (values['expect-win'] !== undefined) {
    const seat = x === a ? 0 : 1;
    const rate = report.wins[seat] / report.games;
    const need = Number(values['expect-win']);
    console.log(
      `${a} win rate:     ${(rate * 100).toFixed(1)}% (needs ${(need * 100).toFixed(0)}%)`,
    );
    if (!(rate >= need)) failed = true;
  }
}
process.exit(failed ? 1 : 0);

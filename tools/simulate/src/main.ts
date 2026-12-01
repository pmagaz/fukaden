import { parseArgs } from 'node:util';
import { BOSS_IDS, CLASS_IDS, type ClassId } from '@card-game/engine';
import { BOTS, formatReport, simulate, type BotFactory } from './simulate.ts';

const { values } = parseArgs({
  options: {
    games: { type: 'string', default: '1000' },
    seed: { type: 'string', default: '1' },
    bots: { type: 'string', default: 'random,random' },
    deck: { type: 'string', default: 'starter' },
    /** Class per seat, e.g. "ninja,ronin", or "all" for all nine pairings. */
    classes: { type: 'string' },
    /** A boss, or "all": every class against it (17-bosses.md §7). */
    boss: { type: 'string' },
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

/** All nine class pairings (13-classes.md §12): a win matrix plus per-class and first-player rates. */
function runPairings(): never {
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  const total = Object.fromEntries(CLASS_IDS.map((c) => [c, { wins: 0, games: 0 }]));
  let bad = 0;
  let first = 0;
  console.log(
    'seat 0  seat 1   seat-0 wins  first-player  draws  turns  crashes  invariants  avg/max ms',
  );
  for (const x of CLASS_IDS) {
    for (const y of CLASS_IDS) {
      const r = simulate({
        games,
        startSeed,
        bots: [botA as BotFactory, botB as BotFactory],
        classes: [x, y],
      });
      const row = [
        x.padEnd(7),
        y.padEnd(8),
        pct(r.wins[0] / r.games).padStart(11),
        pct(r.firstPlayerWinRate).padStart(13),
        String(r.draws).padStart(6),
        r.averageTurns.toFixed(1).padStart(6),
        String(r.crashes.length).padStart(8),
        String(r.invariantFailures.length).padStart(11),
        `${r.decisions[0].averageMs.toFixed(2)}/${Math.max(r.decisions[0].maxMs, r.decisions[1].maxMs).toFixed(0)}`.padStart(
          11,
        ),
      ];
      console.log(row.join(' '));
      for (const c of r.crashes.slice(0, 1)) console.log(`crash (seed ${c.seed}): ${c.crash}`);
      for (const f of r.invariantFailures.slice(0, 1)) {
        console.log(`invariant (seed ${f.seed}): ${f.invariantFailures[0]}`);
      }
      bad += r.crashes.length + r.invariantFailures.length;
      first += r.firstPlayerWinRate / 9;
      // Mirror games say nothing about the class's strength.
      if (x !== y) {
        const [tx, ty] = [total[x], total[y]];
        if (tx && ty) {
          tx.wins += r.wins[0];
          ty.wins += r.wins[1];
          tx.games += r.games;
          ty.games += r.games;
        }
      }
    }
  }
  console.log(`\nfirst-player win rate (mean of pairings): ${pct(first)}`);
  for (const [c, t] of Object.entries(total)) {
    console.log(`${c}: ${pct(t.wins / Math.max(1, t.games))} of non-mirror games`);
  }
  process.exit(bad > 0 ? 1 : 0);
}

/** Player win rate of every class against one boss or all of them. */
function runBosses(which: string): never {
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`.padStart(7);
  let bad = 0;
  console.log(`boss      ${CLASS_IDS.map((c) => c.padStart(7)).join(' ')}     all   turns`);
  for (const boss of BOSS_IDS) {
    if (which !== 'all' && which !== boss) continue;
    const reports = CLASS_IDS.map((cls) =>
      simulate({
        games,
        startSeed,
        bots: [botA as BotFactory, botB as BotFactory],
        bossFight: { cls, boss },
      }),
    );
    const mean = (f: (r: (typeof reports)[0]) => number) =>
      reports.reduce((sum, r) => sum + f(r), 0) / reports.length;
    const rate = (r: (typeof reports)[0]) => r.wins[0] / r.games;
    console.log(
      `${boss.padEnd(9)} ${reports.map((r) => pct(rate(r))).join(' ')} ${pct(mean(rate))} ${mean((r) => r.averageTurns).toFixed(1)}`,
    );
    for (const r of reports) {
      bad += r.crashes.length + r.invariantFailures.length;
      for (const c of r.crashes.slice(0, 1)) console.log(`crash (seed ${c.seed}): ${c.crash}`);
      for (const f of r.invariantFailures.slice(0, 1)) {
        console.log(`invariant (seed ${f.seed}): ${f.invariantFailures[0]}`);
      }
    }
  }
  process.exit(bad > 0 ? 1 : 0);
}

if (values.boss !== undefined) runBosses(values.boss);

let classes: [ClassId, ClassId] | undefined;
if (values.classes === 'all') runPairings();
else if (values.classes !== undefined) {
  const [x, y] = values.classes.split(',').map((c) => CLASS_IDS.find((id) => id === c));
  if (!x || !y) {
    console.error(`--classes takes two of: ${CLASS_IDS.join(', ')} (or "all")`);
    process.exit(2);
  }
  classes = [x, y];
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
    ...(classes ? { classes } : {}),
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

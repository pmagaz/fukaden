import type { BossId, ClassId } from '@card-game/engine';
import {
  BOSS_OPTIONS,
  createEasyBot,
  createGreedyBot,
  createNormalBot,
  createRandomBot,
  type Bot,
} from '@card-game/ai';
import type { GameOutcome } from './run-game.ts';
import { runGame } from './run-game.ts';
import { loadGameData } from './game-data.ts';

export type BotFactory = (seed: number) => Bot;

const { cards: CARDS, heroPowers: POWERS } = loadGameData();

export const BOTS: Record<string, BotFactory> = {
  random: createRandomBot,
  easy: (seed) => createEasyBot(CARDS, seed, POWERS),
  normal: (seed) => createNormalBot(CARDS, seed, POWERS),
};

export interface SimulationOptions {
  games: number;
  startSeed: number;
  /** Deck both seats play (default: the starter deck). */
  deck?: string;
  bots: [BotFactory, BotFactory];
  /** Class per seat; each plays its class starter deck. */
  classes?: [ClassId, ClassId];
  /** Seat 0 plays this class against a boss on seat 1 (its bot replaces the second one). */
  bossFight?: { cls: ClassId; boss: BossId };
}

export interface SimulationReport {
  games: number;
  crashes: GameOutcome[];
  invariantFailures: GameOutcome[];
  /** Wins by seat 0 / seat 1 and draws. */
  wins: [number, number];
  draws: number;
  firstPlayerWinRate: number;
  averageTurns: number;
  averageActions: number;
  /** Decision time per seat in milliseconds (06-ai-opponent.md §7). */
  decisions: [DecisionTiming, DecisionTiming];
}

export interface DecisionTiming {
  count: number;
  averageMs: number;
  maxMs: number;
}

/** Wraps a bot so every decision is timed into `acc`. */
function timed(bot: Bot, acc: { count: number; total: number; max: number }): Bot {
  const time = <T>(f: () => T): T => {
    const start = performance.now();
    const r = f();
    const ms = performance.now() - start;
    acc.count += 1;
    acc.total += ms;
    acc.max = Math.max(acc.max, ms);
    return r;
  };
  return {
    name: bot.name,
    chooseMulligan: (view, legal) => time(() => bot.chooseMulligan(view, legal)),
    chooseAction: (view, legal) => time(() => bot.chooseAction(view, legal)),
  };
}

export function simulate(options: SimulationOptions): SimulationReport {
  const { cards, starter, heroPowers, classDefinitions, classDecks, bosses } = loadGameData(
    options.deck,
  );
  const { classes, bossFight } = options;
  const boss = bosses.find((b) => b.id === bossFight?.boss);
  const crashes: GameOutcome[] = [];
  const invariantFailures: GameOutcome[] = [];
  const wins: [number, number] = [0, 0];
  let draws = 0;
  let firstWins = 0;
  let decided = 0;
  let turns = 0;
  let actions = 0;
  const timing = [
    { count: 0, total: 0, max: 0 },
    { count: 0, total: 0, max: 0 },
  ] as const;

  for (let i = 0; i < options.games; i++) {
    const seed = options.startSeed + i;
    const outcome = runGame({
      seed,
      cards,
      decks: classes ? [classDecks[classes[0]], classDecks[classes[1]]] : [starter, starter],
      heroPowers,
      classDefinitions,
      ...(classes ? { classes } : {}),
      ...(bossFight && boss
        ? {
            boss,
            classes: [bossFight.cls, null] as [ClassId, null],
            decks: [classDecks[bossFight.cls], boss.deck] as [string[], string[]],
          }
        : {}),
      bots: [
        timed(options.bots[0](seed * 2 + 1), timing[0]),
        timed(
          boss
            ? createGreedyBot(cards, seed * 2 + 2, BOSS_OPTIONS[boss.id], boss.id, heroPowers)
            : options.bots[1](seed * 2 + 2),
          timing[1],
        ),
      ],
    });
    if (outcome.crash) crashes.push(outcome);
    if (outcome.invariantFailures.length) invariantFailures.push(outcome);
    if (outcome.result.status === 'win') {
      wins[outcome.result.winner] += 1;
      decided += 1;
      if (outcome.result.winner === outcome.firstPlayer) firstWins += 1;
    } else if (outcome.result.status === 'draw') {
      draws += 1;
    }
    turns += outcome.turns;
    actions += outcome.actions;
  }

  const n = Math.max(1, options.games);
  return {
    games: options.games,
    crashes,
    invariantFailures,
    wins,
    draws,
    firstPlayerWinRate: decided ? firstWins / decided : 0,
    averageTurns: turns / n,
    averageActions: actions / n,
    decisions: [summary(timing[0]), summary(timing[1])],
  };
}

const summary = (t: { count: number; total: number; max: number }): DecisionTiming => ({
  count: t.count,
  averageMs: t.count ? t.total / t.count : 0,
  maxMs: t.max,
});

export function formatReport(r: SimulationReport): string {
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  const lines = [
    `games:              ${r.games}`,
    `crashes:            ${r.crashes.length}`,
    `invariant failures: ${r.invariantFailures.length}`,
    `wins seat 0 / 1:    ${r.wins[0]} / ${r.wins[1]}   draws: ${r.draws}`,
    `first-player wins:  ${pct(r.firstPlayerWinRate)}`,
    `average turns:      ${r.averageTurns.toFixed(1)}`,
    `average actions:    ${r.averageActions.toFixed(1)}`,
    ...r.decisions.map(
      (d, seat) =>
        `decision seat ${seat}:    avg ${d.averageMs.toFixed(2)} ms, max ${d.maxMs.toFixed(1)} ms (${d.count})`,
    ),
  ];
  for (const c of r.crashes.slice(0, 3)) lines.push(`\ncrash (seed ${c.seed}):\n${c.crash}`);
  for (const f of r.invariantFailures.slice(0, 3)) {
    lines.push(
      `\ninvariant failure (seed ${f.seed}):\n  ${f.invariantFailures.slice(0, 5).join('\n  ')}`,
    );
  }
  return lines.join('\n');
}

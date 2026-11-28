import { createRandomBot, type Bot } from '@card-game/ai';
import type { GameOutcome } from './run-game.ts';
import { runGame } from './run-game.ts';
import { loadGameData } from './game-data.ts';

export type BotFactory = (seed: number) => Bot;

export const BOTS: Record<string, BotFactory> = {
  random: createRandomBot,
};

export interface SimulationOptions {
  games: number;
  startSeed: number;
  bots: [BotFactory, BotFactory];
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
}

export function simulate(options: SimulationOptions): SimulationReport {
  const { cards, starter } = loadGameData();
  const crashes: GameOutcome[] = [];
  const invariantFailures: GameOutcome[] = [];
  const wins: [number, number] = [0, 0];
  let draws = 0;
  let firstWins = 0;
  let decided = 0;
  let turns = 0;
  let actions = 0;

  for (let i = 0; i < options.games; i++) {
    const seed = options.startSeed + i;
    const outcome = runGame({
      seed,
      cards,
      decks: [starter, starter],
      bots: [options.bots[0](seed * 2 + 1), options.bots[1](seed * 2 + 2)],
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
  };
}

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
  ];
  for (const c of r.crashes.slice(0, 3)) lines.push(`\ncrash (seed ${c.seed}):\n${c.crash}`);
  for (const f of r.invariantFailures.slice(0, 3)) {
    lines.push(
      `\ninvariant failure (seed ${f.seed}):\n  ${f.invariantFailures.slice(0, 5).join('\n  ')}`,
    );
  }
  return lines.join('\n');
}

import type {
  Action,
  BossId,
  CardDefinition,
  HeroPowerDefinition,
  PlayerView,
} from '@card-game/engine';
import { BOSS_OPTIONS } from './bosses.ts';
import { createEasyBot, createGreedyBot, createNormalBot } from './greedy-bot.ts';
import { createRandomBot } from './random-bot.ts';
import type { Bot } from './types.ts';

/** Bot levels the worker can host (06-ai-opponent.md §1). */
export type BotLevel = 'random' | 'easy' | 'normal';

/** Messages from the client to the bot worker (06-ai-opponent.md §6). */
export type ToWorker =
  | {
      type: 'init';
      level: BotLevel;
      seed: number;
      cards: CardDefinition[];
      heroPowers: HeroPowerDefinition[];
      /** Plays as this boss; the level does not count. */
      boss?: BossId;
    }
  | { type: 'chooseMulligan'; requestId: number; view: PlayerView; legal: Action[] }
  | { type: 'chooseAction'; requestId: number; view: PlayerView; legal: Action[] };

/** Messages from the bot worker to the client. */
export type FromWorker =
  | { type: 'mulliganChosen'; requestId: number; action: Action }
  | { type: 'actionChosen'; requestId: number; action: Action }
  | { type: 'error'; requestId: number | null; message: string };

export function createBot(
  level: BotLevel,
  seed: number,
  cards: readonly CardDefinition[],
  heroPowers: readonly HeroPowerDefinition[] = [],
  boss?: BossId,
): Bot {
  if (boss) return createGreedyBot(cards, seed, BOSS_OPTIONS[boss], boss, heroPowers);
  switch (level) {
    case 'random':
      return createRandomBot(seed);
    case 'easy':
      return createEasyBot(cards, seed, heroPowers);
    case 'normal':
      return createNormalBot(cards, seed, heroPowers);
  }
}

/**
 * Worker-side message handler, kept free of worker globals so it can be unit tested. The worker
 * only ever receives the bot's own player view, never the full game state.
 */
export function createWorkerHandler(): (msg: ToWorker) => FromWorker | null {
  let bot: Bot | null = null;
  return (msg) => {
    try {
      switch (msg.type) {
        case 'init':
          bot = createBot(msg.level, msg.seed, msg.cards, msg.heroPowers, msg.boss);
          return null;
        case 'chooseMulligan':
        case 'chooseAction': {
          if (!bot)
            return { type: 'error', requestId: msg.requestId, message: 'bot not initialised' };
          return msg.type === 'chooseMulligan'
            ? {
                type: 'mulliganChosen',
                requestId: msg.requestId,
                action: bot.chooseMulligan(msg.view, msg.legal),
              }
            : {
                type: 'actionChosen',
                requestId: msg.requestId,
                action: bot.chooseAction(msg.view, msg.legal),
              };
        }
      }
    } catch (error) {
      const requestId = 'requestId' in msg ? msg.requestId : null;
      return {
        type: 'error',
        requestId,
        message: error instanceof Error ? error.message : String(error),
      };
    }
  };
}

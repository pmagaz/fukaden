import { createBot, type Bot, type BotLevel, type FromWorker, type ToWorker } from '@card-game/ai';
import type {
  Action,
  BossId,
  CardDefinition,
  HeroPowerDefinition,
  PlayerView,
} from '@card-game/engine';

/** Asynchronous access to a bot, wherever it runs. */
export interface BotClient {
  chooseMulligan(view: PlayerView, legal: Action[]): Promise<Action>;
  chooseAction(view: PlayerView, legal: Action[]): Promise<Action>;
  dispose(): void;
}

/** Runs the bot on the calling thread (tests, environments without workers). */
export function createInlineBotClient(bot: Bot): BotClient {
  return {
    chooseMulligan: (view, legal) => Promise.resolve(bot.chooseMulligan(view, legal)),
    chooseAction: (view, legal) => Promise.resolve(bot.chooseAction(view, legal)),
    dispose: () => {},
  };
}

/** Runs the bot in a Web Worker so thinking never blocks rendering (06-ai-opponent.md §6). */
export function createWorkerBotClient(
  level: BotLevel,
  seed: number,
  cards: CardDefinition[],
  heroPowers: HeroPowerDefinition[],
  boss?: BossId,
): BotClient {
  if (typeof Worker === 'undefined') {
    return createInlineBotClient(createBot(level, seed, cards, heroPowers, boss));
  }

  const worker = new Worker(new URL('../ai-worker/bot.worker.ts', import.meta.url), {
    type: 'module',
  });
  let nextId = 1;
  const pending = new Map<number, { resolve: (a: Action) => void; reject: (e: Error) => void }>();

  worker.onmessage = (event: MessageEvent<FromWorker>) => {
    const msg = event.data;
    if (msg.requestId === null) return;
    const waiter = pending.get(msg.requestId);
    if (!waiter) return;
    pending.delete(msg.requestId);
    if (msg.type === 'error') waiter.reject(new Error(msg.message));
    else waiter.resolve(msg.action);
  };
  worker.onerror = (event) => {
    for (const w of pending.values()) w.reject(new Error(event.message || 'bot worker failed'));
    pending.clear();
  };

  const post = (msg: ToWorker) => worker.postMessage(msg);
  // Card definitions are public; the worker still only ever receives the bot's player view.
  post({ type: 'init', level, seed, cards, heroPowers, ...(boss ? { boss } : {}) });

  const request = (type: 'chooseMulligan' | 'chooseAction', view: PlayerView, legal: Action[]) =>
    new Promise<Action>((resolve, reject) => {
      const requestId = nextId++;
      pending.set(requestId, { resolve, reject });
      post({ type, requestId, view, legal });
    });

  return {
    chooseMulligan: (view, legal) => request('chooseMulligan', view, legal),
    chooseAction: (view, legal) => request('chooseAction', view, legal),
    dispose: () => {
      worker.terminate();
      for (const w of pending.values()) w.reject(new Error('bot disposed'));
      pending.clear();
    },
  };
}

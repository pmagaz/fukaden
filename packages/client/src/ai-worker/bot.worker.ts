/// <reference lib="webworker" />
import { createWorkerHandler, type ToWorker } from '@card-game/ai';

const handle = createWorkerHandler();

self.onmessage = (event: MessageEvent<ToWorker>) => {
  const reply = handle(event.data);
  if (reply) self.postMessage(reply);
};

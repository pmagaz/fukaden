import { describe, expect, it } from 'vitest';
import { createWorkerHandler } from './worker-protocol.ts';
import type { PlayerView } from '@card-game/engine';

const view = { turn: 1 } as PlayerView;

describe('worker protocol', () => {
  it('answers requests after init', () => {
    const handle = createWorkerHandler();
    expect(
      handle({ type: 'init', level: 'random', seed: 1, cards: [], heroPowers: [] }),
    ).toBeNull();
    const legal = [{ type: 'EndTurn' as const, player: 1 as const }];
    expect(handle({ type: 'chooseAction', requestId: 7, view, legal })).toEqual({
      type: 'actionChosen',
      requestId: 7,
      action: legal[0],
    });
    const mull = [{ type: 'Mulligan' as const, player: 1 as const, uids: [] }];
    expect(handle({ type: 'chooseMulligan', requestId: 8, view, legal: mull })).toMatchObject({
      type: 'mulliganChosen',
      requestId: 8,
    });
  });

  it('reports errors instead of throwing', () => {
    const handle = createWorkerHandler();
    expect(handle({ type: 'chooseAction', requestId: 1, view, legal: [] })).toMatchObject({
      type: 'error',
      message: 'bot not initialised',
    });
    handle({ type: 'init', level: 'random', seed: 1, cards: [], heroPowers: [] });
    expect(handle({ type: 'chooseMulligan', requestId: 2, view, legal: [] })).toMatchObject({
      type: 'error',
      requestId: 2,
    });
  });
});

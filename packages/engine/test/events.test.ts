import { describe, expect, it } from 'vitest';
import { act, blank, put } from './helpers.ts';

describe('events (03-architecture.md §4.4)', () => {
  it('a scripted turn produces the exact expected event list', () => {
    const s = blank({ spirit: 4 });
    const raider = put(s, 0, 'raider');
    const spark = put(s, 0, 'spark');
    const enemy = put(s, 1, 'scout', 'board');
    const before = s.eventSeq;

    const r1 = act(s, { type: 'PlayCard', player: 0, uid: raider.uid, position: 0 });
    const r = act(r1.state, { type: 'PlayCard', player: 0, uid: spark.uid, target: enemy.uid });
    const end = act(r.state, { type: 'EndTurn', player: 0 });
    const turnDraw = end.events.find((e) => e.type === 'CardDrawn');

    expect([...r1.events, ...r.events].map(({ seq: _seq, ...e }) => e)).toEqual([
      { type: 'SpiritChanged', player: 0, current: 2, max: 4 },
      {
        type: 'CardPlayed',
        player: 0,
        uid: raider.uid,
        cardId: 'raider',
        position: 0,
        target: null,
        target2: null,
        faceDown: false,
      },
      {
        type: 'MinionSummoned',
        player: 0,
        uid: raider.uid,
        cardId: 'raider',
        position: 0,
        source: 'played',
      },
      { type: 'SpiritChanged', player: 0, current: 1, max: 4 },
      {
        type: 'CardPlayed',
        player: 0,
        uid: spark.uid,
        cardId: 'spark',
        position: null,
        target: enemy.uid,
        target2: null,
        faceDown: false,
      },
      { type: 'SpellCast', player: 0, uid: spark.uid, cardId: 'spark', target: enemy.uid },
      { type: 'DamageDealt', source: spark.uid, target: enemy.uid, amount: 2, healthAfter: -1 },
      { type: 'MinionDied', uid: enemy.uid, position: 0 },
    ]);
    expect(end.events.map((e) => e.type)).toEqual([
      'TurnEnded',
      'TurnStarted',
      'SpiritChanged',
      'CardDrawn',
    ]);
    expect(turnDraw).toMatchObject({ player: 1 });
    // Sequence numbers are strictly increasing across actions.
    expect(r1.events[0]?.seq).toBe(before);
    const seqs = [...r1.events, ...r.events, ...end.events].map((e) => e.seq);
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
  });

  it('a played minion with a Kiai emits play, summon, trigger and effect in order', () => {
    const s = blank();
    const scholar = put(s, 0, 'scholar');
    const r = act(s, { type: 'PlayCard', player: 0, uid: scholar.uid, position: 0 });
    expect(r.events.map(({ seq: _seq, ...e }) => e)).toEqual([
      { type: 'SpiritChanged', player: 0, current: 7, max: 10 },
      {
        type: 'CardPlayed',
        player: 0,
        uid: scholar.uid,
        cardId: 'scholar',
        position: 0,
        target: null,
        target2: null,
        faceDown: false,
      },
      {
        type: 'MinionSummoned',
        player: 0,
        uid: scholar.uid,
        cardId: 'scholar',
        position: 0,
        source: 'played',
      },
      { type: 'KiaiTriggered', uid: scholar.uid, target: null },
      {
        type: 'CardDrawn',
        player: 0,
        uid: r.state.players[0].hand.at(-1),
        cardId: expect.any(String),
      },
    ]);
  });
});

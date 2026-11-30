import { EVENT_TYPES, type GameEvent, type PlayerView } from '@card-game/engine';
import { gsap } from 'gsap';
import { describe, expect, it, vi } from 'vitest';
import { AnimationQueue } from './animation-queue.ts';
import { BUILDERS, buildTimeline, groupEvents } from './builders.ts';
import type { SceneApi, Timeline } from './scene-api.ts';

/** Every scene call returns a timeline of a fixed, recognisable length. */
const DURATIONS: Partial<Record<keyof SceneApi, number>> = {
  banner: 0.9,
  attack: 0.55,
  damage: 0.5,
  die: 0.5,
};

function stubScene(): SceneApi & { calls: string[] } {
  const calls: string[] = [];
  return new Proxy(
    { me: 0, reducedMotion: false, calls } as unknown as SceneApi & { calls: string[] },
    {
      get(target, prop: string) {
        if (prop in target) return (target as unknown as Record<string, unknown>)[prop];
        return () => {
          calls.push(prop);
          return gsap.timeline().to({}, { duration: DURATIONS[prop as keyof SceneApi] ?? 0.3 });
        };
      },
    },
  );
}

const view = { phase: 'playing' } as PlayerView;
const instant = (tl: Timeline) => {
  tl.progress(1);
  return Promise.resolve();
};

const ev = (seq: number, body: Record<string, unknown>) => ({ seq, ...body }) as GameEvent;

describe('animation builders', () => {
  it('has a builder for every engine event type', () => {
    for (const type of EVENT_TYPES) expect(BUILDERS[type], type).toBeTypeOf('function');
    expect(Object.keys(BUILDERS).sort()).toEqual([...EVENT_TYPES].sort());
  });

  it('maps events to scene calls', () => {
    const scene = stubScene();
    buildTimeline(ev(1, { type: 'AttackDeclared', attacker: 5, defender: 1 }), scene);
    buildTimeline(ev(2, { type: 'TurnStarted', player: 1, turn: 2 }), scene);
    expect(scene.calls).toEqual(['attack', 'banner']);
  });

  it('groups consecutive area damage and deaths', () => {
    const groups = groupEvents([
      ev(1, { type: 'SpellCast' }),
      ev(2, { type: 'DamageDealt' }),
      ev(3, { type: 'DamageDealt' }),
      ev(4, { type: 'MinionDied' }),
      ev(5, { type: 'MinionDied' }),
      ev(6, { type: 'SpiritChanged' }),
      ev(7, { type: 'SpiritChanged' }),
    ]);
    expect(groups.map((g) => g.length)).toEqual([1, 2, 2, 1, 1]);
  });

  it('sends the cards replaced in the mulligan back to the deck', () => {
    const scene = stubScene();
    buildTimeline(ev(1, { type: 'MulliganDone', player: 0, count: 1, replacedUids: [4] }), scene);
    expect(scene.calls).toEqual(['returnToDeck']);
  });

  it('shows the replaced cards leave before the new ones come', () => {
    const draw = (seq: number, player: number) => ev(seq, { type: 'CardDrawn', player, uid: seq });
    const done = (seq: number, player: number, count: number) =>
      ev(seq, { type: 'MulliganDone', player, count, replacedUids: [] });
    const order = (events: GameEvent[]) => groupEvents(events).flatMap((g) => g.map((e) => e.seq));
    expect(order([draw(1, 0), draw(2, 0), done(3, 0, 2)])).toEqual([3, 1, 2]);
    // Only the replacements of that player move behind it.
    expect(order([draw(1, 0), draw(2, 1), done(3, 1, 1), draw(4, 0), done(5, 0, 1)])).toEqual([
      1, 3, 2, 5, 4,
    ]);
    expect(order([draw(1, 0), done(2, 0, 0)])).toEqual([1, 2]);
  });

  it('plays the strike-back against a hero strike after the strike', () => {
    const events = [
      ev(1, { type: 'HeroPowerUsed', player: 0, powerId: 'katana_strike', target: 9 }),
      ev(2, { type: 'AttackDeclared', attacker: 1, defender: 9 }),
      ev(3, { type: 'DamageDealt', source: 1, target: 9, amount: 1, healthAfter: 2 }),
      ev(4, { type: 'DamageDealt', source: 9, target: 1, amount: 3, healthAfter: 27 }),
    ];
    const sizes = (list: GameEvent[]) => groupEvents(list).map((g) => g.length);
    expect(sizes(events)).toEqual([1, 1, 1, 1]);
    const redirect = ev(3, {
      type: 'AttackRedirected',
      attacker: 1,
      oldDefender: 8,
      newDefender: 9,
    });
    const declared = ev(2, { type: 'AttackDeclared', attacker: 1, defender: 8 });
    expect(sizes([...events.slice(0, 1), declared, redirect, ...events.slice(2)])).toEqual([
      1, 1, 1, 1, 1,
    ]);
    // Minions still hit each other at the same time.
    expect(sizes(events.slice(1))).toEqual([1, 2]);
  });

  it('a fixed event list produces the expected total duration', () => {
    const scene = stubScene();
    const events = [
      ev(1, { type: 'TurnStarted', player: 0, turn: 3 }),
      ev(2, { type: 'AttackDeclared', attacker: 5, defender: 9 }),
      ev(3, { type: 'DamageDealt', target: 9, amount: 3, healthAfter: 0 }),
      ev(4, { type: 'DamageDealt', target: 5, amount: 1, healthAfter: 1 }),
      ev(5, { type: 'MinionDied', uid: 9, position: 0 }),
    ];
    const total = groupEvents(events).reduce((sum, group) => {
      const tl = gsap.timeline({ paused: true });
      for (const e of group) tl.add(buildTimeline(e, scene), 0);
      return sum + tl.duration();
    }, 0);
    expect(total).toBeCloseTo(0.9 + 0.55 + 0.5 + 0.5);
  });
});

describe('AnimationQueue', () => {
  it('locks while playing and unlocks with the final view', async () => {
    const busy: boolean[] = [];
    const onIdle = vi.fn();
    const q = new AnimationQueue({
      scene: stubScene(),
      onBusy: (b) => busy.push(b),
      onIdle,
      getSpeed: () => 2,
      play: instant,
    });
    q.enqueue({ events: [ev(1, { type: 'TurnEnded', player: 0 })], view });
    await vi.waitFor(() => expect(onIdle).toHaveBeenCalledWith(view));
    expect(busy).toEqual([true, false]);
    expect(q.busy).toBe(false);
  });

  it('releases the lock when a builder throws', async () => {
    const scene = stubScene();
    const onError = vi.fn();
    const busy: boolean[] = [];
    const broken = new Proxy(scene, {
      get(t, p) {
        if (p === 'die')
          return () => {
            throw new Error('boom');
          };
        return Reflect.get(t, p);
      },
    });
    const q = new AnimationQueue({
      scene: broken,
      onBusy: (b) => busy.push(b),
      onIdle: () => {},
      getSpeed: () => 1,
      play: instant,
      onError,
    });
    q.enqueue({ events: [ev(1, { type: 'MinionDied', uid: 3, position: 0 })], view });
    await vi.waitFor(() => expect(busy).toEqual([true, false]));
    expect(onError).toHaveBeenCalled();
  });

  it('releases the lock when playback itself fails', async () => {
    const busy: boolean[] = [];
    const q = new AnimationQueue({
      scene: stubScene(),
      onBusy: (b) => busy.push(b),
      onIdle: () => {},
      getSpeed: () => 1,
      play: () => Promise.reject(new Error('gpu lost')),
      onError: () => {},
    });
    q.enqueue({ events: [ev(1, { type: 'TurnEnded', player: 0 })], view });
    await vi.waitFor(() => expect(busy).toEqual([true, false]));
  });

  it('skip jumps to the end and shows the last view', async () => {
    const onIdle = vi.fn();
    let release: () => void = () => {};
    const q = new AnimationQueue({
      scene: stubScene(),
      onBusy: () => {},
      onIdle,
      getSpeed: () => 1,
      play: () => new Promise<void>((r) => (release = r)),
    });
    const last = { phase: 'over' } as PlayerView;
    q.enqueue({ events: [ev(1, { type: 'TurnEnded', player: 0 })], view });
    q.enqueue({ events: [ev(2, { type: 'TurnEnded', player: 1 })], view: last });
    q.skip();
    release();
    await vi.waitFor(() => expect(onIdle).toHaveBeenCalledWith(last));
    expect(q.busy).toBe(false);
  });

  it('applies the speed setting as time scale', async () => {
    const scales: number[] = [];
    const q = new AnimationQueue({
      scene: stubScene(),
      onBusy: () => {},
      onIdle: () => {},
      getSpeed: () => 1.5,
      play: (tl) => {
        scales.push(tl.timeScale());
        return instant(tl);
      },
    });
    q.enqueue({ events: [ev(1, { type: 'TurnEnded', player: 0 })], view });
    await vi.waitFor(() => expect(scales).toEqual([1.5]));
  });

  it('tells which events have been shown: after they played, or all at once on a skip', async () => {
    const shown: number[] = [];
    let release: () => void = () => {};
    const q = new AnimationQueue({
      scene: stubScene(),
      onBusy: () => {},
      onIdle: () => {},
      getSpeed: () => 1,
      play: () => new Promise<void>((r) => (release = r)),
      onShown: (seq) => shown.push(seq),
    });
    q.enqueue({
      events: [
        ev(1, { type: 'TurnEnded', player: 0 }),
        ev(2, { type: 'TurnStarted', player: 1, turn: 2 }),
        ev(3, { type: 'SpiritChanged', player: 1, current: 1, max: 1 }),
      ],
      view,
    });
    q.enqueue({ events: [ev(4, { type: 'TurnEnded', player: 1 })], view });
    expect(shown).toEqual([]);
    release();
    await vi.waitFor(() => expect(shown).toEqual([1]));
    q.skip();
    release();
    await vi.waitFor(() => expect(shown.at(-1)).toBe(4));
    expect(shown).toEqual([1, 2, 3, 4]);
  });

  it('reports each event for sounds, but not while skipping', async () => {
    const started: string[] = [];
    const onIdle = vi.fn();
    const q = new AnimationQueue({
      scene: stubScene(),
      onBusy: () => {},
      onIdle,
      getSpeed: () => 1,
      play: instant,
      onEventImpact: (e) => started.push(e.type),
    });
    q.enqueue({
      events: [
        ev(1, { type: 'TurnEnded', player: 0 }),
        ev(2, { type: 'TurnStarted', player: 1, turn: 2 }),
      ],
      view,
    });
    await vi.waitFor(() => expect(onIdle).toHaveBeenCalledTimes(1));
    expect(started).toEqual(['TurnEnded', 'TurnStarted']);

    started.length = 0;
    let release: () => void = () => {};
    const slow = new AnimationQueue({
      scene: stubScene(),
      onBusy: () => {},
      onIdle,
      getSpeed: () => 1,
      play: (tl) => new Promise<void>((r) => (release = () => (tl.progress(1), r()))),
      onEventImpact: (e) => started.push(e.type),
    });
    slow.enqueue({ events: [ev(3, { type: 'TurnEnded', player: 1 })], view });
    slow.skip();
    release();
    await vi.waitFor(() => expect(onIdle).toHaveBeenCalledTimes(2));
    expect(started).toEqual([]);
  });

  it('reports an event at the impact label of its animation', async () => {
    const scene = stubScene();
    const summon = () => gsap.timeline().to({}, { duration: 0.4 }).addLabel('impact', 0.22);
    const onImpact = vi.fn();
    const onIdle = vi.fn();
    const q = new AnimationQueue({
      scene: new Proxy(scene, {
        get: (t, prop: string) => (prop === 'summon' ? summon : t[prop as keyof typeof t]),
      }),
      onBusy: () => {},
      onIdle,
      getSpeed: () => 1,
      onEventImpact: onImpact,
      play: (tl) => {
        tl.time(0.2);
        expect(onImpact).not.toHaveBeenCalled();
        tl.time(0.23);
        expect(onImpact).toHaveBeenCalledTimes(1);
        return Promise.resolve();
      },
    });
    q.enqueue({
      events: [ev(1, { type: 'MinionSummoned', player: 0, uid: 5, cardId: 'raider', position: 0 })],
      view,
    });
    await vi.waitFor(() => expect(onIdle).toHaveBeenCalled());
    expect(onImpact).toHaveBeenCalledTimes(1);
  });
});

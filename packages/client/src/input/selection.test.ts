import type { Action } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { computeHighlights, onlyEndTurnLeft, resolveClick } from './selection.ts';

const P = 0 as const;
const legal: Action[] = [
  // Minion with no target, two positions.
  { type: 'PlayCard', player: P, uid: 10, position: 0 },
  { type: 'PlayCard', player: P, uid: 10, position: 1 },
  // Minion with a targeted Kiai.
  { type: 'PlayCard', player: P, uid: 11, position: 0, target: 1 },
  { type: 'PlayCard', player: P, uid: 11, position: 0, target: 50 },
  { type: 'PlayCard', player: P, uid: 11, position: 1, target: 1 },
  { type: 'PlayCard', player: P, uid: 11, position: 1, target: 50 },
  // Targeted spell and untargeted spell.
  { type: 'PlayCard', player: P, uid: 12, target: 50 },
  { type: 'PlayCard', player: P, uid: 13 },
  { type: 'Attack', player: P, attacker: 20, defender: 1 },
  { type: 'Attack', player: P, attacker: 20, defender: 50 },
  { type: 'HeroPower', player: P, target: 1 },
  { type: 'EndTurn', player: P },
  { type: 'Concede', player: P },
];

describe('computeHighlights', () => {
  it('marks playable cards, attackers, hero power and end turn', () => {
    const h = computeHighlights(legal, null);
    expect([...h.playable]).toEqual([10, 11, 12, 13]);
    expect([...h.attackers]).toEqual([20]);
    expect(h.heroPowerUsable).toBe(true);
    expect(h.canEndTurn).toBe(true);
  });

  it('knows when only ending the turn is left', () => {
    const only = (list: Action[]) => onlyEndTurnLeft(computeHighlights(list, null));
    const rest = legal.filter((a) => a.type === 'EndTurn' || a.type === 'Concede');
    expect(only(rest)).toBe(true);
    for (const type of ['PlayCard', 'Attack', 'HeroPower'] as const) {
      expect(only([...rest, ...legal.filter((a) => a.type === type)])).toBe(false);
    }
    expect(only([])).toBe(false);
  });

  it('shows positions for a selected minion, then targets once placed', () => {
    expect(computeHighlights(legal, { kind: 'card', uid: 11 }).positions).toEqual([0, 1]);
    expect([...computeHighlights(legal, { kind: 'card', uid: 11, position: 1 }).targets]).toEqual([
      1, 50,
    ]);
  });

  it('shows targets for spells, attackers and the hero power', () => {
    expect([...computeHighlights(legal, { kind: 'card', uid: 12 }).targets]).toEqual([50]);
    expect(computeHighlights(legal, { kind: 'card', uid: 13 }).playZone).toBe(true);
    expect([...computeHighlights(legal, { kind: 'attacker', uid: 20 }).targets]).toEqual([1, 50]);
    expect([...computeHighlights(legal, { kind: 'heroPower' }).targets]).toEqual([1]);
  });

  it('highlights nothing when there are no legal actions', () => {
    const h = computeHighlights([], null);
    expect(h.playable.size + h.attackers.size).toBe(0);
    expect(h.canEndTurn).toBe(false);
  });
});

describe('resolveClick', () => {
  it('plays an untargeted minion at the clicked slot', () => {
    let r = resolveClick(legal, null, { kind: 'hand', uid: 10 });
    r = resolveClick(legal, r.selection, { kind: 'slot', position: 1 });
    expect(r.action).toEqual({ type: 'PlayCard', player: P, uid: 10, position: 1 });
    expect(r.selection).toBeNull();
  });

  it('plays a Kiai minion: slot, then target', () => {
    let r = resolveClick(legal, null, { kind: 'hand', uid: 11 });
    r = resolveClick(legal, r.selection, { kind: 'slot', position: 0 });
    expect(r.action).toBeUndefined();
    r = resolveClick(legal, r.selection, { kind: 'character', uid: 50 });
    expect(r.action).toEqual({ type: 'PlayCard', player: P, uid: 11, position: 0, target: 50 });
  });

  it('casts spells on a target or on the play zone', () => {
    const t = resolveClick(legal, { kind: 'card', uid: 12 }, { kind: 'character', uid: 50 });
    expect(t.action).toEqual({ type: 'PlayCard', player: P, uid: 12, target: 50 });
    const u = resolveClick(legal, { kind: 'card', uid: 13 }, { kind: 'playZone' });
    expect(u.action).toEqual({ type: 'PlayCard', player: P, uid: 13 });
  });

  it('attacks and uses the hero power', () => {
    let r = resolveClick(legal, null, { kind: 'character', uid: 20 });
    expect(r.selection).toEqual({ kind: 'attacker', uid: 20 });
    r = resolveClick(legal, r.selection, { kind: 'character', uid: 50 });
    expect(r.action).toEqual({ type: 'Attack', player: P, attacker: 20, defender: 50 });
    r = resolveClick(legal, null, { kind: 'heroPower' });
    r = resolveClick(legal, r.selection, { kind: 'character', uid: 1 });
    expect(r.action).toEqual({ type: 'HeroPower', player: P, target: 1 });
  });

  it('ignores invalid clicks and supports cancel and toggling', () => {
    expect(resolveClick(legal, { kind: 'card', uid: 12 }, { kind: 'character', uid: 1 })).toEqual({
      selection: { kind: 'card', uid: 12 },
    });
    expect(resolveClick(legal, { kind: 'card', uid: 12 }, { kind: 'cancel' }).selection).toBeNull();
    expect(
      resolveClick(legal, { kind: 'card', uid: 12 }, { kind: 'hand', uid: 12 }).selection,
    ).toBeNull();
    expect(resolveClick(legal, null, { kind: 'hand', uid: 99 }).selection).toBeNull();
    expect(resolveClick([], null, { kind: 'heroPower' }).selection).toBeNull();
    expect(
      resolveClick(legal, { kind: 'attacker', uid: 20 }, { kind: 'character', uid: 20 }).selection,
    ).toBeNull();
  });
});

describe('class actions', () => {
  const cls: Action[] = [
    // Duel: two possible enemies, or no duel.
    { type: 'PlayCard', player: P, uid: 30, position: 0 },
    { type: 'PlayCard', player: P, uid: 30, position: 0, target: 50 },
    { type: 'PlayCard', player: P, uid: 30, position: 0, target: 51 },
    // Challenge: friendly minion, then enemy minion.
    { type: 'PlayCard', player: P, uid: 31, target: 20, target2: 50 },
    { type: 'PlayCard', player: P, uid: 31, target: 21, target2: 51 },
    // Long Shot needs no target.
    { type: 'HeroPower', player: P },
  ];

  it('places a Duel minion first, then duels or skips', () => {
    const r = resolveClick(cls, { kind: 'card', uid: 30 }, { kind: 'slot', position: 0 });
    expect(r.action).toBeUndefined();
    const h = computeHighlights(cls, r.selection);
    expect([...h.targets]).toEqual([50, 51]);
    expect(h.playZone).toBe(true);
    expect(h.hint).toContain('skip');
    expect(resolveClick(cls, r.selection, { kind: 'character', uid: 51 }).action).toEqual(cls[2]);
    expect(resolveClick(cls, r.selection, { kind: 'playZone' }).action).toEqual(cls[0]);
  });

  it('asks for both targets of a two-target spell', () => {
    const r = resolveClick(cls, { kind: 'card', uid: 31 }, { kind: 'character', uid: 21 });
    expect(r.action).toBeUndefined();
    expect([...computeHighlights(cls, r.selection).targets]).toEqual([51]);
    // Not a legal pair: the selection stays.
    const bad = resolveClick(cls, r.selection, { kind: 'character', uid: 50 });
    expect(bad).toEqual({ selection: r.selection });
    expect(resolveClick(cls, r.selection, { kind: 'character', uid: 51 }).action).toEqual(cls[4]);
  });

  it('uses an untargeted hero power at once', () => {
    expect(resolveClick(cls, null, { kind: 'heroPower' }).action).toEqual(cls[5]);
  });
});

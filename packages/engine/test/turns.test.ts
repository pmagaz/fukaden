import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/apply-action.ts';
import { DRAW_TURN, MAX_HAND_SIZE } from '../src/constants.ts';
import type { GameState } from '../src/types.ts';
import { act, blank, emptyDeck, get, hero, put, started, types } from './helpers.ts';

const endTurn = (s: GameState) => act(s, { type: 'EndTurn', player: s.activePlayer });

describe('turn loop (rules §4)', () => {
  it('grows energy by 1 per turn up to 10 and refills it', () => {
    let s = started(1);
    const seen: number[] = [];
    for (let i = 0; i < 24; i++) {
      if (s.activePlayer === 0) seen.push(s.players[0].maxEnergy);
      s.players[0].energy = 0;
      s = endTurn(s).state;
      if (s.phase === 'over') break;
    }
    expect(seen.slice(0, 12)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 10]);
    if (s.activePlayer === 0) expect(s.players[0].energy).toBe(s.players[0].maxEnergy);
  });

  it('draws a card at the start of each turn', () => {
    const s = started(1);
    const before = s.players[1].hand.length;
    const r = endTurn(s);
    expect(r.state.players[1].hand.length).toBe(before + 1);
    expect(types(r.events)).toEqual(['TurnEnded', 'TurnStarted', 'EnergyChanged', 'CardDrawn']);
  });

  it('applies fatigue 1, 2, 3 with an empty deck', () => {
    let s = blank();
    emptyDeck(s, 1);
    const damage: number[] = [];
    for (let i = 0; i < 3; i++) {
      const r = endTurn(s);
      const f = r.events.find((e) => e.type === 'FatigueDamage');
      damage.push(f && f.type === 'FatigueDamage' ? f.amount : 0);
      s = endTurn(r.state).state;
    }
    expect(damage).toEqual([1, 2, 3]);
    expect(hero(s, 1).health).toBe(30 - 6);
  });

  it('burns the drawn card when the hand has 10 cards', () => {
    const s = blank();
    for (let i = 0; i < MAX_HAND_SIZE; i++) put(s, 1, 'recruit');
    const top = s.players[1].deck[0] as number;
    const r = endTurn(s);
    expect(r.state.players[1].hand).toHaveLength(MAX_HAND_SIZE);
    expect(get(r.state, top).zone).toBe('graveyard');
    expect(r.events.find((e) => e.type === 'CardBurned')).toMatchObject({ uid: top });
  });

  it('fatigue can end the game', () => {
    const s = blank();
    emptyDeck(s, 1);
    hero(s, 1).health = 1;
    const r = endTurn(s);
    expect(r.state.phase).toBe('over');
    expect(r.state.result).toEqual({ status: 'win', winner: 0 });
  });

  it('ends in a draw at the start of turn 90', () => {
    const s = blank();
    s.turn = DRAW_TURN - 1;
    const r = endTurn(s);
    expect(r.state.result).toEqual({ status: 'draw' });
    expect(types(r.events)).toEqual(['TurnEnded', 'GameOver']);
  });

  it('clears summoning sickness and attack counts at the start of the owner turn', () => {
    let s = blank();
    const m = put(s, 0, 'raider', 'board', { ready: false });
    m.attacksThisTurn = 1;
    s = endTurn(endTurn(s).state).state;
    expect(get(s, m.uid).summoningSick).toBe(false);
    expect(get(s, m.uid).attacksThisTurn).toBe(0);
  });

  it('makes the hero power available again', () => {
    let s = blank();
    s.players[0].heroPowerUsed = true;
    s = endTurn(endTurn(s).state).state;
    expect(s.players[0].heroPowerUsed).toBe(false);
  });

  it('resolves start and end of turn triggers in play order', () => {
    const s = blank();
    put(s, 0, 'test_dusk_burner', 'board');
    put(s, 1, 'test_dawn_healer', 'board');
    hero(s, 1).health = 20;
    const r = endTurn(s);
    // Dusk Burner hits the enemy hero and minion; then Dawn Healer heals its hero at turn start.
    expect(types(r.events).slice(0, 3)).toEqual(['DamageDealt', 'DamageDealt', 'TurnEnded']);
    expect(hero(r.state, 1).health).toBe(19 + 2);
    expect(r.events.some((e) => e.type === 'Healed')).toBe(true);
  });

  it('rejects actions from the inactive player', () => {
    const s = started(1);
    const r = applyAction(s, { type: 'EndTurn', player: 1 });
    expect(r.ok).toBe(false);
  });
});

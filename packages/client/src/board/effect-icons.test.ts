import type { CardDefinition, Entity } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { gameData } from '../game-data.ts';
import { cardIcons, minionIcons } from './effect-icons.ts';

const card = (id: string) => gameData.db[id] as CardDefinition;
const entity = (id: string, over: Partial<Entity> = {}) =>
  ({ keywords: [...card(id).keywords], frozen: false, silenced: false, ...over }) as Entity;

describe('effect icons', () => {
  it('gives every keyword and trigger on a card an icon', () => {
    for (const c of gameData.cards) {
      const icons: string[] = cardIcons(c);
      for (const k of c.keywords) expect(icons).toContain(k);
      for (const e of c.effects) if (e.trigger !== 'on_cast') expect(icons).toContain(e.trigger);
    }
    expect(cardIcons(card('champion'))).toEqual(['taunt', 'divine_shield']);
    expect(cardIcons(card('raider'))).toEqual([]);
  });

  it('follows the state of a minion on the board', () => {
    expect(minionIcons(entity('martyr'), card('martyr'))).toEqual(['deathrattle']);
    expect(minionIcons(entity('spark_caller'), card('spark_caller'))).toEqual([]);
    expect(minionIcons(entity('champion', { keywords: ['taunt'] }), card('champion'))).toEqual([
      'taunt',
    ]);
    expect(minionIcons(entity('martyr', { silenced: true, frozen: true }), card('martyr'))).toEqual(
      ['frozen', 'silenced'],
    );
  });
});

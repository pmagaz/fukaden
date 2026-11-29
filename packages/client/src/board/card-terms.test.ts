import type { CardDefinition } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { gameData } from '../game-data.ts';
import { TERMS, termsInText, tooltipPlace } from './card-terms.ts';
import { ICON_NAMES } from './effect-icons.ts';
import { keywordsIn } from './keyword-markup.ts';

describe('card terms', () => {
  it('explains every icon', () => {
    for (const icon of ICON_NAMES) expect(TERMS[icon].text).not.toBe('');
  });

  it('explains every keyword named on a card or a hero power', () => {
    const texts = [
      ...gameData.cards.map((c: CardDefinition) => c.text),
      ...Object.values(gameData.powerDb).map((p) => p.text),
    ];
    for (const text of texts) expect(termsInText(text)).toHaveLength(keywordsIn(text).length);
  });

  it('finds terms in reading order, each once', () => {
    expect(termsInText('Duel. Victory: Draw a card.')).toEqual(['duel', 'victory']);
    expect(termsInText('Guard. Guard')).toEqual(['guard']);
    expect(termsInText('Draw 2 cards.')).toEqual([]);
  });

  it('places the tooltip beside its card and inside the board', () => {
    const area = { w: 1920, h: 1080 };
    const left = tooltipPlace({ x: 300, y: 500, w: 120 }, 300, 120, area);
    const right = tooltipPlace({ x: 1600, y: 500, w: 120 }, 300, 120, area);
    expect(left).toEqual({ x: 528, y: 500 });
    expect(right).toEqual({ x: 1372, y: 500 });
    const low = tooltipPlace({ x: 960, y: 1070, w: 120 }, 300, 200, area);
    expect(low.y + 100).toBeLessThanOrEqual(1080);
  });
});

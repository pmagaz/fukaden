import { describe, expect, it } from 'vitest';
import { gameData } from '../game-data.ts';
import { cardTop, topEdge, topPattern } from './patterns.ts';

const BOX = { x: -71, y: -101, w: 142, h: 34 };

describe('card tops', () => {
  const kinds = new Map(gameData.cards.map((c) => [JSON.stringify(cardTop(c)), cardTop(c)]));

  it('are different for every kind of card', () => {
    const tops = [...kinds.values()].map((k) => JSON.stringify(topPattern(k, BOX)));
    expect(tops.length).toBeGreaterThanOrEqual(9);
    expect(new Set(tops).size).toBe(tops.length);
  });

  it('stay inside the band', () => {
    for (const k of kinds.values()) {
      const p = topPattern(k, BOX);
      expect(p.lines.length + p.shapes.length).toBeGreaterThan(0);
      for (const points of [...p.lines, ...p.shapes]) {
        points.forEach((v, i) => {
          const [min, size] = i % 2 === 0 ? [BOX.x, BOX.w] : [BOX.y, BOX.h];
          expect(v).toBeGreaterThanOrEqual(min - 0.01);
          expect(v).toBeLessThanOrEqual(min + size + 0.01);
        });
      }
    }
  });

  it('tell minions, spells and Traps apart by their edge', () => {
    const edges = (['minion', 'spell', 'trap'] as const).map((t) => topEdge(t, BOX).join());
    expect(new Set(edges).size).toBe(3);
  });
});

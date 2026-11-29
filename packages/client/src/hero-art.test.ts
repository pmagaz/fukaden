import { CLASS_IDS } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { HERO_CROP, heroArtUrl } from './hero-art.ts';

describe('hero portraits', () => {
  it.each(CLASS_IDS)('%s has a portrait of its own', (cls) => {
    expect(heroArtUrl(cls)).toContain(cls);
  });

  it('has none without a class', () => {
    expect(heroArtUrl(null)).toBeNull();
  });

  it.each(CLASS_IDS)('the crop of %s stays inside a 3:4 picture', (cls) => {
    const { x, y, r } = HERO_CROP[cls];
    expect(x - r).toBeGreaterThanOrEqual(0);
    expect(x + r).toBeLessThanOrEqual(1);
    expect(y - r).toBeGreaterThanOrEqual(0);
    expect(y + r).toBeLessThanOrEqual(4 / 3);
  });
});

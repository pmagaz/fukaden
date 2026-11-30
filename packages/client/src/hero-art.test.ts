import { CLASS_IDS } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { gameData } from './game-data.ts';
import {
  HERO_CROP,
  heroArtUrl,
  PANEL_FRAME,
  panelPlace,
  POWER_CROP,
  powerArtUrl,
  powerClass,
} from './hero-art.ts';

describe('hero and hero power pictures', () => {
  it.each(CLASS_IDS)('%s has a portrait and a hero power picture', (cls) => {
    expect(heroArtUrl(cls)).toContain(cls);
    expect(powerArtUrl(cls)).toContain(cls);
    expect(powerArtUrl(cls)).not.toBe(heroArtUrl(cls));
  });

  it('has none without a class', () => {
    expect(heroArtUrl(null)).toBeNull();
    expect(powerArtUrl(null)).toBeNull();
  });

  it('knows the class of every hero power', () => {
    for (const c of gameData.classes) expect(powerClass(c.heroPower)).toBe(c.id);
    expect(powerClass('jab')).toBeNull();
  });

  it.each(CLASS_IDS)('the crops of %s stay inside a 3:4 picture', (cls) => {
    for (const { x, y, r } of [HERO_CROP[cls], POWER_CROP[cls]]) {
      expect(x - r).toBeGreaterThanOrEqual(0);
      expect(x + r).toBeLessThanOrEqual(1);
      expect(y - r).toBeGreaterThanOrEqual(0);
      expect(y + r).toBeLessThanOrEqual(4 / 3);
    }
  });

  it('the class screen leaves the same space above every head', () => {
    const space = (cls: (typeof CLASS_IDS)[number]) =>
      panelPlace(cls).top + PANEL_FRAME[cls].headTop * panelPlace(cls).width;
    for (const cls of CLASS_IDS) expect(space(cls)).toBeCloseTo(space('archer'));
  });

  it.each(CLASS_IDS)('the portrait of %s fills its frame on the class screen', (cls) => {
    const { width, left, top } = panelPlace(cls);
    expect(left).toBeLessThanOrEqual(0);
    expect(left + width).toBeGreaterThanOrEqual(1);
    expect(top).toBeLessThanOrEqual(0);
    // The tallest frame is 1.2 times as high as wide.
    expect(top + (width * 4) / 3).toBeGreaterThanOrEqual(1.2);
  });
});

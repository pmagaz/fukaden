import { BOSS_IDS, CLASS_IDS } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { bossFolder, gameData, isBoss } from './game-data.ts';
import {
  FACES,
  heroArtUrl,
  heroCrop,
  panelPlace,
  POWER_CROP,
  powerArtUrl,
  powerOwner,
} from './hero-art.ts';

const HERO_IDS = [...CLASS_IDS, ...BOSS_IDS];

describe('hero and hero power pictures', () => {
  it.each(HERO_IDS)('%s has a portrait and a hero power picture', (cls) => {
    const folder = isBoss(cls) ? bossFolder(cls) : cls;
    expect(heroArtUrl(cls)).toContain(folder);
    expect(powerArtUrl(cls)).toContain(folder);
    expect(powerArtUrl(cls)).not.toBe(heroArtUrl(cls));
  });

  it('has none without a class', () => {
    expect(heroArtUrl(null)).toBeNull();
    expect(powerArtUrl(null)).toBeNull();
  });

  it('knows the owner of every hero power', () => {
    for (const c of gameData.classes) expect(powerOwner(c.heroPower)).toBe(c.id);
    for (const b of gameData.bosses) expect(powerOwner(b.heroPower)).toBe(b.id);
    expect(powerOwner('jab')).toBeNull();
  });

  it.each(HERO_IDS)('the crops of %s stay inside a 3:4 picture', (cls) => {
    for (const { x, y, r } of [heroCrop(cls), POWER_CROP[cls]]) {
      expect(x - r).toBeGreaterThanOrEqual(0);
      expect(x + r).toBeLessThanOrEqual(1);
      expect(y - r).toBeGreaterThanOrEqual(0);
      expect(y + r).toBeLessThanOrEqual(4 / 3);
    }
  });

  it('shows all faces equally large and high', () => {
    for (const cls of HERO_IDS) {
      const { eyes, zoom } = FACES[cls];
      const { y, r } = heroCrop(cls);
      expect(r * zoom).toBeCloseTo(heroCrop('archer').r);
      expect((y - eyes) / r).toBeCloseTo(0.1);
      const { top, width } = panelPlace(cls);
      expect(top + eyes * width).toBeCloseTo(0.415);
    }
  });

  it.each(HERO_IDS)('the portrait of %s fills its frame on the class screen', (cls) => {
    const { width, left, top } = panelPlace(cls);
    expect(left).toBeLessThanOrEqual(0);
    expect(left + width).toBeGreaterThanOrEqual(1);
    expect(top).toBeLessThanOrEqual(0);
    // The tallest frame is 1.2 times as high as wide.
    expect(top + (width * 4) / 3).toBeGreaterThanOrEqual(1.2);
  });
});

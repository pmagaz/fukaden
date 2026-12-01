import { describe, expect, it } from 'vitest';
import { CARD_ART_FILES, cardArtCrop, cardArtFile, cardArtUrl, matchArtUrls } from './card-art.ts';
import { gameData } from './game-data.ts';

const cards = Object.values(gameData.db);

describe('card pictures', () => {
  it('lie in the folder of a card and have its name', () => {
    const known = new Set(cards.map(cardArtFile));
    expect(known.size).toBe(cards.length);
    expect(CARD_ART_FILES.length).toBeGreaterThan(0);
    expect(CARD_ART_FILES.filter((file) => !known.has(file))).toEqual([]);
  });

  it('are there for every Ninja card', () => {
    const missing = cards.filter((c) => c.class === 'ninja' && cardArtUrl(c) === null);
    expect(missing.map((c) => c.id)).toEqual([]);
  });

  it('are found by card', () => {
    const card = gameData.db['kunai_runner'];
    expect(card && cardArtUrl(card)).toContain('kunai-runner');
  });

  it('are loaded for the classes of the match only', () => {
    expect(matchArtUrls(['ninja', 'archer'])).toContainEqual(
      expect.stringContaining('kunai-runner'),
    );
    expect(matchArtUrls([null], ['witch'])).not.toContainEqual(expect.stringContaining('/hakuro/'));
    expect(matchArtUrls([null])).not.toContainEqual(expect.stringContaining('/ninja/'));
  });

  it.each([
    { w: 150, h: 108 },
    { w: 124, h: 150 },
  ])('are cropped to the shape of the box, inside the picture', (box) => {
    const picture = { width: 768, height: 1029 };
    for (const card of cards) {
      const { x, y, w, h } = cardArtCrop(card, box, picture);
      expect(h / w).toBeCloseTo(box.h / box.w);
      expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(1 + 1e-9);
      expect(y + h).toBeLessThanOrEqual(picture.height / picture.width + 1e-9);
    }
  });
});

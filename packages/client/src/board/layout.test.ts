import { describe, expect, it } from 'vitest';
import { DESIGN_HEIGHT, DESIGN_WIDTH, fitDesignArea } from './layout.ts';

describe('fitDesignArea', () => {
  it('fills an exact 16:9 viewport', () => {
    expect(fitDesignArea(DESIGN_WIDTH / 2, DESIGN_HEIGHT / 2)).toEqual({ scale: 0.5, x: 0, y: 0 });
  });

  it('letterboxes a wide viewport horizontally', () => {
    const fit = fitDesignArea(2400, 1080);
    expect(fit.scale).toBe(1);
    expect(fit.x).toBe(240);
    expect(fit.y).toBe(0);
  });

  it('letterboxes a tall viewport vertically', () => {
    const fit = fitDesignArea(960, 1080);
    expect(fit.scale).toBe(0.5);
    expect(fit.x).toBe(0);
    expect(fit.y).toBe(270);
  });
});

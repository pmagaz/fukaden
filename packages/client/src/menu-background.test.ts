import { describe, expect, it } from 'vitest';
import { MENU_BACKGROUNDS, applyMenuBackground } from './menu-background.ts';

describe('applyMenuBackground', () => {
  it('can pick each picture and sets it on the page', () => {
    const picked = [0, 0.99].map((r) => applyMenuBackground(document, () => r));
    expect(picked).toEqual(MENU_BACKGROUNDS);
    expect(document.documentElement.style.getPropertyValue('--menu-background')).toBe(
      `url('${MENU_BACKGROUNDS[1]}')`,
    );
  });
});

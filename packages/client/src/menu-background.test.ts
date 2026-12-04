import { describe, expect, it } from 'vitest';
import { MENU_BACKGROUNDS, applyMenuBackground } from './menu-background.ts';
import { menuAssets } from './preload/screen-assets.ts';

describe('applyMenuBackground', () => {
  it('can pick each picture and sets it on the page', () => {
    const picked = [0, 0.99].map((r) => applyMenuBackground(document, () => r));
    expect(picked).toEqual(MENU_BACKGROUNDS);
    expect(document.documentElement.style.getPropertyValue('--menu-background')).toBe(
      `url('${MENU_BACKGROUNDS[1]}')`,
    );
  });

  it('has the menu preload the picture it picked', () => {
    const picked = applyMenuBackground(document, () => 0.99);
    expect(menuAssets()).toContainEqual({ url: picked });
  });
});

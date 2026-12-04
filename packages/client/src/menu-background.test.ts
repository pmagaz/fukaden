import { describe, expect, it } from 'vitest';
import { MENU_BACKGROUNDS, applyMenuBackground } from './menu-background.ts';
import { menuAssets } from './preload/screen-assets.ts';

describe('applyMenuBackground', () => {
  it('gives the main menu either picture and the other screens the other one', () => {
    const [a, b] = MENU_BACKGROUNDS;
    expect(applyMenuBackground(document, () => 0)).toEqual({ main: a, other: b });
    expect(applyMenuBackground(document, () => 0.99)).toEqual({ main: b, other: a });
    expect(document.documentElement.style.getPropertyValue('--menu-background')).toBe(
      `url('${b}')`,
    );
  });

  it('has the menu preload both pictures', () => {
    for (const url of MENU_BACKGROUNDS) expect(menuAssets()).toContainEqual({ url });
  });
});

import menuAUrl from '../../../assets/webp/backgrounds/menu.webp?url';
import menuBUrl from '../../../assets/webp/backgrounds/menu-b.webp?url';

/** Pictures behind the screens before the game. Made by `pnpm images backgrounds`. */
export const MENU_BACKGROUNDS = [menuAUrl, menuBUrl];

let chosen = menuAUrl;

/** The picture this visit shows, for the preloader. */
export const menuBackgroundUrl = (): string => chosen;

/** Picks one of the pictures for this visit; `.menu` shows it through `--menu-background`. */
export function applyMenuBackground(doc: Document, random = Math.random): string {
  chosen = MENU_BACKGROUNDS[Math.floor(random() * MENU_BACKGROUNDS.length)] ?? menuAUrl;
  doc.documentElement.style.setProperty('--menu-background', `url('${chosen}')`);
  return chosen;
}

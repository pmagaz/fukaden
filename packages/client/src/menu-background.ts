import menuAUrl from '../../../assets/webp/backgrounds/menu.webp?url';
import menuBUrl from '../../../assets/webp/backgrounds/menu-b.webp?url';

/** Pictures behind the screens before the game. Made by `pnpm images backgrounds`. */
export const MENU_BACKGROUNDS = [menuAUrl, menuBUrl];

/** The main menu's picture, and the one the other menu screens fade to. */
export interface MenuBackgrounds {
  main: string;
  other: string;
}

let chosen: MenuBackgrounds = { main: menuAUrl, other: menuBUrl };

/** This visit's pictures (MenuBackdrop shows them, the preloader loads them). */
export const menuBackgrounds = (): MenuBackgrounds => chosen;

/**
 * Picks which picture the main menu shows this visit; the other screens get the other one. The
 * loading screen before the menu shows it too, through `--menu-background`.
 */
export function applyMenuBackground(doc: Document, random = Math.random): MenuBackgrounds {
  const i = Math.floor(random() * MENU_BACKGROUNDS.length) % MENU_BACKGROUNDS.length;
  const main = MENU_BACKGROUNDS[i] ?? menuAUrl;
  const other = MENU_BACKGROUNDS[(i + 1) % MENU_BACKGROUNDS.length] ?? main;
  chosen = { main, other };
  doc.documentElement.style.setProperty('--menu-background', `url('${main}')`);
  return chosen;
}

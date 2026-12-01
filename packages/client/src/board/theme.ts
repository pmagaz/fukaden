import type { CardDefinition, CardType } from '@card-game/engine';
import type { HeroId } from '../game-data.ts';
import { PALETTE } from './palette.ts';

/**
 * What each colour is for. Only names from the palette here, never values (`palette.ts`). Original
 * flat shapes (00-vision-and-scope.md, legal guardrail).
 */
const P = PALETTE;

export const COLORS = {
  background: P.ground,
  table: P.straw,
  /** Multiplied over the painted table, so the cards stand out. */
  tableTint: P.dusk,
  tableShade: P.strawDark,
  tableStraw: P.strawLight,
  tableTie: P.strawPale,
  /** Cloth edges of the mat. */
  tableEdge: P.cloth,
  tableStitch: P.clothLight,
  /** Petals between the two sides. */
  petal: P.petal,
  petalLight: P.petalLight,
  zone: P.paper,
  laneEdge: P.edge,
  panel: P.charcoal,
  paper: P.paper,
  ink: P.ink,
  inkMuted: P.slateDark,
  text: P.paper,
  muted: P.mist,
  white: P.white,
  black: P.black,

  cardBack: P.navy,

  attack: P.slate,
  health: P.red,
  splash: P.redDark,
  damaged: P.red,
  buffed: P.greenDark,
  /** The same two on dark grounds (heroes). */
  damagedOnDark: P.coral,

  playable: P.goldLeaf,
  /** Cards of the player in the list of cards played. */
  mine: P.sky,
  target: P.gold,
  selected: P.paper,
  lethal: P.redBright,
  /** Multiplied over characters that are not valid targets. */
  dimmed: P.ash,
  untinted: P.white,

  guard: P.mist,
  shield: P.gold,
  frozen: P.ice,
  trapFrame: P.night,
  trapEdge: P.paper,

  heroPlayer: P.indigo,
  heroOpponent: P.slateDark,
  heroPower: P.indigo,
  error: P.redDeep,
  spiritFull: P.paper,
  spiritEmpty: P.strawDark,
  button: P.indigo,
  buttonEdge: P.mist,
  buttonText: P.paper,
  buttonDisabled: P.ground,

  blade: P.blade,
  bladeTrail: P.redBright,
  steel: P.steel,
  wood: P.wood,
  bloodDark: P.redDeep,
  blood: P.red,
  bloodBright: P.redBright,
  endTurnReady: P.gold,
  timeLow: P.redBright,
  spark: P.gold,
  starBurst: P.goldPale,
  dust: P.dust,
  fire: P.redBright,
  heal: P.green,
  poison: P.poison,
  smoke: P.smoke,
  sand: P.strawPale,
  foxFire: P.ice,
  curse: P.plumLight,
  light: P.goldPale,
} as const;

/** Colour family per class and boss; traps and spells are a shade apart from minions. */
const FRAMES = {
  neutral: { minion: P.slate, spell: P.slateLight, trap: P.slateDark },
  ninja: { minion: P.navy, spell: P.indigo, trap: P.night },
  ronin: { minion: P.redDark, spell: P.red, trap: P.redDeep },
  archer: { minion: P.azure, spell: P.cornflower, trap: P.blue },
  old_fox: { minion: P.fox, spell: P.foxLight, trap: P.foxDark },
  mountain: { minion: P.bronze, spell: P.bronzeLight, trap: P.bronze },
  witch: { minion: P.plum, spell: P.plumLight, trap: P.plum },
} as const;

const PAPERS = {
  neutral: P.paper,
  ninja: P.paperBlue,
  ronin: P.paperRose,
  archer: P.paperSky,
  old_fox: P.paperAmber,
  mountain: P.paperStone,
  witch: P.paperViolet,
} as const;

/** Band colour of a class and type. No class = neutral. */
export function bandColor(top: { cls: HeroId | null; type: CardType }): number {
  return FRAMES[top.cls ?? 'neutral'][top.type];
}

/** Band colour of a card or minion. */
export function frameColor(card: CardDefinition): number {
  return FRAMES[card.boss ?? card.class ?? 'neutral'][card.type];
}

/** Paper a card or minion is printed on: cream with a hint of its class. */
export function paperColor(card: CardDefinition): number {
  return PAPERS[card.boss ?? card.class ?? 'neutral'];
}

export const ICON_COLORS = {
  guard: P.blue,
  omamori: P.goldDark,
  charge: P.red,
  rush: P.redDeep,
  twin_strike: P.red,
  stealth: P.night,
  lifesteal: P.red,
  poisonous: P.poisonDark,
  spell_damage: P.blue,
  kiai: P.indigo,
  last_breath: P.ink,
  start_of_turn: P.blue,
  end_of_turn: P.blue,
  frozen: P.azure,
  silenced: P.slateDark,
  duel: P.redDeep,
  victory: P.goldDark,
  ranged: P.azure,
  volley: P.azure,
  on_enemy_attack: P.night,
  reloading: P.slate,
  challenged: P.red,
} as const;

export const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

export const cssColor = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** The theme for the DOM: `--color-*` for every colour, plus the class papers and the font. */
export function cssVariables(): Record<string, string> {
  const vars: Record<string, string> = { '--font': FONT };
  for (const [name, value] of Object.entries(COLORS)) {
    vars[`--color-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`] = cssColor(value);
  }
  for (const id of Object.keys(PAPERS) as (keyof typeof PAPERS)[]) {
    vars[`--color-paper-${id.replace('_', '-')}`] = cssColor(PAPERS[id]);
  }
  return vars;
}

export function applyTheme(doc: Document): void {
  for (const [name, value] of Object.entries(cssVariables())) {
    doc.documentElement.style.setProperty(name, value);
  }
  const meta = doc.createElement('meta');
  meta.name = 'theme-color';
  meta.content = cssColor(COLORS.background);
  doc.head.append(meta);
}

/** A colour between two others. */
export function mix(a: number, b: number, t: number): number {
  const part = (shift: number) => {
    const [x, y] = [(a >> shift) & 255, (b >> shift) & 255];
    return Math.round(x + (y - x) * Math.min(1, Math.max(0, t))) << shift;
  };
  return part(16) | part(8) | part(0);
}

/** Canvas text is rasterised; render above device resolution so it stays sharp when scaled. */
export function textResolution(): number {
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  return Math.min(4, Math.ceil(dpr * 1.5));
}

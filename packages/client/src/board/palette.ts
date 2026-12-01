/**
 * Every raw colour of the game, each written once. Nothing else in the client holds a colour value
 * (test enforced): `theme.ts` gives these a meaning, the board reads `COLORS` and the DOM reads the
 * CSS variables made from it. A new look is a new palette with the same names.
 */
export const PALETTE = {
  white: 0xffffff,
  black: 0x000000,
  ink: 0x10182b,

  // Quiet dark ground.
  charcoal: 0x14161f,
  ground: 0x1c2130,
  edge: 0x3a4260,

  // White: paper.
  paper: 0xf5eee0,
  paperBlue: 0xe3e6ee,
  paperSky: 0xe4eff6,
  paperRose: 0xf7e4dc,
  paperAmber: 0xf6e6cb,
  paperStone: 0xe9e3d6,
  paperViolet: 0xeae2ee,

  // Blue, dark to light.
  night: 0x0e1a33,
  navy: 0x17294d,
  indigo: 0x20407a,
  denim: 0x2f5290,
  blue: 0x3764a8,
  azure: 0x3f7fbf,
  cornflower: 0x5a9ad6,
  sky: 0x7fb2e0,
  ice: 0x7cc7ff,
  mist: 0x9fb0cc,

  // Red, dark to light: the accent.
  redDeep: 0x8c2430,
  redDark: 0xa8322d,
  red: 0xc62f28,
  redBright: 0xff4a3d,
  coral: 0xff9b8f,

  // Evening light on the painted table.
  dusk: 0xc4bcc4,

  // Tatami at dusk.
  straw: 0x6e6152,
  strawDark: 0x5c4229,
  strawLight: 0xa08058,
  cloth: 0x4c4139,
  clothLight: 0x67594e,
  strawPale: 0xc4aa80,

  // Cherry petals.
  petal: 0xe391a9,
  petalLight: 0xffd6e0,

  // Bosses: fox fur, bronze and the night of the red moon.
  fox: 0xb5651d,
  foxLight: 0xc97b34,
  foxDark: 0x7d4312,
  bronze: 0x6f5a2e,
  bronzeLight: 0x8a7240,
  plum: 0x4f2f5e,
  plumLight: 0x6d4480,

  // Blue greys.
  slateDark: 0x525d74,
  slate: 0x66738c,
  slateLight: 0x7684a0,
  steel: 0xc7cfdd,
  blade: 0xf4f7ff,
  smoke: 0x8f93a6,
  ash: 0x6b6b78,

  // Signals and effects that must stand out from white, blue and red.
  gold: 0xffd75e,
  goldPale: 0xffe9a8,
  goldDark: 0xa87a12,
  // The gold of the End Turn picture.
  goldLeaf: 0xcdb573,
  green: 0x7ee787,
  poison: 0x6fd24a,
  poisonDark: 0x3f7d2c,
  greenDark: 0x1f7a3d,
  wood: 0xc9a26b,
  dust: 0xd8cdb8,
} as const;

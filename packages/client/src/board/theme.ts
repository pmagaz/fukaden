/** Original, abstract look: flat shapes and text only (00-vision-and-scope.md, legal guardrail). */
export const COLORS = {
  background: 0x14161f,
  table: 0x1c2130,
  lane: 0x232a3d,
  laneEdge: 0x2f3852,
  minionFrame: 0x394262,
  spellFrame: 0x4a3c66,
  trapFrame: 0x5a4632,
  poison: 0x6fd24a,
  smoke: 0x8f93a6,
  blade: 0xf4f7ff,
  wood: 0xc9a26b,
  steel: 0xc7cfdd,
  cardBack: 0x2b3350,
  cardBackPattern: 0x3c4670,
  text: 0xe8eaf2,
  muted: 0x9aa1b9,
  cost: 0x3d7bff,
  attack: 0xe0a030,
  health: 0xd9534f,
  damaged: 0xff7b7b,
  buffed: 0x7ee787,
  playable: 0x4ade80,
  target: 0xfacc15,
  selected: 0x60a5fa,
  guard: 0xb8c2d9,
  shield: 0xffe27a,
  frozen: 0x7cc7ff,
  heroPlayer: 0x2f6b5a,
  heroOpponent: 0x6b2f45,
  manaFull: 0x3d7bff,
  manaEmpty: 0x2a3150,
  button: 0x4ade80,
  buttonText: 0x0d1a12,
  buttonDisabled: 0x3a4058,
} as const;

export const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

/** Canvas text is rasterised; render above device resolution so it stays sharp when scaled. */
export function textResolution(): number {
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  return Math.min(4, Math.ceil(dpr * 1.5));
}

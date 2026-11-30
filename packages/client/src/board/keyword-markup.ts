// Pure string helper shared by the DOM card face and the Pixi board; must not import PixiJS.

const KEYWORD_NAMES = [
  'Omamori',
  'Spell Damage',
  'Kiai',
  'Last Breath',
  'Guard',
  'Charge',
  'Rush',
  'Twin Strike',
  'Stealth',
  'Lifesteal',
  'Poisonous',
  'Paralyze',
  'Silence',
  'Duel',
  'Victory',
  'Ranged',
  'Volley',
  'Trap',
];
const KEYWORD_RE = new RegExp(`\\b(${KEYWORD_NAMES.join('|')})\\b`, 'g');

/** Wraps keyword names in <b> tags for Pixi tag styles (04-cards.md §6: keywords in bold). */
export function markKeywords(text: string): string {
  return text.replace(/</g, '‹').replace(KEYWORD_RE, '<b>$1</b>');
}

/** Keyword names in a text, in reading order, each once. */
export function keywordsIn(text: string): string[] {
  return [...new Set(text.match(KEYWORD_RE) ?? [])];
}

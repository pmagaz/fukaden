import { BitmapFont, BitmapText, Text, type TextStyleOptions } from 'pixi.js';
import { COLORS, FONT, textResolution } from './theme.ts';

const KEYWORD_NAMES = [
  'Divine Shield',
  'Spell Damage',
  'Battlecry',
  'Deathrattle',
  'Taunt',
  'Charge',
  'Rush',
  'Windfury',
  'Stealth',
  'Lifesteal',
  'Poisonous',
  'Freeze',
  'Silence',
];
const KEYWORD_RE = new RegExp(`\\b(${KEYWORD_NAMES.join('|')})\\b`, 'g');

/** Wraps keyword names in <b> tags for Pixi tag styles (04-cards.md §6: keywords in bold). */
export function markKeywords(text: string): string {
  return text.replace(/</g, '‹').replace(KEYWORD_RE, '<b>$1</b>');
}

export function makeText(text: string, style: TextStyleOptions = {}): Text {
  const t = new Text({
    text,
    style: { fontFamily: FONT, fill: COLORS.text, fontSize: 18, ...style },
    resolution: textResolution(),
  });
  t.anchor.set(0.5);
  return t;
}

export function makeRulesText(text: string, width: number, fontSize = 14): Text {
  return makeText(markKeywords(text), {
    fontSize,
    wordWrap: true,
    wordWrapWidth: width,
    align: 'center',
    lineHeight: Math.round(fontSize * 1.25),
    tagStyles: { b: { fontWeight: 'bold' } },
  });
}

const NUMBER_FONT = 'cg-numbers';
let installed = false;

/** Numbers use a bitmap font so they stay crisp and cheap to update (05-animations.md §4). */
export function makeNumber(value: number | string, fontSize = 30): BitmapText {
  if (!installed) {
    BitmapFont.install({
      name: NUMBER_FONT,
      style: {
        fontFamily: FONT,
        fontSize: 64,
        fontWeight: 'bold',
        fill: '#ffffff',
        stroke: { color: '#000000', width: 8, join: 'round' },
      },
      chars: [['0', '9'], '-+/'],
      resolution: 2,
    });
    installed = true;
  }
  const t = new BitmapText({ text: String(value), style: { fontFamily: NUMBER_FONT, fontSize } });
  t.anchor.set(0.5);
  return t;
}

import { BitmapFont, BitmapText, Text, type TextStyleOptions } from 'pixi.js';
import { markKeywords } from './keyword-markup.ts';
import { COLORS, FONT, textResolution } from './theme.ts';

export { markKeywords };

export function makeText(text: string, style: TextStyleOptions = {}): Text {
  const t = new Text({
    text,
    style: { fontFamily: FONT, fill: COLORS.text, fontSize: 18, ...style },
    resolution: textResolution(),
  });
  t.anchor.set(0.5);
  return t;
}

export function makeRulesText(
  text: string,
  width: number,
  fontSize = 14,
  fill: number = COLORS.text,
): Text {
  return makeText(markKeywords(text), {
    fill,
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
        fill: COLORS.white,
        stroke: { color: COLORS.black, width: 8, join: 'round' },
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

/**
 * A stat on a paper badge. Trimmed to its ink, so anchor 0.5 is the true middle of the digits.
 * White, so `tint` sets the colour.
 */
export function makeStat(value: number | string, fontSize = 18): Text {
  const t = makeText(String(value), {
    fontSize,
    fontWeight: 'bold',
    fill: COLORS.white,
    trim: true,
  });
  t.tint = COLORS.ink;
  return t;
}

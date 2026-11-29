import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PALETTE } from './palette.ts';
import { COLORS, cssVariables } from './theme.ts';

const SRC = join(import.meta.dirname, '..');
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );
/** 0xrrggbb in code; #hex, rgb() and hsl() in styles and strings. */
const RAW = /\b0x[0-9a-f]{6}\b|['":\s(]#[0-9a-f]{3,8}(?=['";\s),])|\b(?:rgb|hsl)a?\(/gi;

describe('theme', () => {
  it('keeps every raw colour in palette.ts', () => {
    const found = files(SRC)
      .filter((f) => /\.(css|tsx?)$/.test(f) && !/\.test\.|palette\.ts$/.test(f))
      .flatMap((f) => (readFileSync(f, 'utf8').match(RAW) ?? []).map((m) => `${f}: ${m}`));
    expect(found).toEqual([]);
  });

  it('writes each raw colour once', () => {
    const values = Object.values(PALETTE);
    expect(new Set(values).size).toBe(values.length);
  });

  it('gives the styles every colour they use', () => {
    const vars = cssVariables();
    const css = readFileSync(join(SRC, 'styles.css'), 'utf8');
    for (const [, name] of css.matchAll(/var\((--(?:color|font)[a-z-]*)\)/g)) {
      expect(vars).toHaveProperty([name as string]);
    }
    expect(vars['--color-hero-player']).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('keeps text readable on its grounds', () => {
    const lum = (c: number) =>
      [16, 8, 0]
        .map((s) => ((c >> s) & 255) / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * ([0.2126, 0.7152, 0.0722][i] as number), 0);
    const contrast = (a: number, b: number) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
      return (x + 0.05) / (y + 0.05);
    };
    for (const [text, ground] of [
      [COLORS.text, COLORS.table],
      [COLORS.text, COLORS.heroPlayer],
      [COLORS.text, COLORS.heroOpponent],
      [COLORS.text, COLORS.heroPower],
      [COLORS.text, COLORS.background],
      [COLORS.muted, COLORS.background],
      [COLORS.ink, COLORS.paper],
      [COLORS.damaged, COLORS.paper],
      [COLORS.buffed, COLORS.paper],
      [COLORS.inkMuted, COLORS.paper],
      [COLORS.buttonText, COLORS.button],
    ] as const) {
      expect(contrast(text, ground)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

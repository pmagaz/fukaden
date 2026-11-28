import { describe, expect, it } from 'vitest';
import { markKeywords } from './text.ts';

describe('markKeywords', () => {
  it('bolds keyword names only', () => {
    expect(markKeywords('Guard. Omamori')).toBe('<b>Guard</b>. <b>Omamori</b>');
    expect(markKeywords('Kiai: Deal 1 damage.')).toBe('<b>Kiai</b>: Deal 1 damage.');
    expect(markKeywords('Draw 2 cards.')).toBe('Draw 2 cards.');
  });

  it('neutralises stray tag characters', () => {
    expect(markKeywords('a <b> c')).toBe('a ‹b> c');
  });
});

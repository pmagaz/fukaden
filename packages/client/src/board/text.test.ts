import { describe, expect, it } from 'vitest';
import { markKeywords } from './text.ts';

describe('markKeywords', () => {
  it('bolds keyword names only', () => {
    expect(markKeywords('Taunt. Divine Shield')).toBe('<b>Taunt</b>. <b>Divine Shield</b>');
    expect(markKeywords('Battlecry: Deal 1 damage.')).toBe('<b>Battlecry</b>: Deal 1 damage.');
    expect(markKeywords('Draw 2 cards.')).toBe('Draw 2 cards.');
  });

  it('neutralises stray tag characters', () => {
    expect(markKeywords('a <b> c')).toBe('a ‹b> c');
  });
});

import { describe, expect, it } from 'vitest';
import { rawCards, rawStarterDeck } from './index.ts';

describe('cards', () => {
  it('exports the card list and the starter deck', () => {
    expect(Array.isArray(rawCards)).toBe(true);
    expect(rawStarterDeck).toMatchObject({ id: 'starter' });
  });
});

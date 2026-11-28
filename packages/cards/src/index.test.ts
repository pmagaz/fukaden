import { describe, expect, it } from 'vitest';
import { CARDS_VERSION } from './index.ts';

describe('cards', () => {
  it('exports a version', () => {
    expect(CARDS_VERSION).toBe('0.0.0');
  });
});

import { describe, expect, it } from 'vitest';
import { coversFor } from './art.ts';

describe('coversFor', () => {
  it('never gives both sides the same cover', () => {
    const all = ['ninja', 'ronin', 'archer', null] as const;
    for (const mine of all) {
      for (const theirs of all) {
        const [a, b] = coversFor(mine, theirs);
        expect(a).toBe(mine);
        expect(b).not.toBe(a);
      }
    }
  });
});

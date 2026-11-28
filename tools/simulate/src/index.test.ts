import { describe, expect, it } from 'vitest';
import { describeSimulator } from './index.ts';

describe('simulate', () => {
  it('reports that it is not implemented yet', () => {
    expect(describeSimulator()).toMatch(/not implemented/);
  });
});

import { ENGINE_VERSION } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import { AI_ENGINE_VERSION } from './index.ts';

describe('ai', () => {
  it('targets the current engine build', () => {
    expect(AI_ENGINE_VERSION).toBe(ENGINE_VERSION);
  });
});

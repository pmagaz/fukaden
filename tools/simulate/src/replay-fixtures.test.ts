import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadGameData } from './game-data.ts';
import { replay, type GameLog } from './run-game.ts';

const dir = new URL('../fixtures/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

describe('replay fixtures (seed + decks + actions → same final hash)', () => {
  const { cards } = loadGameData();

  it('has fixtures', () => {
    expect(files.length).toBeGreaterThanOrEqual(5);
  });

  it.each(files)('%s', (file) => {
    const log = JSON.parse(readFileSync(new URL(file, dir), 'utf8')) as GameLog;
    expect(replay(log, cards)).toEqual({ ok: true, hash: log.finalHash });
  });
});

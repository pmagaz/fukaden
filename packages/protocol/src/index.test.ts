import { ENGINE_VERSION } from '@card-game/engine';
import { describe, expect, it } from 'vitest';
import {
  CHAT_MAX_LENGTH,
  parseActionMessage,
  parseChatText,
  parseJoinOptions,
  PROTOCOL_VERSION,
} from './index.ts';

const expected = { protocolVersion: PROTOCOL_VERSION, engineVersion: ENGINE_VERSION };
const good = { protocolVersion: PROTOCOL_VERSION, engineVersion: ENGINE_VERSION, classId: 'ninja' };

describe('parseJoinOptions', () => {
  it('accepts matching versions and a known class', () => {
    expect(parseJoinOptions(good, expected)).toEqual({ ok: true, value: good });
    expect(parseJoinOptions({ ...good, classId: null, private: true }, expected)).toMatchObject({
      ok: true,
      value: { classId: null, private: true },
    });
  });

  it('treats a missing class as classless', () => {
    const { classId: _, ...rest } = good;
    expect(parseJoinOptions(rest, expected)).toMatchObject({ ok: true, value: { classId: null } });
  });

  it('rejects other versions, unknown classes and junk', () => {
    expect(parseJoinOptions({ ...good, protocolVersion: 0 }, expected).ok).toBe(false);
    expect(parseJoinOptions({ ...good, engineVersion: 'x' }, expected).ok).toBe(false);
    expect(parseJoinOptions({ ...good, classId: 'wizard' }, expected).ok).toBe(false);
    expect(parseJoinOptions({ ...good, private: 'yes' }, expected).ok).toBe(false);
    expect(parseJoinOptions(null, expected).ok).toBe(false);
    expect(parseJoinOptions('x', expected).ok).toBe(false);
  });
});

describe('parseActionMessage', () => {
  it('accepts engine actions and rejects malformed ones', () => {
    expect(parseActionMessage({ type: 'EndTurn', player: 1 })).toEqual({
      type: 'EndTurn',
      player: 1,
    });
    expect(parseActionMessage({ type: 'EndTurn', player: 2 })).toBeNull();
    expect(parseActionMessage({ type: 'Nope', player: 0 })).toBeNull();
    expect(parseActionMessage(undefined)).toBeNull();
  });
});

describe('nicknames', () => {
  it('passes good names, drops blank ones and rejects bad ones', () => {
    expect(parseJoinOptions({ ...good, nickname: '  Kenji_7 ' }, expected)).toMatchObject({
      ok: true,
      value: { nickname: 'Kenji_7' },
    });
    const blank = parseJoinOptions({ ...good, nickname: '   ' }, expected);
    expect(blank.ok && blank.value.nickname).toBeUndefined();
    expect(parseJoinOptions({ ...good, nickname: 'ab' }, expected).ok).toBe(false);
    expect(parseJoinOptions({ ...good, nickname: 'x'.repeat(17) }, expected).ok).toBe(false);
    expect(parseJoinOptions({ ...good, nickname: '<b>hi</b>' }, expected).ok).toBe(false);
    expect(parseJoinOptions({ ...good, nickname: 42 }, expected).ok).toBe(false);
  });
});

describe('parseChatText', () => {
  it('trims and keeps a normal line', () => {
    expect(parseChatText('  good game!  ')).toBe('good game!');
  });

  it('turns line breaks and control characters into single spaces', () => {
    expect(parseChatText('gg\n\nwp\t\u0000 again')).toBe('gg wp again');
    expect(parseChatText('evil‮txt.exe')).toBe('evil txt.exe');
    expect(parseChatText('👨‍👩‍👧')).toBe('👨‍👩‍👧');
  });

  it('refuses blank, too long and non-string input', () => {
    expect(parseChatText('   ')).toBeNull();
    expect(parseChatText('\n\t')).toBeNull();
    expect(parseChatText(42)).toBeNull();
    expect(parseChatText(undefined)).toBeNull();
    expect(parseChatText('a'.repeat(CHAT_MAX_LENGTH))).toHaveLength(CHAT_MAX_LENGTH);
    expect(parseChatText('a'.repeat(CHAT_MAX_LENGTH + 1))).toBeNull();
  });
});

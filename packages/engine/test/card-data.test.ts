import { rawCards, rawStarterDeck } from '@card-game/cards';
import { describe, expect, it } from 'vitest';
import { buildCardDb, parseCardDefinitions, parseDeck, validateDeck } from '../src/card-data.ts';

const valid = () => {
  const parsed = parseCardDefinitions(rawCards);
  if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
  return parsed.value;
};

const minion = (over: Record<string, unknown> = {}) => ({
  id: 'test_minion',
  name: 'Test',
  type: 'minion',
  cost: 1,
  attack: 1,
  health: 1,
  keywords: [],
  text: '',
  effects: [],
  collectible: true,
  targeting: 'none',
  ...over,
});

const errorsOf = (raw: unknown) => {
  const parsed = parseCardDefinitions(raw);
  return parsed.ok ? [] : parsed.errors;
};

describe('card data', () => {
  it('loads cards.json', () => {
    const cards = valid();
    expect(cards.filter((c) => !c.boss).length).toBe(64); // 23 MVP + 7 wave 2 + The Coin + 33 class cards
    expect(cards.filter((c) => c.boss).length).toBe(31);
    expect(cards.find((c) => c.id === 'the_coin')?.collectible).toBe(false);
  });

  it('loads the starter deck', () => {
    const db = buildCardDb(valid());
    const deck = parseDeck(rawStarterDeck, db);
    expect(deck.ok).toBe(true);
    if (deck.ok) expect(deck.value.cards).toHaveLength(30);
  });

  it.each([
    ['not a list', {}, 'card data must be a list'],
    ['bad id', [minion({ id: 'Bad Id' })], 'snake_case'],
    ['duplicate id', [minion(), minion()], 'duplicate id'],
    ['missing name', [minion({ name: '' })], 'name is required'],
    ['bad type', [minion({ type: 'weapon' })], 'type must be minion, spell or trap'],
    ['cost out of range', [minion({ cost: 11 })], 'cost must be an integer 0–10'],
    ['minion without health', [minion({ health: 0 })], 'health ≥ 1'],
    ['unknown keyword', [minion({ keywords: ['flying'] })], 'unknown keyword'],
    [
      'unknown trigger',
      [minion({ effects: [{ trigger: 'on_hit', action: { type: 'destroy' } }] })],
      'unknown trigger',
    ],
    [
      'unknown action',
      [
        minion({
          effects: [{ trigger: 'kiai', action: { type: 'explode' }, target: 'self' }],
        }),
      ],
      'unknown action type',
    ],
    [
      'missing amount',
      [minion({ effects: [{ trigger: 'kiai', action: { type: 'damage' }, target: 'self' }] })],
      'integer amount',
    ],
    [
      'missing selector',
      [minion({ effects: [{ trigger: 'kiai', action: { type: 'damage', amount: 1 } }] })],
      'needs a target selector',
    ],
    [
      'chosen without targeting',
      [
        minion({
          effects: [{ trigger: 'kiai', action: { type: 'damage', amount: 1 }, target: 'chosen' }],
        }),
      ],
      'has no targeting',
    ],
    [
      'targeting without filter',
      [minion({ targeting: 'optional_if_any' })],
      'validTargets is required',
    ],
    [
      'summons unknown card',
      [
        minion({
          effects: [{ trigger: 'last_breath', action: { type: 'summon', cardId: 'ghost' } }],
        }),
      ],
      'summons unknown card',
    ],
    [
      'spell with stats',
      [minion({ type: 'spell', attack: 1, health: 1 })],
      'spells have no attack or health',
    ],
    ['spell_damage without amount', [minion({ keywords: ['spell_damage'] })], 'go together'],
  ])('rejects %s', (_name, raw, message) => {
    expect(errorsOf(raw).join('\n')).toContain(message);
  });

  describe('deck validation', () => {
    const db = () => buildCardDb(valid());

    it('rejects the wrong size', () => {
      expect(validateDeck(['recruit'], db()).join()).toContain('must have 30 cards');
    });

    it('rejects more than two copies', () => {
      const ids = Array.from({ length: 30 }, () => 'recruit');
      expect(validateDeck(ids, db()).join()).toContain('appears 30 times');
    });

    it('rejects unknown and non-collectible cards', () => {
      const ids = [
        ...Array.from({ length: 28 }, (_, i) => (i < 2 ? 'recruit' : 'nope')),
        'the_coin',
        'scout',
      ];
      const errors = validateDeck(ids, db()).join('\n');
      expect(errors).toContain('unknown card "nope"');
      expect(errors).toContain('"the_coin" is not collectible');
    });

    it('rejects a malformed deck file', () => {
      expect(parseDeck({ id: 1 }, db())).toMatchObject({ ok: false });
      expect(parseDeck(null, db())).toMatchObject({ ok: false });
    });
  });
});

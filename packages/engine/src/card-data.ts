import { DECK_SIZE, MAX_COPIES_PER_CARD } from './constants.ts';
import {
  KEYWORDS,
  TARGET_FILTERS,
  TARGET_SELECTORS,
  TARGETING_MODES,
  TRIGGERS,
  type CardDb,
  type CardDefinition,
  type DeckDefinition,
  type Effect,
  type EffectAction,
  type Keyword,
} from './types.ts';

export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const ID_PATTERN = /^[a-z][a-z0-9_]*$/;
/** Actions that act on the card's owner and therefore take no target selector. */
const OWNER_ACTIONS = new Set(['draw', 'summon', 'gain_mana_this_turn']);

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isInt(v: unknown, min: number, max = Number.MAX_SAFE_INTEGER): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
}

function oneOf<T extends string>(list: readonly T[], v: unknown): v is T {
  return typeof v === 'string' && (list as readonly string[]).includes(v);
}

function parseAction(raw: unknown, at: string, errors: string[]): EffectAction | null {
  if (!isObj(raw)) {
    errors.push(`${at}: action must be an object`);
    return null;
  }
  const amount = (min: number): number | null => {
    if (isInt(raw['amount'], min)) return raw['amount'];
    errors.push(`${at}: "${String(raw['type'])}" needs an integer amount ≥ ${min}`);
    return null;
  };
  switch (raw['type']) {
    case 'damage':
    case 'heal':
    case 'draw':
    case 'gain_mana_this_turn': {
      const n = amount(1);
      return n === null ? null : { type: raw['type'], amount: n };
    }
    case 'summon':
      if (typeof raw['cardId'] === 'string') return { type: 'summon', cardId: raw['cardId'] };
      errors.push(`${at}: summon needs a cardId`);
      return null;
    case 'buff':
      if (isInt(raw['attack'], -100, 100) && isInt(raw['health'], -100, 100)) {
        return { type: 'buff', attack: raw['attack'], health: raw['health'] };
      }
      errors.push(`${at}: buff needs integer attack and health`);
      return null;
    case 'give_keyword':
      if (oneOf(KEYWORDS, raw['keyword'])) return { type: 'give_keyword', keyword: raw['keyword'] };
      errors.push(`${at}: give_keyword needs a known keyword`);
      return null;
    case 'destroy':
    case 'freeze':
    case 'silence':
      return { type: raw['type'] };
    default:
      errors.push(`${at}: unknown action type "${String(raw['type'])}"`);
      return null;
  }
}

function parseEffect(raw: unknown, at: string, errors: string[]): Effect | null {
  if (!isObj(raw)) {
    errors.push(`${at}: effect must be an object`);
    return null;
  }
  if (!oneOf(TRIGGERS, raw['trigger'])) {
    errors.push(`${at}: unknown trigger "${String(raw['trigger'])}"`);
    return null;
  }
  const action = parseAction(raw['action'], `${at}.action`, errors);
  if (!action) return null;
  const effect: Effect = { trigger: raw['trigger'], action };
  if (raw['target'] !== undefined) {
    if (!oneOf(TARGET_SELECTORS, raw['target'])) {
      errors.push(`${at}: unknown target selector "${String(raw['target'])}"`);
      return null;
    }
    effect.target = raw['target'];
  }
  if (OWNER_ACTIONS.has(action.type)) {
    if (effect.target !== undefined) errors.push(`${at}: "${action.type}" takes no target`);
  } else if (effect.target === undefined) {
    errors.push(`${at}: "${action.type}" needs a target selector`);
  }
  return effect;
}

function parseCard(raw: unknown, at: string, errors: string[]): CardDefinition | null {
  if (!isObj(raw)) {
    errors.push(`${at}: card must be an object`);
    return null;
  }
  const before = errors.length;
  const id = raw['id'];
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
    errors.push(`${at}: id must be snake_case`);
    return null;
  }
  const here = `card "${id}"`;
  const name = raw['name'];
  const text = raw['text'];
  const type = raw['type'];
  const cost = raw['cost'];
  if (typeof name !== 'string' || name.length === 0) errors.push(`${here}: name is required`);
  if (typeof text !== 'string') errors.push(`${here}: text is required`);
  if (type !== 'minion' && type !== 'spell') errors.push(`${here}: type must be minion or spell`);
  if (!isInt(cost, 0, 10)) errors.push(`${here}: cost must be an integer 0–10`);
  if (typeof raw['collectible'] !== 'boolean') errors.push(`${here}: collectible is required`);

  const keywords: Keyword[] = [];
  if (!Array.isArray(raw['keywords'])) {
    errors.push(`${here}: keywords must be a list`);
  } else {
    for (const k of raw['keywords']) {
      if (!oneOf(KEYWORDS, k)) errors.push(`${here}: unknown keyword "${String(k)}"`);
      else if (keywords.includes(k)) errors.push(`${here}: duplicate keyword "${k}"`);
      else keywords.push(k);
    }
  }

  const effects: Effect[] = [];
  if (!Array.isArray(raw['effects'])) {
    errors.push(`${here}: effects must be a list`);
  } else {
    raw['effects'].forEach((e, i) => {
      const effect = parseEffect(e, `${here} effect ${i}`, errors);
      if (effect) effects.push(effect);
    });
  }

  const targeting = raw['targeting'];
  if (!oneOf(TARGETING_MODES, targeting)) {
    errors.push(`${here}: targeting must be none, required or optional_if_any`);
  }
  const validTargets = raw['validTargets'];
  if (targeting !== 'none' && !oneOf(TARGET_FILTERS, validTargets)) {
    errors.push(`${here}: validTargets is required when targeting is not none`);
  }
  if (targeting === 'none' && validTargets !== undefined) {
    errors.push(`${here}: validTargets must be omitted when targeting is none`);
  }
  const usesChosen = effects.some((e) => e.target === 'chosen');
  if (usesChosen && targeting === 'none') {
    errors.push(`${here}: an effect targets "chosen" but the card has no targeting`);
  }

  if (type === 'minion') {
    if (!isInt(raw['attack'], 0)) errors.push(`${here}: minions need attack ≥ 0`);
    if (!isInt(raw['health'], 1)) errors.push(`${here}: minions need health ≥ 1`);
    if (effects.some((e) => e.trigger === 'on_cast')) {
      errors.push(`${here}: on_cast is for spells only`);
    }
    if (targeting === 'required') errors.push(`${here}: minions use optional_if_any targeting`);
  } else if (type === 'spell') {
    if (raw['attack'] !== undefined || raw['health'] !== undefined) {
      errors.push(`${here}: spells have no attack or health`);
    }
    if (effects.some((e) => e.trigger !== 'on_cast')) {
      errors.push(`${here}: spells only use the on_cast trigger`);
    }
    if (targeting === 'optional_if_any') errors.push(`${here}: spells use required targeting`);
  }

  const spellDamage = raw['spellDamage'];
  if (keywords.includes('spell_damage') !== (spellDamage !== undefined)) {
    errors.push(`${here}: spell_damage keyword and spellDamage amount go together`);
  } else if (spellDamage !== undefined && !isInt(spellDamage, 1)) {
    errors.push(`${here}: spellDamage must be an integer ≥ 1`);
  }

  if (errors.length > before) return null;

  const card: CardDefinition = {
    id,
    name: name as string,
    type: type as CardDefinition['type'],
    cost: cost as number,
    keywords,
    text: text as string,
    effects,
    collectible: raw['collectible'] as boolean,
    targeting: targeting as CardDefinition['targeting'],
  };
  if (type === 'minion') {
    card.attack = raw['attack'] as number;
    card.health = raw['health'] as number;
  }
  if (spellDamage !== undefined) card.spellDamage = spellDamage as number;
  if (targeting !== 'none')
    card.validTargets = validTargets as NonNullable<CardDefinition['validTargets']>;
  return card;
}

/** Validates raw card data (e.g. cards.json). Every problem is reported, not just the first. */
export function parseCardDefinitions(raw: unknown): Parsed<CardDefinition[]> {
  if (!Array.isArray(raw)) return { ok: false, errors: ['card data must be a list'] };
  const errors: string[] = [];
  const cards: CardDefinition[] = [];
  const seen = new Set<string>();
  raw.forEach((r, i) => {
    const card = parseCard(r, `card #${i}`, errors);
    if (!card) return;
    if (seen.has(card.id)) errors.push(`card "${card.id}": duplicate id`);
    seen.add(card.id);
    cards.push(card);
  });
  for (const card of cards) {
    for (const effect of card.effects) {
      if (effect.action.type === 'summon' && !seen.has(effect.action.cardId)) {
        errors.push(`card "${card.id}": summons unknown card "${effect.action.cardId}"`);
      }
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true, value: cards };
}

export function buildCardDb(cards: readonly CardDefinition[]): CardDb {
  const db: Record<string, CardDefinition> = {};
  for (const card of cards) db[card.id] = card;
  return db;
}

/** Validates a deck list against a card database (rules §1, 04-cards.md §5). */
export function validateDeck(cardIds: readonly unknown[], cards: CardDb): string[] {
  const errors: string[] = [];
  if (cardIds.length !== DECK_SIZE) {
    errors.push(`deck must have ${DECK_SIZE} cards, has ${cardIds.length}`);
  }
  const counts = new Map<string, number>();
  for (const id of cardIds) {
    if (typeof id !== 'string') {
      errors.push('deck entries must be card ids');
      continue;
    }
    const card = cards[id];
    if (!card) {
      errors.push(`unknown card "${id}"`);
      continue;
    }
    if (!card.collectible) errors.push(`card "${id}" is not collectible`);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  for (const [id, n] of counts) {
    if (n > MAX_COPIES_PER_CARD) {
      errors.push(`card "${id}" appears ${n} times (max ${MAX_COPIES_PER_CARD})`);
    }
  }
  return errors;
}

/** Validates a raw deck file (e.g. decks/starter.json). */
export function parseDeck(raw: unknown, cards: CardDb): Parsed<DeckDefinition> {
  if (!isObj(raw)) return { ok: false, errors: ['deck must be an object'] };
  const errors: string[] = [];
  if (typeof raw['id'] !== 'string') errors.push('deck id is required');
  if (typeof raw['name'] !== 'string') errors.push('deck name is required');
  if (!Array.isArray(raw['cards'])) errors.push('deck cards must be a list');
  else errors.push(...validateDeck(raw['cards'], cards));
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      id: raw['id'] as string,
      name: raw['name'] as string,
      cards: [...(raw['cards'] as string[])],
    },
  };
}

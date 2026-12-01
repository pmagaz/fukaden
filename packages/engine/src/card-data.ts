import { DECK_SIZE, JAB, MAX_COPIES_PER_CARD } from './constants.ts';
import {
  BOSS_IDS,
  CARD_CLASSES,
  CARD_TYPES,
  CLASS_IDS,
  FX_STYLES,
  KEYWORDS,
  TARGET_FILTERS,
  TARGET_SELECTORS,
  TARGETING_MODES,
  TRIGGERS,
  type BossDefinition,
  type BossId,
  type CardDb,
  type CardDefinition,
  type ClassDefinition,
  type ClassId,
  type DeckDefinition,
  type Effect,
  type EffectAction,
  type HeroPowerDefinition,
  type Keyword,
} from './types.ts';

export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const ID_PATTERN = /^[a-z][a-z0-9_]*$/;
/** Actions that act on the card's owner and therefore take no target selector. */
const OWNER_ACTIONS = new Set([
  'draw',
  'summon',
  'gain_spirit_this_turn',
  'multi_hit',
  'redirect_attack',
  'add_card',
  'add_random_card',
  'copy_random_enemy_hand_card',
  'hero_power_cost_this_turn',
  'cancel_attack',
]);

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
    case 'gain_spirit_this_turn': {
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
    case 'buff_until_next_turn':
      if (isInt(raw['attack'], -100, 100)) return { type: raw['type'], attack: raw['attack'] };
      errors.push(`${at}: buff_until_next_turn needs an integer attack`);
      return null;
    case 'give_keyword':
    case 'remove_keyword':
    case 'give_keyword_until_next_turn':
      if (oneOf(KEYWORDS, raw['keyword'])) return { type: raw['type'], keyword: raw['keyword'] };
      errors.push(`${at}: ${raw['type']} needs a known keyword`);
      return null;
    case 'multi_hit':
      if (isInt(raw['hits'], 1) && isInt(raw['damage'], 1)) {
        return { type: 'multi_hit', hits: raw['hits'], damage: raw['damage'] };
      }
      errors.push(`${at}: multi_hit needs integer hits and damage ≥ 1`);
      return null;
    case 'add_card':
      if (typeof raw['cardId'] === 'string') return { type: 'add_card', cardId: raw['cardId'] };
      errors.push(`${at}: add_card needs a cardId`);
      return null;
    case 'add_random_card':
      if (oneOf(CARD_TYPES, raw['cardType']) && oneOf(CARD_CLASSES, raw['class'])) {
        return { type: 'add_random_card', cardType: raw['cardType'], class: raw['class'] };
      }
      if (oneOf(CARD_TYPES, raw['cardType']) && oneOf(BOSS_IDS, raw['boss'])) {
        return {
          type: 'add_random_card',
          cardType: raw['cardType'],
          class: 'neutral',
          boss: raw['boss'],
        };
      }
      errors.push(`${at}: add_random_card needs a cardType and a class or boss`);
      return null;
    case 'transform':
      if (typeof raw['cardId'] === 'string') return { type: 'transform', cardId: raw['cardId'] };
      errors.push(`${at}: transform needs a cardId`);
      return null;
    case 'hero_power_cost_this_turn':
      if (isInt(raw['cost'], 0, 10)) return { type: raw['type'], cost: raw['cost'] };
      errors.push(`${at}: hero_power_cost_this_turn needs a cost 0–10`);
      return null;
    case 'destroy':
    case 'freeze':
    case 'silence':
    case 'challenge':
    case 'return_to_hand':
    case 'redirect_attack':
    case 'ready':
    case 'take_control':
    case 'copy_random_enemy_hand_card':
    case 'cancel_attack':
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
  if (raw['condition'] !== undefined) {
    if (raw['condition'] !== 'chosen_died') {
      errors.push(`${at}: unknown condition "${String(raw['condition'])}"`);
      return null;
    }
    effect.condition = raw['condition'];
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
  if (!oneOf(CARD_TYPES, type)) errors.push(`${here}: type must be minion, spell or trap`);
  const cls = raw['class'] ?? 'neutral';
  if (!oneOf(CARD_CLASSES, cls)) errors.push(`${here}: unknown class "${String(cls)}"`);
  const boss = raw['boss'];
  if (boss !== undefined && !oneOf(BOSS_IDS, boss)) {
    errors.push(`${here}: unknown boss "${String(boss)}"`);
  }
  if (boss !== undefined && cls !== 'neutral') {
    errors.push(`${here}: a boss card has no class`);
  }
  const fx = raw['fx'];
  if (fx !== undefined && !oneOf(FX_STYLES, fx)) {
    errors.push(`${here}: unknown fx style "${String(fx)}"`);
  }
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
    errors.push(`${here}: targeting must be one of ${TARGETING_MODES.join(', ')}`);
  }
  const validTargets = raw['validTargets'];
  if (targeting !== 'none' && !oneOf(TARGET_FILTERS, validTargets)) {
    errors.push(`${here}: validTargets is required when targeting is not none`);
  }
  if (targeting === 'none' && validTargets !== undefined) {
    errors.push(`${here}: validTargets must be omitted when targeting is none`);
  }
  const usesChosen = effects.some((e) => e.target === 'chosen' || e.condition === 'chosen_died');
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
    if (effects.some((e) => e.trigger === 'victory') && !keywords.includes('duel')) {
      errors.push(`${here}: victory needs the duel keyword`);
    }
  } else if (type === 'spell') {
    if (raw['attack'] !== undefined || raw['health'] !== undefined) {
      errors.push(`${here}: spells have no attack or health`);
    }
    if (effects.some((e) => e.trigger !== 'on_cast')) {
      errors.push(`${here}: spells only use the on_cast trigger`);
    }
    if (targeting === 'optional_if_any' || targeting === 'optional') {
      errors.push(`${here}: spells use required targeting`);
    }
  } else if (type === 'trap') {
    if (raw['attack'] !== undefined || raw['health'] !== undefined) {
      errors.push(`${here}: traps have no attack or health`);
    }
    if (effects.length === 0 || effects.some((e) => e.trigger !== 'on_enemy_attack')) {
      errors.push(`${here}: traps use the on_enemy_attack trigger`);
    }
    if (
      targeting !== 'required' ||
      (validTargets !== 'friendly_character' && validTargets !== 'friendly_hero')
    ) {
      errors.push(`${here}: traps target a friendly_character or friendly_hero`);
    }
    if (raw['trapTrigger'] !== 'any_attack' && raw['trapTrigger'] !== 'minion_attack') {
      errors.push(`${here}: traps need trapTrigger any_attack or minion_attack`);
    }
  }
  if (type !== 'trap') {
    if (raw['trapTrigger'] !== undefined) errors.push(`${here}: trapTrigger is for traps only`);
    if (effects.some((e) => e.trigger === 'on_enemy_attack' || e.target === 'attacker')) {
      errors.push(`${here}: on_enemy_attack and attacker are for traps only`);
    }
    if (effects.some((e) => e.action.type === 'cancel_attack')) {
      errors.push(`${here}: cancel_attack is for traps only`);
    }
  }
  if (effects.some((e) => e.trigger === 'hero_power')) {
    errors.push(`${here}: hero_power is for hero powers only`);
  }
  const isDuel = keywords.includes('duel');
  if (
    isDuel &&
    (type !== 'minion' || targeting !== 'optional' || validTargets !== 'enemy_minion')
  ) {
    errors.push(`${here}: duel needs optional targeting of an enemy_minion`);
  }
  if (!isDuel && targeting === 'optional') {
    errors.push(`${here}: optional targeting is for duel minions`);
  }
  const secondTargets = raw['secondTargets'];
  const challenges = effects.some((e) => e.action.type === 'challenge');
  if (secondTargets !== undefined) {
    if (!oneOf(TARGET_FILTERS, secondTargets) || type !== 'spell' || targeting !== 'required') {
      errors.push(`${here}: secondTargets is a target filter for targeted spells`);
    }
  }
  if (challenges !== (secondTargets !== undefined)) {
    errors.push(`${here}: challenge and secondTargets go together`);
  }
  if (challenges && (validTargets !== 'friendly_minion' || secondTargets !== 'enemy_minion')) {
    errors.push(`${here}: challenge chooses a friendly_minion and an enemy_minion`);
  }
  if (keywords.includes('ranged') && (keywords.includes('rush') || keywords.includes('charge'))) {
    errors.push(`${here}: ranged minions never have rush or charge`);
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
  if (cls !== 'neutral') card.class = cls as ClassId;
  if (boss !== undefined) card.boss = boss as BossId;
  if (fx !== undefined) card.fx = fx as NonNullable<CardDefinition['fx']>;
  if (type === 'trap') {
    card.trapTrigger = raw['trapTrigger'] as NonNullable<CardDefinition['trapTrigger']>;
  }
  if (secondTargets !== undefined) {
    card.secondTargets = secondTargets as NonNullable<CardDefinition['secondTargets']>;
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
      const action = effect.action;
      if (action.type === 'summon' && !seen.has(action.cardId)) {
        errors.push(`card "${card.id}": summons unknown card "${action.cardId}"`);
      }
      if (action.type === 'transform' && !seen.has(action.cardId)) {
        errors.push(`card "${card.id}": transforms into unknown card "${action.cardId}"`);
      }
      if (action.type === 'add_card' && !seen.has(action.cardId)) {
        errors.push(`card "${card.id}": adds unknown card "${action.cardId}"`);
      }
      if (
        action.type === 'add_random_card' &&
        !cards.some(
          (c) =>
            c.type === action.cardType &&
            c.boss === action.boss &&
            (c.class ?? 'neutral') === action.class,
        )
      ) {
        errors.push(`card "${card.id}": no card matches add_random_card`);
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

/** Validates raw hero powers (hero-powers.json). */
export function parseHeroPowers(raw: unknown): Parsed<HeroPowerDefinition[]> {
  if (!Array.isArray(raw)) return { ok: false, errors: ['hero powers must be a list'] };
  const errors: string[] = [];
  const powers: HeroPowerDefinition[] = [];
  raw.forEach((r: unknown, i) => {
    if (!isObj(r)) {
      errors.push(`hero power #${i}: must be an object`);
      return;
    }
    const here = `hero power "${String(r['id'])}"`;
    const before = errors.length;
    const { id, name, text, cost, targeting, validTargets, fx, strike } = r;
    if (typeof id !== 'string' || !ID_PATTERN.test(id))
      errors.push(`${here}: id must be snake_case`);
    if (typeof name !== 'string' || typeof text !== 'string') {
      errors.push(`${here}: name and text are required`);
    }
    if (!isInt(cost, 0, 10)) errors.push(`${here}: cost must be an integer 0–10`);
    if (targeting !== 'none' && targeting !== 'required') {
      errors.push(`${here}: targeting must be none or required`);
    }
    if ((targeting === 'required') !== oneOf(TARGET_FILTERS, validTargets)) {
      errors.push(`${here}: validTargets goes with required targeting`);
    }
    if (!oneOf(FX_STYLES, fx)) errors.push(`${here}: fx style is required`);
    const effects: Effect[] = [];
    if (!Array.isArray(r['effects'])) errors.push(`${here}: effects must be a list`);
    else {
      r['effects'].forEach((e, j) => {
        const effect = parseEffect(e, `${here} effect ${j}`, errors);
        if (effect) effects.push(effect);
        if (effect && effect.trigger !== 'hero_power') {
          errors.push(`${here}: hero powers only use the hero_power trigger`);
        }
      });
    }
    let parsedStrike: { minion: number; hero: number } | null = null;
    if (strike !== undefined) {
      if (isObj(strike) && isInt(strike['minion'], 1) && isInt(strike['hero'], 1)) {
        parsedStrike = { minion: strike['minion'], hero: strike['hero'] };
        if (targeting !== 'required') errors.push(`${here}: a strike needs a target`);
      } else errors.push(`${here}: strike needs minion and hero damage ≥ 1`);
    }
    if (strike === undefined && effects.length === 0) errors.push(`${here}: does nothing`);
    for (const flag of ['needsVisibleEnemyHero', 'heroNotTwiceInARow']) {
      if (r[flag] !== undefined && typeof r[flag] !== 'boolean') {
        errors.push(`${here}: ${flag} must be a boolean`);
      }
    }
    if (r['maxTargetHealth'] !== undefined && !isInt(r['maxTargetHealth'], 1)) {
      errors.push(`${here}: maxTargetHealth must be an integer ≥ 1`);
    }
    if (powers.some((p) => p.id === id) || id === JAB.id) errors.push(`${here}: duplicate id`);
    if (errors.length > before) return;
    const power: HeroPowerDefinition = {
      id: id as string,
      name: name as string,
      text: text as string,
      cost: cost as number,
      targeting: targeting as HeroPowerDefinition['targeting'],
      effects,
      fx: fx as NonNullable<HeroPowerDefinition['fx']>,
    };
    if (targeting === 'required') {
      power.validTargets = validTargets as NonNullable<HeroPowerDefinition['validTargets']>;
    }
    if (parsedStrike) power.strike = parsedStrike;
    if (r['needsVisibleEnemyHero'] === true) power.needsVisibleEnemyHero = true;
    if (r['heroNotTwiceInARow'] === true) power.heroNotTwiceInARow = true;
    if (r['maxTargetHealth'] !== undefined) power.maxTargetHealth = r['maxTargetHealth'] as number;
    powers.push(power);
  });
  return errors.length ? { ok: false, errors } : { ok: true, value: powers };
}

/** Validates raw classes (classes.json) against the hero powers. */
export function parseClassDefinitions(
  raw: unknown,
  heroPowers: readonly HeroPowerDefinition[],
): Parsed<ClassDefinition[]> {
  if (!Array.isArray(raw)) return { ok: false, errors: ['classes must be a list'] };
  const errors: string[] = [];
  const classes: ClassDefinition[] = [];
  raw.forEach((r: unknown, i) => {
    if (!isObj(r) || !oneOf(CLASS_IDS, r['id'])) {
      errors.push(`class #${i}: unknown class id`);
      return;
    }
    const id = r['id'];
    const { name, heroPower, description, style } = r;
    if (classes.some((c) => c.id === id)) errors.push(`class "${id}": duplicate id`);
    if (typeof name !== 'string' || typeof description !== 'string' || typeof style !== 'string') {
      errors.push(`class "${id}": name, description and style are required`);
      return;
    }
    if (typeof heroPower !== 'string' || !heroPowers.some((p) => p.id === heroPower)) {
      errors.push(`class "${id}": unknown hero power "${String(heroPower)}"`);
      return;
    }
    classes.push({ id, name, heroPower, description, style });
  });
  return errors.length ? { ok: false, errors } : { ok: true, value: classes };
}

/** Validates raw bosses (bosses.json) against the hero powers and cards. */
export function parseBossDefinitions(
  raw: unknown,
  heroPowers: readonly HeroPowerDefinition[],
  cards: CardDb,
): Parsed<BossDefinition[]> {
  if (!Array.isArray(raw)) return { ok: false, errors: ['bosses must be a list'] };
  const errors: string[] = [];
  const bosses: BossDefinition[] = [];
  raw.forEach((r: unknown, i) => {
    if (!isObj(r) || !oneOf(BOSS_IDS, r['id'])) {
      errors.push(`boss #${i}: unknown boss id`);
      return;
    }
    const id = r['id'];
    const here = `boss "${id}"`;
    const before = errors.length;
    const { name, title, difficulty, health, heroPower, description, style, lines, deck } = r;
    if (bosses.some((b) => b.id === id)) errors.push(`${here}: duplicate id`);
    for (const text of ['name', 'title', 'description', 'style']) {
      if (typeof r[text] !== 'string') errors.push(`${here}: ${text} is required`);
    }
    if (!isInt(difficulty, 1, 3)) errors.push(`${here}: difficulty must be 1–3`);
    if (!isInt(health, 1)) errors.push(`${here}: health must be an integer ≥ 1`);
    if (typeof heroPower !== 'string' || !heroPowers.some((p) => p.id === heroPower)) {
      errors.push(`${here}: unknown hero power "${String(heroPower)}"`);
    }
    if (
      !isObj(lines) ||
      typeof lines['opening'] !== 'string' ||
      typeof lines['halfHealth'] !== 'string'
    ) {
      errors.push(`${here}: lines need opening and halfHealth`);
    }
    if (!Array.isArray(deck)) errors.push(`${here}: deck must be a list`);
    else for (const e of validateDeck(deck, cards, null, id)) errors.push(`${here}: ${e}`);
    if (errors.length > before) return;
    const said = lines as { opening: string; halfHealth: string };
    bosses.push({
      id,
      name: name as string,
      title: title as string,
      difficulty: difficulty as number,
      health: health as number,
      heroPower: heroPower as string,
      description: description as string,
      style: style as string,
      lines: { opening: said.opening, halfHealth: said.halfHealth },
      deck: [...(deck as string[])],
    });
  });
  return errors.length ? { ok: false, errors } : { ok: true, value: bosses };
}

/**
 * Validates a deck list against a card database (rules §1, 04-cards.md §5). Class cards are only
 * allowed in a deck of their own class; `null` is a classless deck (neutral cards only).
 */
export function validateDeck(
  cardIds: readonly unknown[],
  cards: CardDb,
  deckClass: ClassId | null = null,
  /** A boss's own cards are for its deck only. */
  deckBoss: BossId | null = null,
): string[] {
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
    if (card.class !== undefined && card.class !== 'neutral' && card.class !== deckClass) {
      errors.push(`card "${id}" belongs to class "${card.class}"`);
    }
    if (card.boss !== undefined && card.boss !== deckBoss) {
      errors.push(`card "${id}" belongs to boss "${card.boss}"`);
    }
    // Spells belong to a class; neutral ones are for classless decks only.
    if (deckClass !== null && card.type === 'spell' && (card.class ?? 'neutral') === 'neutral') {
      errors.push(`neutral spell "${id}" is not allowed in a class deck`);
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
  const cls = raw['class'] ?? null;
  if (cls !== null && !oneOf(CLASS_IDS, cls)) errors.push(`unknown deck class "${String(cls)}"`);
  else if (Array.isArray(raw['cards'])) errors.push(...validateDeck(raw['cards'], cards, cls));
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      id: raw['id'] as string,
      class: cls as ClassId | null,
      name: raw['name'] as string,
      cards: [...(raw['cards'] as string[])],
    },
  };
}

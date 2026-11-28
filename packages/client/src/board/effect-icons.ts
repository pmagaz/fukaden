import type { CardDefinition, Entity } from '@card-game/engine';

/** Pure part of the icon badges (must not import PixiJS); drawing lives in icon-badge.ts. */
export const ICON_NAMES = [
  'guard',
  'omamori',
  'charge',
  'rush',
  'windfury',
  'stealth',
  'lifesteal',
  'poisonous',
  'spell_damage',
  'duel',
  'victory',
  'ranged',
  'volley',
  'battlecry',
  'deathrattle',
  'start_of_turn',
  'end_of_turn',
  'on_enemy_attack',
  'reloading',
  'challenged',
  'frozen',
  'silenced',
] as const;
export type IconName = (typeof ICON_NAMES)[number];

const sorted = (names: Iterable<IconName>): IconName[] => {
  const set = new Set(names);
  return ICON_NAMES.filter((n) => set.has(n));
};

const triggers = (card: CardDefinition): IconName[] =>
  card.effects.flatMap((e) =>
    e.trigger === 'on_cast' || e.trigger === 'hero_power' ? [] : [e.trigger],
  );

/** Icons for a card in hand: what is printed on it. */
export function cardIcons(card: CardDefinition): IconName[] {
  return sorted([...card.keywords, ...triggers(card)]);
}

/** Over once the minion is on the board. */
const PLAYED: ReadonlySet<IconName> = new Set(['battlecry', 'duel', 'victory']);

/** Icons for a minion on the board: its current state. */
export function minionIcons(e: Entity, card: CardDefinition): IconName[] {
  return sorted([
    ...e.keywords.filter((k) => !PLAYED.has(k)),
    ...(e.reloading ? (['reloading'] as const) : []),
    ...(e.challengedBy !== null ? (['challenged'] as const) : []),
    ...(e.silenced ? [] : triggers(card).filter((t) => !PLAYED.has(t))),
    ...(e.frozen ? (['frozen'] as const) : []),
    ...(e.silenced ? (['silenced'] as const) : []),
  ]);
}

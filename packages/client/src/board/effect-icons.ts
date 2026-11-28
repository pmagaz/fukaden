import type { CardDefinition, Entity } from '@card-game/engine';

/** Pure part of the icon badges (must not import PixiJS); drawing lives in icon-badge.ts. */
export const ICON_NAMES = [
  'taunt',
  'divine_shield',
  'charge',
  'rush',
  'windfury',
  'stealth',
  'lifesteal',
  'poisonous',
  'spell_damage',
  'battlecry',
  'deathrattle',
  'start_of_turn',
  'end_of_turn',
  'frozen',
  'silenced',
] as const;
export type IconName = (typeof ICON_NAMES)[number];

const sorted = (names: Iterable<IconName>): IconName[] => {
  const set = new Set(names);
  return ICON_NAMES.filter((n) => set.has(n));
};

const triggers = (card: CardDefinition): IconName[] =>
  card.effects.flatMap((e) => (e.trigger === 'on_cast' ? [] : [e.trigger]));

/** Icons for a card in hand: what is printed on it. */
export function cardIcons(card: CardDefinition): IconName[] {
  return sorted([...card.keywords, ...triggers(card)]);
}

/** Icons for a minion on the board: its current state. A Battlecry has already happened there. */
export function minionIcons(e: Entity, card: CardDefinition): IconName[] {
  return sorted([
    ...e.keywords,
    ...(e.silenced ? [] : triggers(card).filter((t) => t !== 'battlecry')),
    ...(e.frozen ? (['frozen'] as const) : []),
    ...(e.silenced ? (['silenced'] as const) : []),
  ]);
}

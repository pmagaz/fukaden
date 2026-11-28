import type { CardDefinition } from '@card-game/engine';
import { className } from '../game-data.ts';

const TYPE_NAMES = { minion: 'Minion', spell: 'Spell', trap: 'Trap' } as const;

/** "Ninja Trap", or just "Spell" for neutral cards. Must not import PixiJS. */
export function typeLine(card: CardDefinition): string {
  const cls = card.class && card.class !== 'neutral' ? className(card.class) : null;
  return cls ? `${cls} ${TYPE_NAMES[card.type]}` : TYPE_NAMES[card.type];
}

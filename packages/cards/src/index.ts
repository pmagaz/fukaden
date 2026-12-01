import bossCards from '../boss-cards.json' with { type: 'json' };
import bosses from '../bosses.json' with { type: 'json' };
import cards from '../cards.json' with { type: 'json' };
import classes from '../classes.json' with { type: 'json' };
import archer from '../decks/archer.json' with { type: 'json' };
import ninja from '../decks/ninja.json' with { type: 'json' };
import ronin from '../decks/ronin.json' with { type: 'json' };
import starter from '../decks/starter.json' with { type: 'json' };
import wave2Test from '../decks/wave2-test.json' with { type: 'json' };
import heroPowers from '../hero-powers.json' with { type: 'json' };

/**
 * Raw card data. It is typed as `unknown` on purpose: consumers must validate it with the
 * engine's `parseCardDefinitions` so bad data fails loudly instead of being trusted.
 */
export const rawCards: unknown = [...cards, ...bossCards];

/** Raw bosses; validate with the engine's `parseBossDefinitions`. */
export const rawBosses: unknown = bosses;

/** Raw hero powers; validate with the engine's `parseHeroPowers`. */
export const rawHeroPowers: unknown = heroPowers;

/** Raw classes; validate with the engine's `parseClassDefinitions`. */
export const rawClasses: unknown = classes;

/** Raw classless starter deck; validate with the engine's `parseDeck`. */
export const rawStarterDeck: unknown = starter;

/** Raw starter deck per class (13-classes.md §9). */
export const rawClassDecks: Readonly<Record<'ninja' | 'ronin' | 'archer', unknown>> = {
  ninja,
  ronin,
  archer,
};

/** Simulation-only deck that uses every wave-2 card; not offered to players. */
export const rawWave2TestDeck: unknown = wave2Test;

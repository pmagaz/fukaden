import cards from '../cards.json' with { type: 'json' };
import starter from '../decks/starter.json' with { type: 'json' };
import wave2Test from '../decks/wave2-test.json' with { type: 'json' };

/**
 * Raw card data. It is typed as `unknown` on purpose: consumers must validate it with the
 * engine's `parseCardDefinitions` so bad data fails loudly instead of being trusted.
 */
export const rawCards: unknown = cards;

/** Raw starter deck; validate with the engine's `parseDeck`. */
export const rawStarterDeck: unknown = starter;

/** Simulation-only deck that uses every wave-2 card; not offered to players. */
export const rawWave2TestDeck: unknown = wave2Test;

import type { IconName } from './effect-icons.ts';
import { keywordsIn } from './keyword-markup.ts';

// Pure (must not import PixiJS): shared by the board and the DOM card face.

/** Everything a card can show that needs explaining: its icons, and effects only named in text. */
export type TermId = IconName | 'freeze' | 'silence';

export interface Explanation {
  name: string;
  text: string;
}

/** Short player-facing version of 01-game-rules.md §10 and §15. */
export const TERMS: Readonly<Record<TermId, Explanation>> = {
  guard: { name: 'Guard', text: 'Enemies must attack a minion with Guard first.' },
  omamori: {
    name: 'Omamori',
    text: 'A charm that blocks all damage from the next hit, then breaks.',
  },
  charge: { name: 'Charge', text: 'Can attack minions and heroes the turn it is played.' },
  rush: { name: 'Rush', text: 'Can attack minions, but not heroes, the turn it is played.' },
  twin_strike: { name: 'Twin Strike', text: 'Can attack twice each turn.' },
  stealth: {
    name: 'Stealth',
    text: 'Enemies can’t attack it or target it. Lost when it attacks. Effects that hit everything still reach it.',
  },
  lifesteal: {
    name: 'Lifesteal',
    text: 'Damage it deals heals its owner’s hero by the same amount.',
  },
  poisonous: { name: 'Poisonous', text: 'Destroys any minion it damages.' },
  spell_damage: { name: 'Spell Damage', text: 'Your spells deal this much more damage per hit.' },
  duel: {
    name: 'Duel',
    text: 'When you play it from your hand, you may choose an enemy minion. They deal their Attack to each other. A Duel is not an attack: it ignores Guard and Traps.',
  },
  victory: {
    name: 'Victory',
    text: 'Happens if the enemy minion dies in the Duel and this one survives.',
  },
  ranged: {
    name: 'Ranged',
    text: 'Its target does not strike back. After attacking it reloads: it can’t attack on your next turn.',
  },
  volley: {
    name: 'Volley',
    text: 'When it attacks a minion, the minions next to the target take the same damage.',
  },
  kiai: { name: 'Kiai', text: 'Happens when you play the card from your hand.' },
  last_breath: { name: 'Last Breath', text: 'Happens when this minion dies.' },
  start_of_turn: { name: 'Start of turn', text: 'Happens at the start of its owner’s turn.' },
  end_of_turn: { name: 'End of turn', text: 'Happens at the end of its owner’s turn.' },
  on_enemy_attack: {
    name: 'Trap',
    text: 'Attached face down to a friendly minion or hero. Revealed when an enemy attacks that character.',
  },
  reloading: {
    name: 'Reloading',
    text: 'Can’t attack until the end of its owner’s next turn.',
  },
  challenged: {
    name: 'Challenged',
    text: 'Until the challenger’s next turn it can only attack the minion that challenged it.',
  },
  frozen: {
    name: 'Paralyzed',
    text: 'Can’t attack. Recovers at the end of its owner’s turn, if it was already paralyzed when that turn started.',
  },
  silenced: {
    name: 'Silenced',
    text: 'Has lost its keywords, effects and stat changes.',
  },
  freeze: {
    name: 'Paralyze',
    text: 'A paralyzed character can’t attack on its owner’s next turn.',
  },
  silence: {
    name: 'Silence',
    text: 'Removes a minion’s keywords, effects and stat changes. Damage stays.',
  },
};

const BY_NAME = new Map(Object.entries(TERMS).map(([id, t]) => [t.name, id as TermId]));

/** The terms named in a rules text, in reading order. */
export function termsInText(text: string): TermId[] {
  return keywordsIn(text).flatMap((name) => BY_NAME.get(name) ?? []);
}

interface Box {
  x: number;
  y: number;
  w: number;
}

/**
 * Centre of a tooltip of `w` × `h` beside `box` (given by its centre): on the side with more room,
 * moved to stay inside `area`.
 */
export function tooltipPlace(
  box: Box,
  w: number,
  h: number,
  area: { w: number; h: number },
): { x: number; y: number } {
  const gap = 18;
  const margin = 12;
  const away = box.w / 2 + gap + w / 2;
  const x = box.x <= area.w / 2 ? box.x + away : box.x - away;
  const clamp = (v: number, half: number, max: number) =>
    Math.max(half + margin, Math.min(max - half - margin, v));
  return { x: clamp(x, w / 2, area.w), y: clamp(box.y, h / 2, area.h) };
}

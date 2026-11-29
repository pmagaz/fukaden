import type { Action } from '@card-game/engine';

/**
 * Click-to-play state machine. Everything it highlights or allows comes from the engine's legal
 * actions, so the client never re-implements a rule (phase 3 pitfall).
 */
export type Selection =
  /** `position`: where a minion goes; `target`: first target of a two-target spell. */
  | { kind: 'card'; uid: number; position?: number; target?: number }
  | { kind: 'attacker'; uid: number }
  | { kind: 'heroPower' }
  | null;

export type Click =
  | { kind: 'hand'; uid: number }
  | { kind: 'slot'; position: number }
  | { kind: 'character'; uid: number }
  | { kind: 'heroPower' }
  | { kind: 'playZone' }
  | { kind: 'cancel' };

export interface Highlights {
  /** Hand cards that can be played now. */
  playable: Set<number>;
  /** Friendly characters that can attack now. */
  attackers: Set<number>;
  heroPowerUsable: boolean;
  canEndTurn: boolean;
  /** Board insertion slots for the selected minion. */
  positions: number[];
  /** Characters the current selection can target. */
  targets: Set<number>;
  /** The selected card can be played without a target (untargeted spell). */
  playZone: boolean;
  /** What the player should do next, when that is not obvious. */
  hint: string | null;
}

type PlayCard = Extract<Action, { type: 'PlayCard' }>;

const plays = (legal: readonly Action[], uid: number) =>
  legal.filter((a): a is PlayCard => a.type === 'PlayCard' && a.uid === uid);

export function computeHighlights(legal: readonly Action[], selection: Selection): Highlights {
  const h: Highlights = {
    playable: new Set(),
    attackers: new Set(),
    heroPowerUsable: false,
    canEndTurn: false,
    positions: [],
    targets: new Set(),
    playZone: false,
    hint: null,
  };
  for (const a of legal) {
    if (a.type === 'PlayCard') h.playable.add(a.uid);
    else if (a.type === 'Attack') h.attackers.add(a.attacker);
    else if (a.type === 'HeroPower') h.heroPowerUsable = true;
    else if (a.type === 'EndTurn') h.canEndTurn = true;
  }
  if (!selection) return h;

  if (selection.kind === 'card') {
    const options = plays(legal, selection.uid);
    const isMinion = options.some((a) => a.position !== undefined);
    if (isMinion && selection.position === undefined) {
      h.positions = [...new Set(options.map((a) => a.position as number))].sort((x, y) => x - y);
    } else {
      for (const a of options) {
        if (selection.position !== undefined && a.position !== selection.position) continue;
        if (selection.target !== undefined) {
          if (a.target === selection.target && a.target2 !== undefined) h.targets.add(a.target2);
        } else if (a.target !== undefined) h.targets.add(a.target);
        else h.playZone = true;
      }
      if (isMinion && h.playZone && h.targets.size > 0) {
        h.hint = 'Choose an enemy minion to duel, or click your board to skip the duel';
      } else if (options.some((a) => a.target2 !== undefined)) {
        h.hint =
          selection.target === undefined
            ? 'Choose a friendly minion'
            : 'Choose an enemy minion to challenge';
      }
    }
  } else if (selection.kind === 'attacker') {
    for (const a of legal) {
      if (a.type === 'Attack' && a.attacker === selection.uid) h.targets.add(a.defender);
    }
  } else {
    for (const a of legal)
      if (a.type === 'HeroPower' && a.target !== undefined) h.targets.add(a.target);
  }
  return h;
}

/** Nothing left but to end the turn. */
export const onlyEndTurnLeft = (h: Highlights): boolean =>
  h.canEndTurn && h.playable.size === 0 && h.attackers.size === 0 && !h.heroPowerUsable;

export interface ClickResult {
  selection: Selection;
  action?: Action;
}

/** Applies one click to the current selection. Returns the new selection and, if complete, an action. */
export function resolveClick(
  legal: readonly Action[],
  selection: Selection,
  click: Click,
): ClickResult {
  if (click.kind === 'cancel') return { selection: null };

  if (click.kind === 'hand') {
    if (selection?.kind === 'card' && selection.uid === click.uid) return { selection: null };
    return plays(legal, click.uid).length
      ? { selection: { kind: 'card', uid: click.uid } }
      : { selection: null };
  }

  if (click.kind === 'heroPower') {
    const untargeted = legal.find((a) => a.type === 'HeroPower' && a.target === undefined);
    if (untargeted) return { selection: null, action: untargeted };
    if (selection?.kind === 'heroPower') return { selection: null };
    return legal.some((a) => a.type === 'HeroPower')
      ? { selection: { kind: 'heroPower' } }
      : { selection: null };
  }

  if (selection?.kind === 'card') {
    const options = plays(legal, selection.uid);
    if (click.kind === 'slot' && selection.position === undefined) {
      const atSlot = options.filter((a) => a.position === click.position);
      if (atSlot.length === 0) return { selection };
      const untargeted = atSlot.find((a) => a.target === undefined);
      const targeted = atSlot.some((a) => a.target !== undefined);
      if (untargeted && !targeted) return { selection: null, action: untargeted };
      return { selection: { ...selection, position: click.position } };
    }
    if (click.kind === 'character' && options.some((a) => a.target2 !== undefined)) {
      if (selection.target === undefined) {
        return options.some((a) => a.target === click.uid)
          ? { selection: { ...selection, target: click.uid } }
          : { selection };
      }
      const match = options.find((a) => a.target === selection.target && a.target2 === click.uid);
      return match ? { selection: null, action: match } : { selection };
    }
    if (click.kind === 'character') {
      const match = options.find(
        (a) =>
          a.target === click.uid &&
          (selection.position === undefined || a.position === selection.position),
      );
      if (match && (match.position === undefined || selection.position !== undefined)) {
        return { selection: null, action: match };
      }
    }
    if (click.kind === 'playZone') {
      const match = options.find(
        (a) => a.target === undefined && a.position === selection.position,
      );
      if (match) return { selection: null, action: match };
    }
    return { selection };
  }

  if (selection?.kind === 'attacker' && click.kind === 'character') {
    const match = legal.find(
      (a) => a.type === 'Attack' && a.attacker === selection.uid && a.defender === click.uid,
    );
    if (match) return { selection: null, action: match };
  }

  if (selection?.kind === 'heroPower' && click.kind === 'character') {
    const match = legal.find((a) => a.type === 'HeroPower' && a.target === click.uid);
    if (match) return { selection: null, action: match };
  }

  if (click.kind === 'character') {
    if (selection?.kind === 'attacker' && selection.uid === click.uid) return { selection: null };
    if (legal.some((a) => a.type === 'Attack' && a.attacker === click.uid)) {
      return { selection: { kind: 'attacker', uid: click.uid } };
    }
  }
  return { selection: null };
}

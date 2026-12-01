import type { EventType, GameEvent } from '@card-game/engine';
import type { SceneApi, Timeline } from './scene-api.ts';

type EventOf<T extends EventType> = Extract<GameEvent, { type: T }>;
export type Builder<T extends EventType = EventType> = (
  event: EventOf<T>,
  scene: SceneApi,
) => Timeline;

/**
 * One timeline builder per engine event (05-animations.md §2). `satisfies` makes a missing builder
 * a compile error; a unit test checks the same at runtime.
 */
export const BUILDERS = {
  GameStarted: (e, s) => s.gameStarted(e.firstPlayer),
  MulliganDone: (e, s) => s.returnToDeck(e.player, e.replacedUids, e.count),
  TurnStarted: (e, s) => s.banner(e.player === s.me ? 'Your turn' : "Opponent's turn"),
  SpiritChanged: (e, s) => s.spirit(e.player, e.current, e.max),
  CardDrawn: (e, s) => s.drawCard(e.player, e.uid, e.cardId),
  CardBurned: (e, s) => s.burnCard(e.player, e.uid, e.cardId),
  CardGenerated: (e, s) => s.generateCard(e.player, e.uid, e.cardId),
  FatigueDamage: (e, s) => s.fatigue(e.player, e.amount),
  CardPlayed: (e, s) => s.playCard(e.player, e.uid, e.cardId),
  MinionSummoned: (e, s) => s.summon(e.player, e.uid, e.cardId, e.position),
  SpellCast: (e, s) => s.castSpell(e.player, e.uid, e.cardId, e.target),
  KiaiTriggered: (e, s) => s.pulse(e.uid, 'Kiai'),
  LastBreathTriggered: (e, s) => s.pulse(e.uid, 'Last Breath'),
  HeroPowerUsed: (e, s) => s.heroPower(e.player, e.powerId, e.target),
  AttackDeclared: (e, s) => s.attack(e.attacker, e.defender),
  DamageDealt: (e, s) => s.damage(e.source, e.target, e.amount, e.healthAfter),
  OmamoriBroken: (e, s) => s.omamoriBroken(e.uid),
  Healed: (e, s) => s.heal(e.target, e.amount, e.healthAfter),
  StatsChanged: (e, s) => s.stats(e.uid, e.attack, e.health, e.maxHealth),
  KeywordChanged: (e, s) => s.keyword(e.uid, e.keyword, e.gained),
  Frozen: (e, s) => s.frozen(e.uid, true),
  Thawed: (e, s) => s.frozen(e.uid, false),
  Silenced: (e, s) => s.silenced(e.uid),
  MinionDied: (e, s) => s.die(e.uid),
  TrapAttached: (e, s) => s.trapAttached(e.player, e.trapUid, e.hostUid, e.cardId),
  TrapTriggered: (e, s) => s.trapTriggered(e.trapUid, e.cardId, e.hostUid, e.attacker),
  TrapDestroyed: (e, s) => s.trapDestroyed(e.trapUid, e.hostUid),
  AttackRedirected: (e, s) => s.attackRedirected(e.attacker, e.oldDefender, e.newDefender),
  AttackCancelled: (e, s) => s.attackCancelled(e.attacker),
  MinionReturnedToHand: (e, s) => s.returnToHand(e.uid, e.owner),
  FightStarted: (e, s) => s.fight(e.a, e.b),
  ChallengeChanged: (e, s) => s.challenge(e.uid, e.challenger),
  VictoryTriggered: (e, s) => s.victory(e.uid),
  ReloadChanged: (e, s) => s.reload(e.uid, e.reloading),
  MinionTransformed: (e, s) => s.transform(e.uid, e.cardId),
  ControlTaken: (e, s) => s.takeControl(e.uid, e.player, e.position),
  CardCopied: (e, s) => s.cardCopied(e.player, e.uid, e.cardId),
  TurnEnded: (e, s) => s.turnEnded(e.player),
  GameOver: (e, s) => s.gameOver(e.winner),
} satisfies { [T in EventType]: Builder<T> };

export function buildTimeline(event: GameEvent, scene: SceneApi): Timeline {
  const builder = BUILDERS[event.type] as Builder;
  return builder(event, scene);
}

/** Event types whose consecutive runs play at the same time (05-animations.md §1). */
const PARALLEL: ReadonlySet<EventType> = new Set([
  'DamageDealt',
  'Healed',
  'OmamoriBroken',
  'StatsChanged',
  'KeywordChanged',
  'MinionDied',
  'Frozen',
  'Thawed',
  'TrapDestroyed',
  'ReloadChanged',
  'ChallengeChanged',
]);

/**
 * The engine draws the replacements before the replaced cards go back (so that none comes straight
 * back). Shown like that the hand would first grow: here the cards leave before the new ones come.
 */
function leaveBeforeDrawing(events: readonly GameEvent[]): GameEvent[] {
  const list: GameEvent[] = [];
  for (const e of events) {
    let at = list.length;
    if (e.type === 'MulliganDone') {
      const drawn = (x: GameEvent | undefined) => x?.type === 'CardDrawn' && x.player === e.player;
      while (list.length - at < e.count && drawn(list[at - 1])) at -= 1;
    }
    list.splice(at, 0, e);
  }
  return list;
}

/** Splits an event list into groups; each group plays in parallel, groups play in order. */
export function groupEvents(events: readonly GameEvent[]): GameEvent[][] {
  const groups: GameEvent[][] = [];
  // A hero's strike (Katana Strike): the minion strikes back after it, not at the same time.
  let strike: { attacker: number; defender: number } | null = null;
  let before: GameEvent | null = null;
  for (const e of leaveBeforeDrawing(events)) {
    if (e.type === 'AttackDeclared') {
      strike =
        before?.type === 'HeroPowerUsed' ? { attacker: e.attacker, defender: e.defender } : null;
    } else if (e.type === 'AttackRedirected' && strike?.attacker === e.attacker) {
      strike.defender = e.newDefender;
    }
    before = e;
    const strikeBack =
      e.type === 'DamageDealt' &&
      strike !== null &&
      e.source === strike.defender &&
      e.target === strike.attacker;
    if (strikeBack) strike = null;
    const last = groups.at(-1);
    const prev = last?.at(-1);
    if (last && prev && !strikeBack && PARALLEL.has(e.type) && prev.type === e.type) last.push(e);
    else groups.push([e]);
  }
  return groups;
}

import type { CardDb, GameEvent, PlayerId } from '@card-game/engine';
import { gameData } from '../game-data.ts';

/** Human-readable event text for the dev log. */
export function describeEvent(
  e: GameEvent,
  db: CardDb,
  me: PlayerId,
  nameOf: (uid: number) => string,
): string {
  const who = (p: PlayerId) => (p === me ? 'You' : 'Opponent');
  const card = (id: string | null) => (id ? (db[id]?.name ?? id) : 'a card');
  switch (e.type) {
    case 'GameStarted':
      return `Game started${e.seed === null ? '' : ` (seed ${e.seed})`}; ${who(e.firstPlayer)} first`;
    case 'MulliganDone':
      return `${who(e.player)} replaced ${e.count} card${e.count === 1 ? '' : 's'}`;
    case 'TurnStarted':
      return `Turn ${e.turn}: ${who(e.player)}`;
    case 'SpiritChanged':
      return `${who(e.player)} spirit ${e.current}/${e.max}`;
    case 'CardDrawn':
      return `${who(e.player)} drew ${card(e.cardId)}`;
    case 'CardBurned':
      return `${who(e.player)} burned ${card(e.cardId)} (hand full)`;
    case 'CardGenerated':
      return `${who(e.player)} received ${card(e.cardId)}`;
    case 'FatigueDamage':
      return `${who(e.player)} took ${e.amount} fatigue damage`;
    case 'CardPlayed':
      return `${who(e.player)} played ${card(e.cardId)}`;
    case 'MinionSummoned':
      return `${card(e.cardId)} summoned at ${e.position}`;
    case 'SpellCast':
      return `${card(e.cardId)} cast`;
    case 'KiaiTriggered':
      return `Kiai: ${nameOf(e.uid)}`;
    case 'LastBreathTriggered':
      return `Last Breath: ${nameOf(e.uid)}`;
    case 'HeroPowerUsed':
      return `${who(e.player)} used ${gameData.powerDb[e.powerId]?.name ?? e.powerId}${
        e.target === null ? '' : ` on ${nameOf(e.target)}`
      }`;
    case 'AttackDeclared':
      return `${nameOf(e.attacker)} attacks ${nameOf(e.defender)}`;
    case 'DamageDealt':
      return `${nameOf(e.target)} takes ${e.amount} (now ${e.healthAfter})`;
    case 'OmamoriBroken':
      return `${nameOf(e.uid)}'s Omamori broke`;
    case 'Healed':
      return `${nameOf(e.target)} healed ${e.amount} (now ${e.healthAfter})`;
    case 'StatsChanged':
      return `${nameOf(e.uid)} is now ${e.attack}/${e.health}`;
    case 'KeywordChanged':
      return `${nameOf(e.uid)} ${e.gained ? 'gained' : 'lost'} ${e.keyword}`;
    case 'Frozen':
      return `${nameOf(e.uid)} is paralyzed`;
    case 'Thawed':
      return `${nameOf(e.uid)} can move again`;
    case 'Silenced':
      return `${nameOf(e.uid)} is silenced`;
    case 'MinionDied':
      return `${nameOf(e.uid)} died`;
    case 'TrapAttached':
      return `${who(e.player)} set ${e.cardId ? card(e.cardId) : 'a Trap'} on ${nameOf(e.hostUid)}`;
    case 'TrapTriggered':
      return `${card(e.cardId)} triggered on ${nameOf(e.hostUid)}`;
    case 'TrapDestroyed':
      return `${e.cardId ? card(e.cardId) : 'A Trap'} on ${nameOf(e.hostUid)} was lost`;
    case 'AttackRedirected':
      return `${nameOf(e.attacker)} now attacks ${nameOf(e.newDefender)}`;
    case 'AttackCancelled':
      return `Attack of ${nameOf(e.attacker)} cancelled`;
    case 'MinionReturnedToHand':
      return `${nameOf(e.uid)} returned to hand`;
    case 'FightStarted':
      return `${nameOf(e.a)} fights ${nameOf(e.b)}`;
    case 'ChallengeChanged':
      return e.challenger === null
        ? `${nameOf(e.uid)} is no longer challenged`
        : `${nameOf(e.challenger)} challenges ${nameOf(e.uid)}`;
    case 'VictoryTriggered':
      return `Victory: ${nameOf(e.uid)}`;
    case 'ReloadChanged':
      return `${nameOf(e.uid)} ${e.reloading ? 'is reloading' : 'finished reloading'}`;
    case 'MinionTransformed':
      return `${nameOf(e.uid)} became ${card(e.cardId)}`;
    case 'ControlTaken':
      return `${who(e.player)} took control of ${nameOf(e.uid)}`;
    case 'CardCopied':
      return `${who(e.player)} copied ${card(e.cardId)}`;
    case 'TurnEnded':
      return `${who(e.player)} ended the turn`;
    case 'GameOver':
      return e.winner === null ? 'Game over: draw' : `Game over: ${who(e.winner)} won`;
  }
}

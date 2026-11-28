import type { CardDb, GameEvent, PlayerId } from '@card-game/engine';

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
      return `Game started (seed ${e.seed}); ${who(e.firstPlayer)} first`;
    case 'MulliganDone':
      return `${who(e.player)} replaced ${e.count} card${e.count === 1 ? '' : 's'}`;
    case 'TurnStarted':
      return `Turn ${e.turn}: ${who(e.player)}`;
    case 'ManaChanged':
      return `${who(e.player)} mana ${e.current}/${e.max}`;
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
    case 'BattlecryTriggered':
      return `Battlecry: ${nameOf(e.uid)}`;
    case 'DeathrattleTriggered':
      return `Deathrattle: ${nameOf(e.uid)}`;
    case 'HeroPowerUsed':
      return `${who(e.player)} used Jab on ${nameOf(e.target)}`;
    case 'AttackDeclared':
      return `${nameOf(e.attacker)} attacks ${nameOf(e.defender)}`;
    case 'DamageDealt':
      return `${nameOf(e.target)} takes ${e.amount} (now ${e.healthAfter})`;
    case 'DivineShieldLost':
      return `${nameOf(e.uid)} lost Divine Shield`;
    case 'Healed':
      return `${nameOf(e.target)} healed ${e.amount} (now ${e.healthAfter})`;
    case 'StatsChanged':
      return `${nameOf(e.uid)} is now ${e.attack}/${e.health}`;
    case 'KeywordChanged':
      return `${nameOf(e.uid)} ${e.gained ? 'gained' : 'lost'} ${e.keyword}`;
    case 'Frozen':
      return `${nameOf(e.uid)} is frozen`;
    case 'Thawed':
      return `${nameOf(e.uid)} thawed`;
    case 'Silenced':
      return `${nameOf(e.uid)} is silenced`;
    case 'MinionDied':
      return `${nameOf(e.uid)} died`;
    case 'TurnEnded':
      return `${who(e.player)} ended the turn`;
    case 'GameOver':
      return e.winner === null ? 'Game over: draw' : `Game over: ${who(e.winner)} won`;
  }
}

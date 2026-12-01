import {
  buffAttackThisTurn,
  dealDamage,
  ent,
  heroOf,
  isMinion,
  spellDamageBonus,
  type Ctx,
  type EffectContext,
} from './mechanics.ts';
import { otherPlayer } from './state.ts';

/** Minions whose attacks go to a random legal target (Drunken Disciple). */
export const STAGGERING: ReadonlySet<string> = new Set(['drunken_disciple']);

/** Spell effects the effect language cannot express, by card id (04-cards.md §3). Keep rare. */
export const SPELL_SCRIPTS: Readonly<Record<string, (ctx: Ctx, ec: EffectContext) => void>> = {
  /** 4 damage to an enemy minion; what exceeds its health hits the enemy hero. */
  piercing_shot(ctx, ec) {
    if (ec.chosen === null) return;
    const target = ent(ctx.state, ec.chosen);
    if (!isMinion(target)) return;
    const amount = 4 + spellDamageBonus(ctx.state, ec.owner);
    const health = target.health;
    const dealt = dealDamage(ctx, ec.source, target.uid, amount);
    const hero = heroOf(ctx.state, otherPlayer(ec.owner));
    dealDamage(ctx, ec.source, hero.uid, dealt - Math.max(0, health));
  },
  /** +2 Attack this turn, and no damage while attacking this turn. */
  reversal(ctx, ec) {
    if (ec.chosen === null) return;
    const target = ent(ctx.state, ec.chosen);
    if (!isMinion(target)) return;
    buffAttackThisTurn(ctx, target, 2, 'reversal');
    target.noDamageWhileAttacking = true;
  },
};

import type { CardDefinition, Entity, Keyword } from '@card-game/engine';
import { Container, Graphics, Rectangle, type BitmapText, type Text } from 'pixi.js';
import { CARD_H, CARD_W, HERO_POWER_R, HERO_R, MINION_H, MINION_W } from './board-layout.ts';
import { cardIcons, minionIcons } from './effect-icons.ts';
import { IconRow } from './icon-badge.ts';
import { makeNumber, makeRulesText, makeText } from './text.ts';
import { COLORS } from './theme.ts';

export type Glow = 'none' | 'playable' | 'target' | 'selected';

const GLOW_COLOR: Record<Exclude<Glow, 'none'>, number> = {
  playable: COLORS.playable,
  target: COLORS.target,
  selected: COLORS.selected,
};

function drawGlow(g: Graphics, glow: Glow, draw: (g: Graphics) => Graphics): void {
  g.clear();
  if (glow === 'none') return;
  draw(g).stroke({ width: 6, color: GLOW_COLOR[glow], alpha: 0.95 });
}

function badge(color: number, radius: number): Graphics {
  return new Graphics().circle(0, 0, radius).fill(color).stroke({ width: 3, color: 0x10131c });
}

/** Stat colour: red when damaged, green when above the printed value (04-cards.md §6). */
export function statColor(current: number, base: number, damaged = false): number {
  if (damaged) return COLORS.damaged;
  if (current > base) return COLORS.buffed;
  return COLORS.text;
}

// ---------------------------------------------------------------------------
// Hand card
// ---------------------------------------------------------------------------

/** A card face (abstract, text only) or a card back. */
export class CardView extends Container {
  readonly entityUid: number;
  readonly #glow = new Graphics();

  constructor(uid: number, card: CardDefinition | null) {
    super();
    this.entityUid = uid;
    this.addChild(this.#glow);
    if (card) this.#buildFace(card);
    else this.#buildBack();
    this.setLifted(false);
  }

  /**
   * A lifted card keeps catching the pointer all the way below itself. Otherwise lifting it would
   * move it off a pointer near the bottom of the screen, drop it, and lift it again forever.
   */
  setLifted(lifted: boolean): void {
    const below = lifted ? CARD_H * 3 : 0;
    this.hitArea = new Rectangle(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H + below);
  }

  setGlow(glow: Glow): void {
    drawGlow(this.#glow, glow, (g) =>
      g.roundRect(-CARD_W / 2 - 4, -CARD_H / 2 - 4, CARD_W + 8, CARD_H + 8, 14),
    );
  }

  #buildBack(): void {
    const g = new Graphics()
      .roundRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 12)
      .fill(COLORS.cardBack)
      .stroke({ width: 3, color: COLORS.laneEdge });
    for (let i = -2; i <= 2; i++) {
      g.roundRect(-36 + i * 6, -60 + i * 18, 72, 16, 8).fill({
        color: COLORS.cardBackPattern,
        alpha: 0.6,
      });
    }
    this.addChild(g);
  }

  #buildFace(card: CardDefinition): void {
    const frame = card.type === 'minion' ? COLORS.minionFrame : COLORS.spellFrame;
    this.addChild(
      new Graphics()
        .roundRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 12)
        .fill(frame)
        .stroke({ width: 3, color: 0x10131c }),
      new Graphics()
        .roundRect(-CARD_W / 2 + 8, -6, CARD_W - 16, 2, 1)
        .fill({ color: COLORS.muted, alpha: 0.4 }),
    );

    const name = makeText(card.name, { fontSize: 17, fontWeight: 'bold' });
    name.position.set(0, -42);
    const type = makeText(card.type === 'minion' ? 'Minion' : 'Spell', {
      fontSize: 12,
      fill: COLORS.muted,
    });
    type.position.set(0, -20);
    const rules = makeRulesText(card.text, CARD_W - 20);
    rules.position.set(0, 34);
    this.addChild(name, type, rules);

    const icons = new IconRow(CARD_W - 44);
    icons.set(cardIcons(card), card.spellDamage);
    icons.position.set(18, -CARD_H / 2 + 2);
    this.addChild(icons);

    const cost = badge(COLORS.cost, 20);
    cost.position.set(-CARD_W / 2 + 14, -CARD_H / 2 + 14);
    const costText = makeNumber(card.cost, 26);
    costText.position.copyFrom(cost.position);
    this.addChild(cost, costText);

    if (card.type === 'minion') {
      const atk = badge(COLORS.attack, 18);
      atk.position.set(-CARD_W / 2 + 14, CARD_H / 2 - 14);
      const hp = badge(COLORS.health, 18);
      hp.position.set(CARD_W / 2 - 14, CARD_H / 2 - 14);
      const atkText = makeNumber(card.attack ?? 0, 24);
      atkText.position.copyFrom(atk.position);
      const hpText = makeNumber(card.health ?? 0, 24);
      hpText.position.copyFrom(hp.position);
      this.addChild(atk, hp, atkText, hpText);
    }
  }
}

// ---------------------------------------------------------------------------
// Minion on the board
// ---------------------------------------------------------------------------

export class MinionView extends Container {
  readonly entityUid: number;
  readonly #glow = new Graphics();
  readonly #guard = new Graphics();
  readonly #shield = new Graphics();
  readonly #body = new Graphics();
  readonly #frost = new Graphics();
  readonly #name: Text;
  readonly #attack: BitmapText;
  readonly #health: BitmapText;
  readonly #icons = new IconRow(MINION_W / 1.3);
  readonly #card: CardDefinition;

  constructor(entity: Entity, card: CardDefinition) {
    super();
    this.entityUid = entity.uid;
    this.#card = card;
    this.#body
      .roundRect(-MINION_W / 2, -MINION_H / 2, MINION_W, MINION_H, 22)
      .fill(COLORS.minionFrame)
      .stroke({ width: 3, color: 0x10131c });
    this.#name = makeText(card.name, {
      fontSize: 16,
      fontWeight: 'bold',
      wordWrap: true,
      wordWrapWidth: MINION_W - 14,
      align: 'center',
    });
    this.#name.position.set(0, -18);
    this.#icons.position.set(0, -MINION_H / 2);
    this.#icons.scale.set(1.3);
    const atk = badge(COLORS.attack, 20);
    atk.position.set(-MINION_W / 2 + 12, MINION_H / 2 - 14);
    const hp = badge(COLORS.health, 20);
    hp.position.set(MINION_W / 2 - 12, MINION_H / 2 - 14);
    this.#attack = makeNumber(0, 26);
    this.#attack.position.copyFrom(atk.position);
    this.#health = makeNumber(0, 26);
    this.#health.position.copyFrom(hp.position);
    this.addChild(
      this.#glow,
      this.#guard,
      this.#body,
      this.#frost,
      this.#shield,
      this.#name,
      atk,
      hp,
      this.#attack,
      this.#health,
      this.#icons,
    );
    this.hitArea = new Rectangle(-MINION_W / 2, -MINION_H / 2, MINION_W, MINION_H);
    this.update(entity);
  }

  update(e: Entity): void {
    const has = (k: Keyword) => e.keywords.includes(k);
    this.#attack.text = String(e.attack);
    this.#attack.tint = statColor(e.attack, this.#card.attack ?? 0);
    this.#health.text = String(e.health);
    this.#health.tint = statColor(e.health, this.#card.health ?? 0, e.health < e.maxHealth);

    this.#guard.clear();
    if (has('guard')) {
      // Guard: a thick outer border (04-cards.md §6).
      this.#guard
        .roundRect(-MINION_W / 2 - 9, -MINION_H / 2 - 9, MINION_W + 18, MINION_H + 18, 28)
        .fill(COLORS.guard)
        .stroke({ width: 2, color: 0x10131c });
    }
    this.#shield.clear();
    if (has('divine_shield')) {
      this.#shield
        .roundRect(-MINION_W / 2 - 4, -MINION_H / 2 - 4, MINION_W + 8, MINION_H + 8, 26)
        .stroke({ width: 5, color: COLORS.shield, alpha: 0.9 });
    }
    this.#frost.clear();
    if (e.frozen) {
      this.#frost
        .roundRect(-MINION_W / 2, -MINION_H / 2, MINION_W, MINION_H, 22)
        .fill({ color: COLORS.frozen, alpha: 0.35 });
    }
    this.#body.alpha = has('stealth') ? 0.45 : 1;
    this.#icons.set(minionIcons(e, this.#card), e.spellDamage);
  }

  setGlow(glow: Glow): void {
    drawGlow(this.#glow, glow, (g) =>
      g.roundRect(-MINION_W / 2 - 14, -MINION_H / 2 - 14, MINION_W + 28, MINION_H + 28, 32),
    );
  }
}

// ---------------------------------------------------------------------------
// Hero, hero power, mana, deck, buttons
// ---------------------------------------------------------------------------

export class HeroView extends Container {
  readonly entityUid: number;
  readonly #glow = new Graphics();
  readonly #frost = new Graphics();
  readonly #health: BitmapText;

  constructor(uid: number, label: string, color: number) {
    super();
    this.entityUid = uid;
    const body = new Graphics()
      .circle(0, 0, HERO_R)
      .fill(color)
      .stroke({ width: 4, color: 0x10131c });
    const name = makeText(label, { fontSize: 20, fontWeight: 'bold' });
    const hp = badge(COLORS.health, 26);
    hp.position.set(HERO_R * 0.75, HERO_R * 0.65);
    this.#health = makeNumber(30, 30);
    this.#health.position.copyFrom(hp.position);
    this.addChild(this.#glow, body, this.#frost, name, hp, this.#health);
    this.hitArea = new Rectangle(-HERO_R, -HERO_R, HERO_R * 2, HERO_R * 2);
  }

  update(e: Entity): void {
    this.#health.text = String(e.health);
    this.#health.tint = statColor(e.health, e.maxHealth, e.health < e.maxHealth);
    this.#frost.clear();
    if (e.frozen) this.#frost.circle(0, 0, HERO_R).fill({ color: COLORS.frozen, alpha: 0.35 });
  }

  setGlow(glow: Glow): void {
    drawGlow(this.#glow, glow, (g) => g.circle(0, 0, HERO_R + 10));
  }
}

export class HeroPowerView extends Container {
  readonly #glow = new Graphics();
  readonly #body = new Graphics();

  constructor(cost: number) {
    super();
    this.#body.circle(0, 0, HERO_POWER_R).fill(0x55607f).stroke({ width: 3, color: 0x10131c });
    const label = makeText('Jab', { fontSize: 16, fontWeight: 'bold' });
    label.position.set(0, 6);
    const costBadge = badge(COLORS.cost, 16);
    costBadge.position.set(0, -HERO_POWER_R + 2);
    const costText = makeNumber(cost, 20);
    costText.position.copyFrom(costBadge.position);
    this.addChild(this.#glow, this.#body, label, costBadge, costText);
    this.hitArea = new Rectangle(
      -HERO_POWER_R,
      -HERO_POWER_R - 16,
      HERO_POWER_R * 2,
      HERO_POWER_R * 2 + 16,
    );
  }

  update(used: boolean, glow: Glow): void {
    this.#body.alpha = used ? 0.35 : 1;
    this.setGlow(glow);
  }

  setGlow(glow: Glow): void {
    drawGlow(this.#glow, glow, (g) => g.circle(0, 0, HERO_POWER_R + 8));
  }
}

export class ManaView extends Container {
  readonly #crystals = new Graphics();
  readonly #label: BitmapText;

  constructor() {
    super();
    this.#label = makeNumber('0/0', 30);
    this.#label.position.set(-40, 0);
    this.addChild(this.#crystals, this.#label);
  }

  update(current: number, max: number): void {
    this.#label.text = `${current}/${max}`;
    this.#crystals.clear();
    for (let i = 0; i < 10; i++) {
      const x = 20 + i * 30;
      if (i < max) {
        this.#crystals
          .poly([x, -14, x + 12, 0, x, 14, x - 12, 0])
          .fill(i < current ? COLORS.manaFull : COLORS.manaEmpty);
      } else {
        this.#crystals
          .poly([x, -14, x + 12, 0, x, 14, x - 12, 0])
          .stroke({ width: 2, color: COLORS.manaEmpty });
      }
    }
  }
}

export class DeckView extends Container {
  readonly #count: BitmapText;
  readonly #stack = new Graphics();

  constructor() {
    super();
    this.#count = makeNumber(30, 30);
    this.#count.position.set(0, 0);
    const label = makeText('Deck', { fontSize: 14, fill: COLORS.muted });
    label.position.set(0, 64);
    this.addChild(this.#stack, this.#count, label);
  }

  get countText(): string {
    return this.#count.text;
  }

  update(count: number): void {
    this.#count.text = String(count);
    this.#stack.clear();
    const layers = Math.min(4, Math.ceil(count / 8));
    for (let i = layers - 1; i >= 0; i--) {
      this.#stack
        .roundRect(-40 + i * 3, -52 - i * 3, 80, 104, 8)
        .fill(COLORS.cardBack)
        .stroke({ width: 2, color: COLORS.laneEdge });
    }
    if (count === 0)
      this.#stack
        .roundRect(-40, -52, 80, 104, 8)
        .stroke({ width: 2, color: COLORS.health, alpha: 0.6 });
  }
}

export class ButtonView extends Container {
  readonly #body = new Graphics();
  readonly #label: Text;
  readonly #w: number;
  readonly #h: number;

  constructor(label: string, w: number, h: number) {
    super();
    this.#w = w;
    this.#h = h;
    this.#label = makeText(label, { fontSize: 22, fontWeight: 'bold' });
    this.addChild(this.#body, this.#label);
    this.hitArea = new Rectangle(-w / 2, -h / 2, w, h);
  }

  update(label: string, enabled: boolean): void {
    this.#label.text = label;
    this.#label.style.fill = enabled ? COLORS.buttonText : COLORS.muted;
    this.#body
      .clear()
      .roundRect(-this.#w / 2, -this.#h / 2, this.#w, this.#h, 14)
      .fill(enabled ? COLORS.button : COLORS.buttonDisabled);
    this.eventMode = enabled ? 'static' : 'none';
    this.cursor = enabled ? 'pointer' : 'default';
  }
}

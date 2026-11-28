import type { CardDefinition, Entity, Keyword } from '@card-game/engine';
import { Container, Graphics, Rectangle, type BitmapText, type Text } from 'pixi.js';
import { CARD_H, CARD_W, HERO_POWER_R, HERO_R, MINION_H, MINION_W } from './board-layout.ts';
import { typeLine } from './card-text.ts';
import { cardIcons, minionIcons } from './effect-icons.ts';
import { IconRow } from './icon-badge.ts';
import { makeNumber, makeRulesText, makeText } from './text.ts';
import { COLORS, frameColor } from './theme.ts';

/** `lethal`: a target that the aimed attack or spell would kill. */
export type Glow = 'none' | 'playable' | 'target' | 'selected' | 'lethal';

const GLOW_COLOR: Record<Exclude<Glow, 'none'>, number> = {
  playable: COLORS.playable,
  target: COLORS.target,
  selected: COLORS.selected,
  lethal: COLORS.lethal,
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
    this.addChild(
      new Graphics()
        .roundRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 12)
        .fill(frameColor(card))
        .stroke({ width: 3, color: 0x10131c }),
      new Graphics()
        .roundRect(-CARD_W / 2 + 8, -6, CARD_W - 16, 2, 1)
        .fill({ color: COLORS.muted, alpha: 0.4 }),
    );

    const name = makeText(card.name, { fontSize: 17, fontWeight: 'bold' });
    name.position.set(0, -42);
    const type = makeText(typeLine(card), {
      fontSize: 12,
      fill: COLORS.muted,
    });
    type.position.set(0, -20);
    // Long texts shrink; minions also need room for the stat badges.
    const size = card.text.length > 95 ? 11 : card.text.length > 60 ? 12 : 14;
    const rules = makeRulesText(card.text, CARD_W - 20, size);
    rules.position.set(0, card.type === 'minion' ? 34 : 46);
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

/** What a board character shows about its attached Trap; `name` only for the Trap's owner. */
export type TrapMark = { name: string | null } | null;

/** The small face-down card with a lock on a trapped character. */
class TrapToken extends Container {
  #key = '';

  constructor() {
    super();
    this.eventMode = 'none';
  }

  set(mark: TrapMark): void {
    const key = mark ? `t:${mark.name ?? ''}` : '';
    if (key === this.#key) return;
    this.#key = key;
    this.removeChildren().forEach((c) => c.destroy({ children: true }));
    if (!mark) return;
    this.addChild(
      new Graphics()
        .roundRect(-15, -20, 30, 40, 5)
        .fill(COLORS.trapFrame)
        .stroke({ width: 2.5, color: 0xe0b36a })
        .roundRect(-8, -2, 16, 13, 3)
        .fill(0xe0b36a)
        .moveTo(-5, -2)
        .lineTo(-5, -7)
        .quadraticCurveTo(0, -14, 5, -7)
        .lineTo(5, -2)
        .stroke({ width: 2.5, color: 0xe0b36a }),
    );
    if (mark.name) {
      const label = makeText(mark.name, {
        fontSize: 12,
        fontWeight: 'bold',
        stroke: { color: 0x10131c, width: 4 },
      });
      label.position.set(0, 29);
      this.addChild(label);
    }
  }
}

/** Shown over a minion that would die. */
function skullBadge(): Graphics {
  const g = new Graphics()
    .circle(0, 0, 30)
    .fill({ color: COLORS.lethal, alpha: 0.9 })
    .stroke({ width: 3, color: 0x10131c })
    .circle(0, -4, 15)
    .roundRect(-8.5, 5, 17, 12, 3)
    .fill(0xffffff)
    .circle(-5.5, -4, 4)
    .circle(5.5, -4, 4)
    .fill(0x2b0d0d);
  g.position.set(0, 14);
  g.visible = false;
  g.eventMode = 'none';
  return g;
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
  readonly #trap = new TrapToken();
  readonly #skull = skullBadge();
  readonly #card: CardDefinition;

  constructor(entity: Entity, card: CardDefinition) {
    super();
    this.entityUid = entity.uid;
    this.#card = card;
    this.#body
      .roundRect(-MINION_W / 2, -MINION_H / 2, MINION_W, MINION_H, 22)
      .fill(frameColor(card))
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
    this.#trap.position.set(0, 30);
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
      this.#trap,
      this.#skull,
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

  setTrap(mark: TrapMark): void {
    this.#trap.set(mark);
  }

  setGlow(glow: Glow): void {
    this.#skull.visible = glow === 'lethal';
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
  readonly #name: Text;
  readonly #body: Graphics;
  readonly #trap = new TrapToken();

  constructor(uid: number, label: string, color: number) {
    super();
    this.entityUid = uid;
    this.#body = new Graphics()
      .circle(0, 0, HERO_R)
      .fill(color)
      .stroke({ width: 4, color: 0x10131c });
    this.#name = makeText('', { fontSize: 24, fontWeight: 'bold' });
    const owner = makeText(label, { fontSize: 15, fill: COLORS.text });
    owner.position.set(0, 24);
    this.#name.position.set(0, -4);
    this.#trap.position.set(-HERO_R * 0.8, HERO_R * 0.45);
    const hp = badge(COLORS.health, 26);
    hp.position.set(HERO_R * 0.75, HERO_R * 0.65);
    this.#health = makeNumber(30, 30);
    this.#health.position.copyFrom(hp.position);
    this.addChild(
      this.#glow,
      this.#body,
      this.#frost,
      this.#name,
      owner,
      hp,
      this.#health,
      this.#trap,
    );
    this.hitArea = new Rectangle(-HERO_R, -HERO_R, HERO_R * 2, HERO_R * 2);
  }

  update(e: Entity): void {
    this.#health.text = String(e.health);
    this.#health.tint = statColor(e.health, e.maxHealth, e.health < e.maxHealth);
    this.#frost.clear();
    if (e.frozen) this.#frost.circle(0, 0, HERO_R).fill({ color: COLORS.frozen, alpha: 0.35 });
    this.#body.alpha = e.keywords.includes('stealth') ? 0.35 : 1;
  }

  /** The class name, or nothing in classless mode. */
  setClassName(name: string): void {
    this.#name.text = name;
  }

  setTrap(mark: TrapMark): void {
    this.#trap.set(mark);
  }

  setGlow(glow: Glow): void {
    drawGlow(this.#glow, glow, (g) => g.circle(0, 0, HERO_R + 10));
  }
}

export class HeroPowerView extends Container {
  readonly #glow = new Graphics();
  readonly #body = new Graphics();

  readonly #label: Text;
  readonly #cost: BitmapText;

  constructor() {
    super();
    this.#body.circle(0, 0, HERO_POWER_R).fill(0x55607f).stroke({ width: 3, color: 0x10131c });
    this.#label = makeText('', {
      fontSize: 16,
      fontWeight: 'bold',
      align: 'center',
      wordWrap: true,
      wordWrapWidth: HERO_POWER_R * 2 - 8,
      lineHeight: 18,
    });
    this.#label.position.set(0, 6);
    const costBadge = badge(COLORS.cost, 16);
    costBadge.position.set(0, -HERO_POWER_R + 2);
    this.#cost = makeNumber(0, 20);
    this.#cost.position.copyFrom(costBadge.position);
    this.addChild(this.#glow, this.#body, this.#label, costBadge, this.#cost);
    this.hitArea = new Rectangle(
      -HERO_POWER_R,
      -HERO_POWER_R - 16,
      HERO_POWER_R * 2,
      HERO_POWER_R * 2 + 16,
    );
  }

  setPower(name: string, cost: number): void {
    this.#label.text = name;
    this.#cost.text = String(cost);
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

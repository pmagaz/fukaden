import type { CardDefinition, Entity, Keyword } from '@card-game/engine';
import {
  Assets,
  Container,
  Graphics,
  Matrix,
  NineSliceSprite,
  Rectangle,
  type BitmapText,
  type DestroyOptions,
  type Renderer,
  type Text,
  Texture,
} from 'pixi.js';
import { BUTTON_ART } from '../button-art.ts';
import { cardArtCrop, cardArtUrl } from '../card-art.ts';
import { CARD_BACK_IDS, type CardBackId } from '../card-backs.ts';
import {
  HERO_CROP,
  heroArtUrl,
  POWER_CROP,
  powerArtUrl,
  powerOwner,
  type Crop,
} from '../hero-art.ts';
import { isBoss, type HeroId } from '../game-data.ts';
import { BentCard } from './bent-card.ts';
import { Paper } from './paper.ts';
import { cardBackContext } from './card-back.ts';
import { drawCrest, drawLantern, drawPictureSheet, drawSheet, nameShade } from './art.ts';
import {
  CARD_H,
  HAND_SCALE,
  CARD_W,
  HERO_POWER_R,
  HERO_R,
  MINION_H,
  MINION_W,
  DECK_STEP,
  deckLayers,
} from './board-layout.ts';
import { typeLine } from './card-text.ts';
import { termsInText, type TermId } from './card-terms.ts';
import { cardIcons, minionIcons } from './effect-icons.ts';
import { drawShuriken, IconRow } from './icon-badge.ts';
import { cardTop } from './patterns.ts';
import { makeNumber, makeRulesText, makeStat, makeText } from './text.ts';
import { COLORS, frameColor, paperColor } from './theme.ts';
import type { Outline } from './wounds.ts';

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

/** A small paper disc with a coloured rim; the number on it is ink. */
function badge(rim: number, radius: number): Graphics {
  return new Graphics().circle(0, 0, radius).fill(COLORS.paper).stroke({ width: 2.5, color: rim });
}

/**
 * Calls `draw` with the picture: at once if it is loaded, otherwise when it is, unless the view has
 * moved on by then.
 */
function loadArt(url: string, wanted: () => boolean, draw: (texture: Texture) => void): void {
  if (Assets.cache.has(url)) {
    draw(Assets.get<Texture>(url));
    return;
  }
  Assets.load<Texture>({ src: url, data: { autoGenerateMipmaps: true } }).then(
    (texture) => {
      if (wanted()) draw(texture);
    },
    (error: unknown) => console.error('picture failed to load', error),
  );
}

/** Loads pictures ahead, so that they are there when a card is first drawn. */
export async function preloadArt(urls: readonly string[]): Promise<void> {
  await Promise.allSettled(
    urls.map((src) => Assets.load<Texture>({ src, data: { autoGenerateMipmaps: true } })),
  );
}

/** A name on a picture. */
const NAME_ON_PICTURE = { color: COLORS.ink, width: 3, join: 'round' } as const;

/** Size of the icon badges on a minion, compared with those on a card. */
const MINION_ICON_SCALE = 1.04;

/** Distance of a stat badge from the edges of its card or minion. */
const STAT_R = 13;
const STAT_INSET = 19;

/** Stat colour: red when damaged or lowered, green when above the printed value (04-cards.md §6). */
export function statColor(current: number, base: number, damaged = false): number {
  if (damaged) return COLORS.damaged;
  if (current > base) return COLORS.buffed;
  return COLORS.ink;
}

// ---------------------------------------------------------------------------
// Hand card
// ---------------------------------------------------------------------------

/** How far a card in the hand's grip leans, per unit of its bend. */
const LEAN = 10;

/** Height of the picture on a card that has one. */
const PICTURE_H = 108;

/** A card face or a card back. */
export class CardView extends Container {
  readonly entityUid: number;
  /** Everything that is drawn; out of the scene while the card is bent. */
  readonly #flat = new Container();
  #bent: BentCard | null = null;
  readonly #paper = new Paper();
  #lift = 0;
  #shownGlow: Glow = 'none';
  #last = { x: 0, y: 0 };
  readonly #glow = new Graphics();
  #icons: IconRow | null = null;
  #rules: Text | null = null;
  #terms: TermId[] = [];

  /** `back`: what shows when there is no face. */
  constructor(uid: number, card: CardDefinition | null, back: CardBackId = CARD_BACK_IDS[0]) {
    super();
    this.entityUid = uid;
    this.addChild(this.#flat);
    this.#flat.addChild(this.#glow);
    if (card) this.#buildFace(card);
    else this.#flat.addChild(new Graphics(cardBackContext(back)));
    this.setLifted(false);
  }

  /**
   * A lifted card keeps catching the pointer all the way below itself. Otherwise lifting it would
   * move it off a pointer near the bottom of the screen, drop it, and lift it again forever.
   */
  setLifted(lifted: boolean): void {
    const below = lifted ? CARD_H * 3 : 0;
    // The icons on the top edge stick out.
    const above = lifted ? 16 : 0;
    this.hitArea = new Rectangle(-CARD_W / 2, -CARD_H / 2 - above, CARD_W, CARD_H + above + below);
  }

  /** What the face says at a local point: one icon, or everything named in the rules text. */
  termsAt(x: number, y: number): readonly TermId[] {
    const icon = this.#icons?.nameAt(x, y);
    if (icon) return [icon];
    const rules = this.#rules;
    if (!rules || Math.abs(x) > CARD_W / 2) return [];
    return Math.abs(y - rules.y) <= rules.height / 2 + 4 ? this.#terms : [];
  }

  setGlow(glow: Glow): void {
    drawGlow(this.#glow, glow, (g) =>
      g.roundRect(-CARD_W / 2 - 4, -CARD_H / 2 - 4, CARD_W + 8, CARD_H + 8, 14),
    );
    if (glow !== this.#shownGlow) this.#bent?.paint();
    this.#shownGlow = glow;
  }

  /**
   * From now on the card bends as it moves (`carry` on every frame). `scale`: the size it is seen
   * at on the screen, at its largest; the card's own by default.
   */
  startBending(
    renderer: Renderer,
    scale = Math.hypot(this.worldTransform.a, this.worldTransform.b),
  ): void {
    if (this.#bent) return;
    // As sharp as the card itself.
    const resolution = Math.min(4, Math.max(1, renderer.resolution * scale * 1.15));
    this.removeChild(this.#flat);
    this.#bent = new BentCard(this.#flat, renderer, resolution);
    this.addChild(this.#bent);
    this.#last = { x: this.x, y: this.y };
  }

  /** One frame. False when the card was put down and has come to rest: it is flat again. */
  carry(dt: number, held: boolean): boolean {
    const bent = this.#bent;
    if (!bent) return false;
    if (dt <= 0) return true;
    const [vx, vy] = [(this.x - this.#last.x) / dt, (this.y - this.#last.y) / dt];
    this.#last = { x: this.x, y: this.y };
    // The speed as the turned card feels it.
    const [cos, sin] = [Math.cos(this.rotation), Math.sin(this.rotation)];
    this.#paper.step(dt, vx * cos + vy * sin, vy * cos - vx * sin);
    // It leans with the swing, and straightens up when the hand stops.
    if (held) this.rotation += (-this.#paper.x * LEAN - this.rotation) * Math.min(1, dt * 14);
    this.#lift += ((held ? 1 : 0) - this.#lift) * Math.min(1, dt * 12);
    if (!held && this.#paper.resting && this.#lift < 0.02) {
      this.#flatten();
      return false;
    }
    bent.bend(this.#paper, this.#lift);
    return true;
  }

  #flatten(): void {
    if (!this.#bent) return;
    this.#bent.destroy();
    this.#bent = null;
    this.addChildAt(this.#flat, 0);
  }

  override destroy(options?: DestroyOptions): void {
    this.#flatten();
    super.destroy(options);
  }

  #buildFace(card: CardDefinition): void {
    const sheet = new Graphics();
    const color = frameColor(card);
    const look = { paper: paperColor(card), color, top: cardTop(card) };
    const url = cardArtUrl(card);
    drawSheet(sheet, CARD_W, CARD_H, 12, url ? PICTURE_H : 42, look);
    if (!url) sheet.roundRect(-CARD_W / 2 + 12, -8, CARD_W - 24, 2, 1).fill({ color, alpha: 0.7 });
    this.#flat.addChild(sheet);
    if (url) {
      loadArt(
        url,
        () => !sheet.destroyed,
        (texture) => {
          const crop = cardArtCrop(card, { w: CARD_W, h: PICTURE_H }, texture);
          drawPictureSheet(sheet.clear(), CARD_W, CARD_H, 12, PICTURE_H, look, { texture, crop });
          this.#bent?.paint();
        },
      );
    }
    const name = makeText(card.name, {
      fontSize: 16,
      fontWeight: 'bold',
      fill: url ? COLORS.text : COLORS.ink,
      ...(url ? { stroke: NAME_ON_PICTURE } : {}),
    });
    if (name.width > CARD_W - 14) name.scale.set((CARD_W - 14) / name.width);
    name.position.set(0, url ? -11 : -42);
    const type = makeText(typeLine(card), {
      fontSize: url ? 11 : 12,
      fill: COLORS.inkMuted,
    });
    type.position.set(0, url ? 17 : -20);
    // Long texts shrink; minions also need room for the stat badges.
    const long = card.text.length > 60;
    const size = card.text.length > 95 ? 11 : long ? 12 : 14;
    const sizeBelowPicture = long ? 11 : 12;
    const rules = makeRulesText(card.text, CARD_W - 20, url ? sizeBelowPicture : size, COLORS.ink);
    if (url) rules.position.set(0, card.type === 'minion' ? 52 : 61);
    else rules.position.set(0, card.type === 'minion' ? 34 : 46);
    this.#flat.addChild(name, type, rules);

    const icons = new IconRow(CARD_W - 44);
    icons.set(cardIcons(card), card.spellDamage);
    icons.position.set(18, -CARD_H / 2 + 2);
    this.#flat.addChild(icons);
    this.#icons = icons;
    this.#rules = rules;
    this.#terms = termsInText(card.text);

    const cost = badge(COLORS.ink, STAT_R);
    cost.position.set(-CARD_W / 2 + STAT_INSET, -CARD_H / 2 + STAT_INSET);
    const costText = makeStat(card.cost);
    costText.position.copyFrom(cost.position);
    this.#flat.addChild(cost, costText);

    if (card.type === 'minion') {
      const atk = badge(COLORS.attack, STAT_R);
      atk.position.set(-CARD_W / 2 + STAT_INSET, CARD_H / 2 - STAT_INSET);
      const hp = badge(COLORS.health, STAT_R);
      hp.position.set(CARD_W / 2 - STAT_INSET, CARD_H / 2 - STAT_INSET);
      const atkText = makeStat(card.attack ?? 0);
      atkText.position.copyFrom(atk.position);
      const hpText = makeStat(card.health ?? 0);
      hpText.position.copyFrom(hp.position);
      this.#flat.addChild(atk, hp, atkText, hpText);
    }
  }
}

/** What a board character shows about its attached Trap; `name` only for the Trap's owner. */
export type TrapMark = { name: string | null } | null;

/** The small face-down card with a shuriken on a trapped character. */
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
        .stroke({ width: 2.5, color: COLORS.trapEdge }),
      drawShuriken(new Graphics(), 13, COLORS.trapEdge, COLORS.trapFrame),
    );
    if (mark.name) {
      const label = makeText(mark.name, {
        fontSize: 12,
        fontWeight: 'bold',
        stroke: { color: COLORS.ink, width: 4 },
      });
      label.position.set(0, 29);
      this.addChild(label);
    }
  }

  /** Is a point in the parent's units on the token? */
  hit(x: number, y: number): boolean {
    return this.#key !== '' && Math.abs(x - this.x) <= 17 && Math.abs(y - this.y) <= 22;
  }
}

/** Shown over a minion that would die. */
function skullBadge(): Graphics {
  const g = new Graphics()
    .circle(0, 0, 30)
    .fill({ color: COLORS.lethal, alpha: 0.9 })
    .stroke({ width: 3, color: COLORS.ink })
    .circle(0, -4, 15)
    .roundRect(-8.5, 5, 17, 12, 3)
    .fill(COLORS.white)
    .circle(-5.5, -4, 4)
    .circle(5.5, -4, 4)
    .fill(COLORS.ink);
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
  readonly #attack: Text;
  readonly #health: Text;
  readonly #icons = new IconRow(MINION_W / MINION_ICON_SCALE);
  readonly #trap = new TrapToken();
  readonly #skull = skullBadge();
  readonly #card: CardDefinition;
  #holes: Graphics[] = [];

  constructor(entity: Entity, card: CardDefinition) {
    super();
    this.entityUid = entity.uid;
    this.#card = card;
    const look = { paper: paperColor(card), color: frameColor(card), top: cardTop(card) };
    drawSheet(this.#body, MINION_W, MINION_H, 22, 34, look);
    this.#name = makeText(card.name, {
      fontSize: 16,
      fontWeight: 'bold',
      fill: COLORS.ink,
      wordWrap: true,
      wordWrapWidth: MINION_W - 14,
      align: 'center',
    });
    this.#name.position.set(0, -18);
    this.#trap.position.set(0, 30);
    const url = cardArtUrl(card);
    if (url) {
      loadArt(
        url,
        () => !this.destroyed,
        (texture) => this.#drawPicture(look, texture),
      );
    }
    this.#icons.position.set(0, -MINION_H / 2);
    this.#icons.scale.set(MINION_ICON_SCALE);
    const atk = badge(COLORS.attack, STAT_R + 1);
    atk.position.set(-MINION_W / 2 + STAT_INSET, MINION_H / 2 - STAT_INSET);
    const hp = badge(COLORS.health, STAT_R + 1);
    hp.position.set(MINION_W / 2 - STAT_INSET, MINION_H / 2 - STAT_INSET);
    this.#attack = makeStat(0, 19);
    this.#attack.position.copyFrom(atk.position);
    this.#health = makeStat(0, 19);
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

  get cardId(): string {
    return this.#card.id;
  }

  #drawPicture(look: Parameters<typeof drawSheet>[5], texture: Texture): void {
    const box = { w: MINION_W, h: MINION_H };
    const crop = cardArtCrop(this.#card, box, texture);
    drawPictureSheet(this.#body.clear(), box.w, box.h, 22, box.h, look, { texture, crop });
    // The name below the face, on one line; the Trap between the two stats.
    const name = this.#name;
    name.style.wordWrap = false;
    name.style.fill = COLORS.text;
    name.style.stroke = NAME_ON_PICTURE;
    name.scale.set(Math.min(1, (MINION_W - 14) / name.width));
    name.position.set(0, 25);
    this.#trap.position.set(0, 56);
  }

  update(e: Entity): void {
    const has = (k: Keyword) => e.keywords.includes(k);
    this.#attack.text = String(e.attack);
    const printed = this.#card.attack ?? 0;
    this.#attack.tint = statColor(e.attack, printed, e.attack < printed);
    this.#health.text = String(e.health);
    this.#health.tint = statColor(e.health, this.#card.health ?? 0, e.health < e.maxHealth);

    this.#guard.clear();
    if (has('guard')) {
      // Guard: a thick outer border (04-cards.md §6).
      this.#guard
        .roundRect(-MINION_W / 2 - 9, -MINION_H / 2 - 9, MINION_W + 18, MINION_H + 18, 28)
        .fill(COLORS.guard)
        .stroke({ width: 2, color: COLORS.ink });
    }
    this.#shield.clear();
    if (has('omamori')) {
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

  /** Shows only the part inside an outline. */
  keepOnly(outline: Outline): void {
    const mask = new Graphics().poly(outline).fill(COLORS.white);
    this.addChild(mask);
    this.mask = mask;
  }

  /** Holes right through the minion, with torn edges and cracks. */
  punch(holes: readonly Outline[]): void {
    this.mend();
    const mask = new Graphics();
    const edges = new Graphics();
    for (const hole of holes) {
      mask.poly(hole).fill(COLORS.white);
      let [cx, cy] = [0, 0];
      const n = hole.length / 2;
      for (let i = 0; i < n; i++) {
        cx += (hole[i * 2] ?? 0) / n;
        cy += (hole[i * 2 + 1] ?? 0) / n;
      }
      for (let i = 0; i < n; i += 2) {
        const [x, y] = [hole[i * 2] ?? 0, hole[i * 2 + 1] ?? 0];
        const reach = i % 4 === 0 ? 0.75 : 0.35;
        edges.moveTo(x, y).lineTo(x + (x - cx) * reach, y + (y - cy) * reach);
      }
      edges.stroke({ width: 1.5, color: COLORS.ink, alpha: 0.7 });
      edges.poly(hole).stroke({ width: 3, color: COLORS.ink });
    }
    this.#holes = [edges, mask];
    this.addChild(edges, mask);
    this.setMask({ mask, inverse: true });
  }

  /** Undoes `punch`. */
  mend(): void {
    if (this.#holes.length === 0) return;
    this.mask = null;
    for (const g of this.#holes) g.destroy();
    this.#holes = [];
  }

  /** The icon or Trap token at a local point. */
  termsAt(x: number, y: number): readonly TermId[] {
    const icon = this.#icons.nameAt(x, y);
    if (icon) return [icon];
    return this.#trap.hit(x, y) ? ['on_enemy_attack'] : [];
  }

  setGlow(glow: Glow): void {
    this.#skull.visible = glow === 'lethal';
    drawGlow(this.#glow, glow, (g) =>
      g.roundRect(-MINION_W / 2 - 14, -MINION_H / 2 - 14, MINION_W + 28, MINION_H + 28, 32),
    );
  }
}

// ---------------------------------------------------------------------------
// Hero, hero power, spirit, deck, buttons
// ---------------------------------------------------------------------------

/** Fills a circle around the origin with part of a picture. */
function drawArt(g: Graphics, texture: Texture, crop: Crop, radius: number): void {
  const scale = radius / (crop.r * texture.width);
  const at = new Matrix()
    .scale(scale, scale)
    .translate(-crop.x * texture.width * scale, -crop.y * texture.width * scale);
  g.circle(0, 0, radius).fill({ texture, matrix: at, textureSpace: 'global' });
}

export class HeroView extends Container {
  readonly entityUid: number;
  readonly #glow = new Graphics();
  readonly #frost = new Graphics();
  readonly #health: Text;
  readonly #name: Text;
  readonly #body: Graphics;
  readonly #crest = new Graphics();
  readonly #portrait = new Graphics();
  readonly #owner: Text;
  #hero: HeroId | null | undefined;
  readonly #color: number;
  readonly #trap = new TrapToken();

  constructor(uid: number, label: string, color: number) {
    super();
    this.entityUid = uid;
    this.#body = new Graphics()
      .circle(0, 0, HERO_R)
      .fill(color)
      .stroke({ width: 2, color: COLORS.laneEdge });
    this.#color = color;
    this.#crest.position.set(0, -28);
    this.#crest.scale.set(0.92);
    this.#name = makeText('', { fontSize: 23, fontWeight: 'bold' });
    this.#owner = makeText(label, { fontSize: 14, fill: COLORS.muted });
    this.#owner.position.set(0, 40);
    this.#name.position.set(0, 16);
    this.#trap.position.set(-HERO_R * 0.8, HERO_R * 0.45);
    const hp = badge(COLORS.health, 18);
    hp.position.set(HERO_R * 1.02, HERO_R * 0.55);
    this.#health = makeStat(30, 22);
    this.#health.position.copyFrom(hp.position);
    this.addChild(
      this.#glow,
      this.#body,
      this.#crest,
      this.#portrait,
      this.#frost,
      this.#name,
      this.#owner,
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
    this.#portrait.alpha = this.#body.alpha;
  }

  /** The portrait, or the crest in classless mode and until it is loaded. */
  setHero(hero: HeroId | null, name: string): void {
    this.#name.text = name;
    if (hero === this.#hero) return;
    this.#hero = hero;
    const cls = hero === null || isBoss(hero) ? null : hero;
    drawCrest(this.#crest.clear(), cls, COLORS.paper, this.#color);
    this.#crest.visible = true;
    this.#portrait.clear();
    const url = heroArtUrl(hero);
    if (hero === null || url === null) return;
    loadArt(
      url,
      () => !this.destroyed && this.#hero === hero,
      (texture) => this.#drawPortrait(hero, texture),
    );
  }

  #drawPortrait(hero: HeroId, texture: Texture): void {
    drawArt(this.#portrait, texture, HERO_CROP[hero], HERO_R);
    this.#portrait
      .circle(0, 0, HERO_R)
      // Darker towards the bottom, where the name is.
      .fill(nameShade(0.5, 0.74))
      .circle(0, 0, HERO_R)
      .stroke({ width: 4, color: COLORS.white });
    this.#crest.visible = false;
    this.#name.position.y = 23;
    this.#owner.position.y = 43;
  }

  setTrap(mark: TrapMark): void {
    this.#trap.set(mark);
  }

  /** The Trap token at a local point. */
  termsAt(x: number, y: number): readonly TermId[] {
    return this.#trap.hit(x, y) ? ['on_enemy_attack'] : [];
  }

  setGlow(glow: Glow): void {
    drawGlow(this.#glow, glow, (g) => g.circle(0, 0, HERO_R + 10));
  }
}

/** Labels that lie on the painted table. */
const LABEL_OUTLINE = { color: COLORS.ink, width: 4, join: 'round' } as const;

export class HeroPowerView extends Container {
  readonly #glow = new Graphics();
  readonly #body = new Graphics();
  readonly #picture = new Graphics();
  #powerId: string | undefined;

  readonly #label: Text;
  readonly #cost: Text;

  constructor() {
    super();
    this.#body
      .circle(0, 0, HERO_POWER_R)
      .fill(COLORS.heroPower)
      .stroke({ width: 2, color: COLORS.laneEdge });
    this.#label = makeText('', {
      fontSize: 16,
      fontWeight: 'bold',
      align: 'center',
      wordWrap: true,
      wordWrapWidth: HERO_POWER_R * 2 - 8,
      lineHeight: 18,
      stroke: LABEL_OUTLINE,
    });
    this.#label.position.set(0, 6);
    const costBadge = badge(COLORS.ink, STAT_R - 1);
    costBadge.position.set(0, -HERO_POWER_R + 2);
    this.#cost = makeStat(0, 16);
    this.#cost.position.copyFrom(costBadge.position);
    this.addChild(this.#glow, this.#body, this.#picture, this.#label, costBadge, this.#cost);
    this.hitArea = new Rectangle(
      -HERO_POWER_R,
      -HERO_POWER_R - 16,
      HERO_POWER_R * 2,
      HERO_POWER_R * 2 + 16,
    );
  }

  setPower(id: string, name: string, cost: number): void {
    this.#label.text = name;
    this.#cost.text = String(cost);
    if (id === this.#powerId) return;
    this.#powerId = id;
    this.#picture.clear();
    this.#label.anchor.set(0.5);
    this.#label.position.set(0, 6);
    this.#label.style.align = 'center';
    const owner = powerOwner(id);
    const url = powerArtUrl(owner);
    if (owner === null || url === null) return;
    loadArt(
      url,
      () => !this.destroyed && this.#powerId === id,
      (texture) => {
        drawArt(this.#picture, texture, POWER_CROP[owner], HERO_POWER_R);
        this.#picture.circle(0, 0, HERO_POWER_R).stroke({ width: 4, color: COLORS.white });
        // The name moves beside the picture.
        this.#label.anchor.set(0, 0.5);
        this.#label.position.set(HERO_POWER_R + 16, 0);
        this.#label.style.align = 'left';
      },
    );
  }

  update(used: boolean, glow: Glow): void {
    this.#body.alpha = used ? 0.35 : 1;
    this.#picture.alpha = this.#body.alpha;
    this.setGlow(glow);
  }

  setGlow(glow: Glow): void {
    drawGlow(this.#glow, glow, (g) => g.circle(0, 0, HERO_POWER_R + 8));
  }
}

export class SpiritView extends Container {
  readonly #lanterns = new Graphics();
  readonly #label: BitmapText;

  constructor() {
    super();
    this.#label = makeNumber('0/0', 24);
    this.#label.position.set(-40, 0);
    this.addChild(this.#lanterns, this.#label);
  }

  update(current: number, max: number): void {
    this.#label.text = `${current}/${max}`;
    this.#lanterns.clear();
    for (let i = 0; i < 10; i++) {
      drawLantern(this.#lanterns, 20 + i * 24, i >= max ? 'locked' : i < current ? 'lit' : 'spent');
    }
  }
}

const DECK_W = CARD_W * HAND_SCALE;
const DECK_H = CARD_H * HAND_SCALE;

export class DeckView extends Container {
  readonly #count: Text;
  readonly #stack = new Graphics();
  readonly #back = new Container();
  #shown: CardBackId | null = null;

  constructor() {
    super();
    this.#count = makeStat(30, 18);
    this.#count.position.set(0, DECK_H / 2);
    const plate = badge(COLORS.ink, 17);
    plate.position.copyFrom(this.#count.position);
    const label = makeText('Deck', {
      fontSize: 14,
      fontWeight: 'bold',
      stroke: LABEL_OUTLINE,
    });
    label.position.set(0, DECK_H / 2 + 31);
    this.addChild(this.#stack, this.#back, plate, this.#count, label);
  }

  get countText(): string {
    return this.#count.text;
  }

  setBack(back: CardBackId): void {
    if (back === this.#shown) return;
    this.#shown = back;
    this.#back.removeChildren().forEach((c) => c.destroy());
    const top = new Graphics(cardBackContext(back));
    top.scale.set(HAND_SCALE);
    this.#back.addChild(top);
  }

  update(count: number): void {
    this.#back.visible = count > 0;
    this.#count.text = String(count);
    this.#stack.clear();
    const layers = deckLayers(count);
    for (let i = layers - 1; i >= 1; i--) {
      this.#stack
        .roundRect(-DECK_W / 2 + i * DECK_STEP, -DECK_H / 2 - i * DECK_STEP, DECK_W, DECK_H, 9)
        .fill(COLORS.cardBack)
        .stroke({ width: 2, color: COLORS.ink });
    }
    if (count === 0)
      this.#stack
        .roundRect(-DECK_W / 2, -DECK_H / 2, DECK_W, DECK_H, 9)
        .stroke({ width: 2, color: COLORS.health, alpha: 0.6 });
  }
}

let panelTexture: Texture | null = null;

/** The End Turn picture without the white around it; one for all, as banners come and go. */
function panelOf(texture: Texture): Texture {
  if (panelTexture?.source !== texture.source) {
    const { x, y, w, h } = BUTTON_ART.panel;
    const frame = new Rectangle(
      x * texture.width,
      y * texture.height,
      w * texture.width,
      h * texture.height,
    );
    panelTexture = new Texture({ source: texture.source, frame });
  }
  return panelTexture;
}

/**
 * The End Turn picture as a panel of another shape, around its middle: the corners keep their shape,
 * the rest is squeezed. `size`: width of the whole picture, which the corners are in scale with.
 */
function makePanel(
  texture: Texture,
  w: number,
  h: number,
  size: number,
  radius: number,
): Container {
  const panel = panelOf(texture);
  const slice = BUTTON_ART.corner * texture.width;
  const scale = size / panel.width;
  const picture = new NineSliceSprite({
    texture: panel,
    leftWidth: slice,
    rightWidth: slice,
    topHeight: slice,
    bottomHeight: slice,
    width: w / scale,
    height: h / scale,
  });
  picture.scale.set(scale);
  picture.position.set(-w / 2, -h / 2);
  // The picture's corners are white outside the panel.
  const mask = new Graphics().roundRect(-w / 2, -h / 2, w, h, radius).fill(COLORS.ink);
  picture.mask = mask;
  const view = new Container();
  view.addChild(picture, mask);
  return view;
}

const BANNER_W = 660;
const BANNER_H = 150;
const BANNER_R = 20;
/** Keeps the gold frame clear of the text. */
const BANNER_PICTURE_W = 400;

/** The words that cross the board when the turn changes. */
export class BannerView extends Container {
  constructor(words: string) {
    super();
    const body = new Graphics()
      .roundRect(-BANNER_W / 2, -BANNER_H / 2, BANNER_W, BANNER_H, BANNER_R)
      .fill({ color: COLORS.panel, alpha: 0.85 });
    const label = makeText(words, { fontSize: 56, fontWeight: '800', stroke: NAME_ON_PICTURE });
    this.addChild(body, label);
    loadArt(
      BUTTON_ART.url,
      () => !this.destroyed,
      (texture) => {
        body.visible = false;
        const picture = makePanel(texture, BANNER_W, BANNER_H, BANNER_PICTURE_W, BANNER_R);
        this.addChildAt(picture, 0);
      },
    );
  }
}

const BUTTON_R = 10;
/** How much of the picture is left on a button that cannot be pressed. */
const BUTTON_OFF = 0.45;

export class ButtonView extends Container {
  readonly #glow = new Graphics();
  #picture: Container | null = null;
  readonly #body = new Graphics();
  readonly #label: Text;
  readonly #w: number;
  readonly #h: number;
  #enabled = false;

  constructor(label: string, w: number, h: number) {
    super();
    this.#w = w;
    this.#h = h;
    this.#label = makeText(label, { fontSize: 22, fontWeight: 'bold' });
    this.#glow
      .roundRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12, 15)
      .stroke({ width: 7, color: COLORS.endTurnReady });
    this.#glow.visible = false;
    this.addChild(this.#glow, this.#body, this.#label);
    this.hitArea = new Rectangle(-w / 2, -h / 2, w, h);
    loadArt(
      BUTTON_ART.url,
      () => !this.destroyed,
      (texture) => this.#drawPicture(texture),
    );
  }

  #drawPicture(texture: Texture): void {
    this.#picture = makePanel(texture, this.#w, this.#h, this.#w, BUTTON_R);
    this.addChildAt(this.#picture, this.getChildIndex(this.#label));
    this.#label.style.stroke = NAME_ON_PICTURE;
    this.#dim();
  }

  /** Whatever is behind the picture shows through it: the dark body of a disabled button. */
  #dim(): void {
    if (this.#picture) this.#picture.alpha = this.#enabled ? 1 : BUTTON_OFF;
  }

  /** A glow around the button; the caller may pulse it. */
  get glow(): Graphics {
    return this.#glow;
  }

  update(label: string, enabled: boolean): void {
    this.#label.text = label;
    this.#label.style.fill = enabled ? COLORS.buttonText : COLORS.muted;
    this.#body
      .clear()
      .roundRect(-this.#w / 2, -this.#h / 2, this.#w, this.#h, BUTTON_R)
      .fill(enabled ? COLORS.button : COLORS.buttonDisabled)
      .stroke({ width: 2, color: COLORS.buttonEdge, alpha: enabled ? 1 : 0.35 });
    this.eventMode = enabled ? 'static' : 'none';
    this.cursor = enabled ? 'pointer' : 'default';
    this.#enabled = enabled;
    this.#dim();
  }
}

const CLOCK_W = 200;
const CLOCK_LOW = 10;

/** Time left in the turn: a bar that shrinks and the seconds. */
export class ClockView extends Container {
  readonly #bar = new Graphics();
  readonly #label: Text;

  constructor() {
    super();
    this.eventMode = 'none';
    this.#label = makeText('', { fontSize: 16, fontWeight: 'bold' });
    this.#label.position.set(0, 18);
    this.addChild(this.#bar, this.#label);
  }

  update(seconds: number | null, limit: number): void {
    this.visible = seconds !== null;
    if (seconds === null) return;
    const low = seconds <= CLOCK_LOW;
    const color = low ? COLORS.timeLow : COLORS.buttonEdge;
    const w = CLOCK_W * Math.min(1, seconds / limit);
    this.#bar
      .clear()
      .roundRect(-CLOCK_W / 2, -3, CLOCK_W, 6, 3)
      .fill({ color: COLORS.ink, alpha: 0.45 });
    if (w > 0) this.#bar.roundRect(-CLOCK_W / 2, -3, w, 6, Math.min(3, w / 2)).fill(color);
    this.#label.text = String(seconds);
    this.#label.style.fill = low ? COLORS.timeLow : COLORS.text;
  }
}

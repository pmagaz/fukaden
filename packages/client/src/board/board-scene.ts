import type { CardBackId } from '../card-backs.ts';
import {
  TURN_SECONDS,
  type CardDb,
  type CardDefinition,
  type Entity,
  type FxStyle,
  type Keyword,
  type PlayerId,
  type PlayerView,
} from '@card-game/engine';
import { gsap } from 'gsap';
import {
  Container,
  Graphics,
  Rectangle,
  type DestroyOptions,
  type FederatedPointerEvent,
  type Renderer,
} from 'pixi.js';
import { IMPACT, LAUNCH, type SceneApi, type Timeline } from '../animation/scene-api.ts';
import { bossOf, className, gameData } from '../game-data.ts';
import type { Forecast } from '../input/forecast.ts';
import {
  onlyEndTurnLeft,
  type Click,
  type Highlights,
  type Selection,
} from '../input/selection.ts';
import {
  arrowControl,
  CARD_H,
  CARD_W,
  CENTER_X,
  HAND_SCALE,
  handArc,
  handX,
  HERO_POWER_R,
  HERO_R,
  MINION_H,
  RIVAL_HAND_SCALE,
  rivalHandX,
  MINION_SPACING,
  MINION_W,
  minionX,
  slotX,
  X,
  Y,
  DECK_Y,
} from './board-layout.ts';
import {
  bloodLevel,
  bloodSide,
  makeFleck,
  makeSpray,
  type BloodLevel,
  type Cut,
  type Spray,
} from './blood.ts';
import { TERMS, termsInText, tooltipPlace, type Explanation, type TermId } from './card-terms.ts';
import { destroyView, Effects, shake } from './effects.ts';
import { DESIGN_HEIGHT, DESIGN_WIDTH } from './layout.ts';
import { makeRulesText, makeText } from './text.ts';
import { COLORS } from './theme.ts';
import {
  BannerView,
  ButtonView,
  ClockView,
  CardView,
  DeckView,
  HeroPowerView,
  HeroView,
  SpiritView,
  MinionView,
  type Glow,
  type TrapMark,
} from './views.ts';
import { KATANA, KATANA_BLOOD, KATANA_KILL_BLOOD, KATANA_WHOLE } from './katana.ts';
import { cutPieces, shatterPieces, woundOf, type Wound } from './wounds.ts';

export interface SceneHandlers {
  onClick: (click: Click) => void;
  onEndTurn: () => void;
  /** A card is dragged out of the hand. */
  onCardGrabbed: () => void;
  /** The player's hero power is pressed and can be used. */
  onHeroPowerPressed: () => void;
}

const LANE_W = MINION_SPACING * 7 + 60;
const LANE_H = MINION_H + 50;
/**
 * How far the pointer, which holds a card by its middle, may be past the divider for a minion to be
 * dropped on the own side: about four fifths of the card are then across.
 */
const DROP_PAST_LINE = 80;
/** Pointer travel (design units) before a press becomes a drag. */
const DRAG_THRESHOLD = 14;
/** Dropping a card above this line counts as "played onto the board". */
const PLAY_LINE_Y = Y.playerHand - CARD_H / 2 - 10;
const BOARD_CENTER_Y = Y.divider;

/** Hits this big, and kills, get a short hit-stop and a shake (13-classes.md §11.6). */
const HEAVY_HIT = 5;
const HIT_STOP = 0.06;
/** zIndex of a character that is attacking. */
const RAISED = 50;
/** Length of a cut's animation. */
const CUT_TIME = 0.4;
/** Blood starts half-way through the stroke of a cut, or half-way through the knock of a blow. */
const BLOOD_IN_CUT = (CUT_TIME * Effects.STROKE) / 2;
const BLOOD_IN_BLOW = 0.04;
/** An arrow or star strikes first; its blood follows at once. */
const BLOOD_AFTER_IMPACT = 0.06;
/** The way the katana goes down: 1 = to the right, like a \; -1 = to the left, like a /. */
const KATANA_SIDE: 1 | -1 = 1;
const KATANA_ANGLE = KATANA_SIDE > 0 ? Math.PI / 4 : (Math.PI * 3) / 4;
const KATANA_LENGTH = 330;
/** How dark the board gets while the blade is drawn. */
const KATANA_DIM = 0.38;
/** Spells with a blade, which draw blood. */
const BLADE_SPELLS: ReadonlySet<FxStyle> = new Set(['slash_diagonal', 'double_cut']);
/** Hits that draw no blood. */
const BLOODLESS: ReadonlySet<FxStyle> = new Set([
  'magic',
  'smoke',
  'trap_feint',
  'trap_throw',
  'sand',
  'devour',
  'quake',
  'fox_fire',
  'curse',
  'heal',
  'trap_paralyze',
]);
/** Boss powers that hurt without blood; a hero's other hits bleed. */
const BLOODLESS_POWERS: ReadonlySet<FxStyle> = new Set(['sand', 'devour', 'fox_fire']);

interface Point {
  x: number;
  y: number;
}

interface Hit {
  tl: Timeline;
  impact: number;
  hold: number;
  cut: Cut | null;
  launch: number | null;
  /** What a killing hit does to the minion. */
  wound: Wound | null;
}

/** Neutral defaults for cards and powers that name no style. */
const DEFAULT_FX = { minion: 'blunt', spell: 'magic', trap: 'blunt' } as const;

interface Side {
  seat: PlayerId;
  hero: HeroView;
  heroPower: HeroPowerView;
  spirit: SpiritView;
  deck: DeckView;
}

type Drag =
  | {
      kind: 'card';
      uid: number;
      view: CardView;
      startX: number;
      startY: number;
      moved: boolean;
      isMinion: boolean;
      targeted: boolean;
    }
  | { kind: 'attack'; uid: number; startX: number; startY: number; moved: boolean }
  /** `selected`: the power was already chosen before the press. */
  | { kind: 'power'; selected: boolean; startX: number; startY: number; moved: boolean };

function baseEntity(uid: number, owner: PlayerId, card: CardDefinition): Entity {
  return {
    uid,
    kind: 'card',
    cardId: card.id,
    owner,
    zone: 'board',
    attack: card.attack ?? 0,
    health: card.health ?? 0,
    maxHealth: card.health ?? 0,
    keywords: [...card.keywords],
    spellDamage: card.spellDamage ?? 0,
    enchantments: [],
    attacksThisTurn: 0,
    summoningSick: true,
    enteredThisTurn: true,
    frozen: false,
    frozenAtTurnStart: false,
    silenced: false,
    playOrder: null,
    markedToDie: false,
    tempKeywords: [],
    trapUid: null,
    challengedBy: null,
    faceDown: false,
    reloading: false,
    reloadingAtTurnStart: false,
    noDamageWhileAttacking: false,
  };
}

/**
 * The board. It renders from the player view, plays engine events through `SceneApi` (each call
 * returns a GSAP timeline), and turns clicks and drags into `Click`s for the selection logic. It
 * never changes game state.
 */
export class BoardScene extends Container implements SceneApi {
  readonly me: PlayerId;
  reducedMotion = false;

  readonly #db: CardDb;
  readonly #handlers: SceneHandlers;
  readonly #world = new Container();
  readonly #playerLane = new Graphics();
  readonly #slots = new Container();
  readonly #minionLayer = new Container();
  readonly #handLayer = new Container();
  readonly #opponentHand = new Container();
  readonly #fxLayer = new Effects();
  readonly #arrow = new Graphics();
  readonly #endTurn = new ButtonView('End Turn', 200, 72);
  readonly #clock = new ClockView();
  #endTurnPulse: gsap.core.Tween | null = null;
  readonly #sides: Record<PlayerId, Side>;

  // Display model: what the board currently shows (may run ahead of the last full render while
  // animations play; a full render corrects any drift).
  readonly #boards: Record<PlayerId, number[]> = { 0: [], 1: [] };
  #hand: number[] = [];
  #opponentHandKeys: number[] = [];
  #nextBackKey = -1;
  readonly #entities = new Map<number, Entity>();
  readonly #minions = new Map<number, MinionView>();
  readonly #handViews = new Map<number, CardView>();
  readonly #bending = new Set<CardView>();
  /** The rival's card on its way from the hand to the middle: in the rival's grip. */
  #rivalCarries: CardView | null = null;
  /** Needed to bend cards; without it they stay flat. */
  renderer: Renderer | null = null;
  readonly #backViews = new Map<number, CardView>();
  /** A card in flight between `playCard` and `summon`/`castSpell`. */
  #inFlight: CardView | null = null;
  /** Played minion cards waiting for their MinionSummoned event, which morphs them into minions. */
  readonly #pendingMinionCards = new Map<number, CardView>();

  #highlights: Highlights | null = null;
  #selection: Selection = null;
  #locked = true;
  /** Animating: all that can be done is to attack. */
  #busy = false;
  /** Looping pulse on Guard minions that block an attack (phase 4.8). */
  readonly #guardPulses = new Map<number, gsap.core.Tween>();
  #forecast: Forecast = new Map();
  /** Minions that would die from the current aim, trembling. */
  readonly #doomed = new Map<number, gsap.core.Tween | null>();
  #doomedKey = '';
  #myTurn = false;
  #hovered: number | null = null;
  #drag: Drag | null = null;
  #gap: number | null = null;
  /**
   * A card released over a valid drop zone: it stays where it was dropped (and the board keeps its
   * gap) until the engine's CardPlayed event takes it over, instead of snapping back to the hand.
   */
  #dropped: { uid: number } | null = null;
  #pointer: { x: number; y: number } = { x: CENTER_X, y: BOARD_CENTER_Y };
  #thinking: gsap.core.Tween | null = null;
  readonly #handCardIds = new Map<number, string | null>();
  /** Card id of every known Trap, by its uid. */
  readonly #trapCards = new Map<number, string | null>();
  /** Card ids of spells and Traps that deal damage, by uid. */
  readonly #sourceCards = new Map<number, string>();
  /** The attack that is being shown; the attacker waits at its target until the hit. */
  #attack: { attacker: number; defender: number } | null = null;
  /** Places in the hand of the cards replaced in the mulligan, for their replacements. */
  #openSlots: number[] = [];
  /** The last attack that an Omamori absorbed, for its sounds. */
  #warded: { uid: number; attacker: number } | null = null;
  /** A hero's strike whose target may still strike back. */
  #heroStrike: { attacker: number; defender: number } | null = null;
  /** Blood of killed minions that flows when they come apart. */
  readonly #lateBlood = new Map<number, { drops: Spray; time: number }>();
  /** Minions that a weapon killed and how; they fall accordingly. */
  readonly #wounds = new Map<number, Wound>();
  readonly #dim = new Graphics();
  /** Hits shown so far per source (staggers arrows, orders double cuts and volleys). */
  #hits: { source: number; count: number; first: Point } | null = null;
  /** Minions whose last hit was poisonous: they dissolve in green. */
  readonly #poisoned = new Set<number>();
  readonly #backs: Record<PlayerId, CardBackId>;
  readonly #powerIds: Record<PlayerId, string> = { 0: 'jab', 1: 'jab' };
  readonly #hint = new Container();
  /** Hero power tooltip. */
  readonly #tooltip = new Container();
  /** Explains the icon, keyword or Trap under the pointer. */
  readonly #tip = new Container();
  #tipKey = '';
  #tipSize = { w: 0, h: 0 };
  /** Where the pointer rests; null when it is not on the board. */
  #tipPoint: Point | null = null;
  #hintText: string | null = null;
  /** A drag already handled this press; ignore the tap that follows the pointerup. */
  #suppressTap = false;

  /** `backs`: the player's card back, and the rival's. */
  constructor(
    db: CardDb,
    me: PlayerId,
    backs: readonly [CardBackId, CardBackId],
    handlers: SceneHandlers,
  ) {
    super();
    this.#db = db;
    this.me = me;
    this.#handlers = handlers;
    gsap.ticker.add(this.#bend);
    this.#backs = me === 0 ? { 0: backs[0], 1: backs[1] } : { 0: backs[1], 1: backs[0] };
    const opponent = (1 - me) as PlayerId;

    // Invisible: the mat is drawn behind the scene (tatami.ts) and also covers the sides.
    const table = new Container();
    table.hitArea = new Rectangle(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT);
    table.eventMode = 'static';
    table.on('pointertap', (e: FederatedPointerEvent) => {
      if (!this.#tapTarget(e)) this.#click({ kind: 'cancel' });
    });
    table.on('rightclick', () => this.#click({ kind: 'cancel' }));
    this.#playerLane.eventMode = 'static';
    this.#playerLane.on('pointertap', (e: FederatedPointerEvent) => {
      if (!this.#tapTarget(e)) this.#click({ kind: 'playZone' });
    });
    this.#playerLane.on('rightclick', () => this.#click({ kind: 'cancel' }));
    this.#drawPlayerLane(false);

    this.#sides = {
      [me]: this.#makeSide(
        me,
        Y.playerHero,
        Y.playerHand + 30,
        DECK_Y.player,
        'You',
        COLORS.heroPlayer,
      ),
      [opponent]: this.#makeSide(
        opponent,
        Y.opponentHero,
        DESIGN_HEIGHT - Y.playerHand - 30,
        DECK_Y.opponent,
        'Computer',
        COLORS.heroOpponent,
      ),
    } as Record<PlayerId, Side>;

    this.#endTurn.position.set(X.endTurn, Y.divider);
    this.#clock.position.set(X.endTurn, Y.divider + 56);
    this.#clock.visible = false;
    this.#endTurn.on('pointertap', () => {
      if (!this.#locked && !this.#busy) this.#handlers.onEndTurn();
    });

    this.#opponentHand.position.set(CENTER_X, Y.opponentHand);
    this.#handLayer.sortableChildren = true;
    this.#minionLayer.sortableChildren = true;
    this.#arrow.eventMode = 'none';
    this.#hint.eventMode = 'none';
    this.#hint.position.set(CENTER_X, BOARD_CENTER_Y);
    this.#tooltip.eventMode = 'none';
    this.#tip.eventMode = 'none';

    // Raising one child makes PixiJS sort them all by zIndex and keep that order, so every layer says
    // where it belongs. A striking hero (RAISED) is above the minions, below hands and effects.
    this.#minionLayer.zIndex = 10;
    for (const v of [this.#endTurn, this.#clock, this.#opponentHand]) v.zIndex = 20;
    this.#handLayer.zIndex = 100;
    this.#fxLayer.zIndex = 110;
    this.#dim.rect(-4000, -4000, 10_000, 10_000).fill(COLORS.black);
    this.#dim.alpha = 0;
    this.#dim.zIndex = 105;
    this.#dim.eventMode = 'none';
    this.#hint.zIndex = 120;
    this.#arrow.zIndex = 130;
    this.#tooltip.zIndex = 140;
    this.#tip.zIndex = 150;
    this.#world.sortableChildren = true;
    this.#world.addChild(
      table,
      this.#playerLane,
      this.#slots,
      ...Object.values(this.#sides).flatMap((s) => [s.hero, s.heroPower, s.spirit, s.deck]),
      this.#minionLayer,
      this.#endTurn,
      this.#clock,
      this.#opponentHand,
      this.#handLayer,
      this.#fxLayer,
      this.#hint,
      this.#arrow,
      this.#tooltip,
      this.#tip,
    );
    this.#world.addChild(this.#dim);
    this.addChild(this.#world);

    this.eventMode = 'static';
    // A new press never inherits the tap that an earlier drag wanted to ignore.
    this.on('pointerdowncapture', (e: FederatedPointerEvent) => {
      this.#suppressTap = false;
      this.#tipPoint = this.#local(e);
    });
    this.on('globalpointermove', (e: FederatedPointerEvent) => this.#onMove(e));
    this.on('pointerup', (e: FederatedPointerEvent) => this.#onUp(e));
    this.on('pointerupoutside', (e: FederatedPointerEvent) => this.#onUp(e));
    this.on('pointerleave', () => {
      this.#tipPoint = null;
    });
    // Every frame, because cards also move away from under a resting pointer.
    this.onRender = () => this.#updateTip();
  }

  // -------------------------------------------------------------------------
  // Construction helpers
  // -------------------------------------------------------------------------

  #makeSide(
    seat: PlayerId,
    heroY: number,
    spiritY: number,
    deckY: number,
    label: string,
    color: number,
  ): Side {
    const hero = new HeroView(seat, label, color);
    hero.position.set(CENTER_X, heroY);
    hero.eventMode = 'static';
    hero.cursor = 'pointer';
    hero.on('pointertap', () => this.#click({ kind: 'character', uid: hero.entityUid }));
    const heroPower = new HeroPowerView();
    heroPower.eventMode = 'static';
    heroPower.on('pointerover', () => this.#showPowerTooltip(seat));
    heroPower.on('pointerout', () => this.#clearTooltip());
    heroPower.position.set(CENTER_X + X.heroPowerOffset, heroY);
    if (seat === this.me) {
      heroPower.cursor = 'pointer';
      heroPower.on('pointerdown', (e: FederatedPointerEvent) => this.#onPowerDown(e));
    }
    const spirit = new SpiritView();
    spirit.position.set(X.spirit, spiritY);
    const deck = new DeckView();
    deck.position.set(X.deck, deckY);
    return { seat, hero, heroPower, spirit, deck };
  }

  #click(click: Click): void {
    if (this.#locked && click.kind !== 'cancel') return;
    this.#handlers.onClick(click);
  }

  /** Name and rules of a hero power, next to its button. */
  #showPowerTooltip(seat: PlayerId): void {
    this.#clearTooltip();
    const power = gameData.powerDb[this.#powerIds[seat]];
    if (!power) return;
    const terms = termsInText(power.text).map((id) => TERMS[id]);
    this.#fillTooltip(this.#tooltip, [power, ...terms]);
    const p = this.#sides[seat].heroPower.position;
    this.#tooltip.position.set(p.x + 230, p.y);
  }

  /** Draws the explanations below each other, centred on (0, 0). Returns the panel's size. */
  #fillTooltip(view: Container, items: readonly Explanation[]): { w: number; h: number } {
    const w = 320;
    const pad = 16;
    let y = pad;
    const parts = items.flatMap((item) => {
      const title = makeText(item.name, { fontSize: 22, fontWeight: 'bold' });
      const body = makeRulesText(item.text, w - 40, 18);
      title.position.y = y + title.height / 2;
      body.position.y = y + title.height + 4 + body.height / 2;
      y += title.height + 4 + body.height + pad;
      return [title, body];
    });
    for (const part of parts) part.position.y -= y / 2;
    const bg = new Graphics()
      .roundRect(-w / 2, -y / 2, w, y, 12)
      .fill({ color: COLORS.panel, alpha: 0.95 })
      .stroke({ width: 2, color: COLORS.laneEdge });
    view.addChild(bg, ...parts);
    return { w, h: y };
  }

  /** The topmost card or character under the pointer and what is being pointed at on it. */
  #termsUnderPointer(): {
    uid: number;
    view: Container;
    w: number;
    terms: readonly TermId[];
  } | null {
    const p = this.#tipPoint;
    if (!p || this.#drag?.moved) return null;
    const local = (v: Container) => {
      const dx = (p.x - v.x) / v.scale.x;
      const dy = (p.y - v.y) / v.scale.y;
      const cos = Math.cos(-v.rotation);
      const sin = Math.sin(-v.rotation);
      return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
    };
    const hand = [...this.#handViews.values()].sort((a, b) => b.zIndex - a.zIndex);
    for (const v of hand) {
      const at = local(v);
      const terms = v.termsAt(at.x, at.y);
      if (terms.length) return { uid: v.entityUid, view: v, w: CARD_W * v.scale.x, terms };
      // A card hides what is behind it.
      if (Math.abs(at.x) <= CARD_W / 2 && Math.abs(at.y) <= CARD_H / 2) return null;
    }
    const heroes = Object.values(this.#sides).map((s) => s.hero);
    for (const v of [...this.#minions.values(), ...heroes]) {
      const at = local(v);
      const terms = v.termsAt(at.x, at.y);
      const w = v instanceof HeroView ? HERO_R * 2 : MINION_W;
      if (terms.length) return { uid: v.entityUid, view: v, w, terms };
    }
    return null;
  }

  #updateTip(): void {
    const found = this.#termsUnderPointer();
    const key = found ? `${found.uid}:${found.terms.join()}` : '';
    if (key !== this.#tipKey) {
      this.#tipKey = key;
      this.#tip.removeChildren().forEach((c) => c.destroy({ children: true }));
      if (!found) return;
      // A Trap of your own on a character is named; the rival's stays hidden.
      const trapUid = this.#handViews.has(found.uid)
        ? null
        : (this.#entities.get(found.uid)?.trapUid ?? null);
      const trap = trapUid === null ? null : this.#card(this.#trapCards.get(trapUid) ?? null);
      const items = found.terms.map((id): Explanation =>
        id === 'on_enemy_attack' && trap ? trap : TERMS[id],
      );
      this.#tipSize = this.#fillTooltip(this.#tip, items);
    }
    if (!found) return;
    const { x, y } = found.view;
    const { w, h } = this.#tipSize;
    const place = tooltipPlace({ x, y, w: found.w }, w, h, {
      w: DESIGN_WIDTH,
      h: DESIGN_HEIGHT,
    });
    this.#tip.position.set(place.x, place.y);
  }

  #clearTooltip(): void {
    this.#tooltip.removeChildren().forEach((c) => c.destroy({ children: true }));
  }

  #setHint(text: string | null): void {
    if (text === this.#hintText) return;
    this.#hintText = text;
    this.#hint.removeChildren().forEach((c) => c.destroy({ children: true }));
    if (!text) return;
    const label = makeText(text, { fontSize: 24, fontWeight: 'bold' });
    const bg = new Graphics()
      .roundRect(-label.width / 2 - 24, -24, label.width + 48, 48, 24)
      .fill({ color: COLORS.panel, alpha: 0.85 });
    this.#hint.addChild(bg, label);
  }

  #drawPlayerLane(highlight: boolean): void {
    this.#playerLane
      .clear()
      .roundRect(CENTER_X - LANE_W / 2, Y.playerBoard - LANE_H / 2, LANE_W, LANE_H, 8)
      // Invisible, to catch clicks; a soft glow shows where a card can be dropped.
      .fill({ color: COLORS.zone, alpha: highlight ? 0.06 : 0 });
    if (highlight) this.#playerLane.stroke({ width: 2, color: COLORS.target, alpha: 0.7 });
    this.#playerLane.cursor = highlight ? 'pointer' : 'default';
  }

  #card(cardId: string | null): CardDefinition | null {
    return cardId ? (this.#db[cardId] ?? null) : null;
  }

  // -------------------------------------------------------------------------
  // Full render from a player view
  // -------------------------------------------------------------------------

  /** Pulses enemy Guard minions when they are the only legal attack targets. */
  #updateGuardPulses(targets: ReadonlySet<number> | null): void {
    const foe = this.#boards[(1 - this.me) as PlayerId];
    const guards = new Set(
      targets && !this.reducedMotion
        ? foe.filter(
            (uid) => targets.has(uid) && this.#entities.get(uid)?.keywords.includes('guard'),
          )
        : [],
    );
    // Only pulse when Guard actually restricts the choice (the enemy hero is not targetable).
    const heroUid = this.#sides[(1 - this.me) as PlayerId].hero.entityUid;
    if (targets?.has(heroUid)) guards.clear();
    for (const [uid, tween] of this.#guardPulses) {
      if (guards.has(uid)) continue;
      tween.kill();
      this.#guardPulses.delete(uid);
      const v = this.#minions.get(uid);
      if (v && !v.destroyed) v.scale.set(1);
    }
    for (const uid of guards) {
      const v = this.#minions.get(uid);
      if (!v || this.#guardPulses.has(uid)) continue;
      this.#guardPulses.set(
        uid,
        gsap.to(v.scale, {
          x: 1.07,
          y: 1.07,
          duration: 0.35,
          yoyo: true,
          repeat: -1,
          ease: 'sine.inOut',
        }),
      );
    }
  }

  #updateEndTurn(): void {
    const free = this.#myTurn && !this.#locked && !this.#busy;
    this.#endTurn.update(this.#myTurn ? 'End Turn' : 'Enemy Turn', free);
  }

  /** Time left in the running turn. */
  setClock(seconds: number | null): void {
    this.#clock.update(seconds, TURN_SECONDS);
  }

  /** The button glows when there is nothing else left to do. */
  #setEndTurnReady(ready: boolean): void {
    const { glow } = this.#endTurn;
    if (glow.visible === ready) return;
    glow.visible = ready;
    glow.alpha = 1;
    this.#endTurnPulse?.kill();
    this.#endTurnPulse =
      ready && !this.reducedMotion
        ? gsap.to(glow, {
            alpha: 0.35,
            duration: 0.6,
            yoyo: true,
            repeat: -1,
            ease: 'sine.inOut',
          })
        : null;
  }

  override destroy(options?: DestroyOptions): void {
    gsap.ticker.remove(this.#bend);
    this.#endTurnPulse?.kill();
    this.#endTurnPulse = null;
    super.destroy(options);
  }

  /** Locks input (not our turn) or, while `busy`, all but attacks; updates highlights. */
  setInteraction(
    locked: boolean,
    busy: boolean,
    h: Highlights | null,
    selection: Selection,
    forecast: Forecast = new Map(),
  ): void {
    this.#locked = locked;
    this.#busy = busy;
    this.#forecast = locked ? new Map() : forecast;
    this.#updateEndTurn();
    this.#highlights = locked ? null : h;
    this.#setEndTurnReady(this.#highlights !== null && onlyEndTurnLeft(this.#highlights));
    this.#selection = locked ? null : selection;
    if (locked) {
      this.#drag = null;
      if (!this.#dropped) this.#gap = null;
    }
    this.#setHint(this.#highlights?.hint ?? null);
    this.#applyGlows();
    this.#drawArrow();
  }

  /** Re-renders from the player view; positions tween when `animate` is set. */
  render(view: PlayerView, animate = true): void {
    this.#myTurn = view.phase === 'playing' && view.activePlayer === this.me;
    this.#updateEndTurn();
    this.#attack = null;
    this.#heroStrike = null;
    this.#hits = null;
    this.#poisoned.clear();
    for (const uid of this.#wounds.keys()) this.#minions.get(uid)?.mend();
    this.#wounds.clear();
    this.#lateBlood.clear();
    this.#lighten();
    this.#trapCards.clear();
    for (const p of view.players) {
      for (const t of p.traps) this.#trapCards.set(t.uid, t.cardId);
      this.#powerIds[p.id] = p.heroPowerId;
      const power = gameData.powerDb[p.heroPowerId];
      if (power)
        this.#sides[p.id].heroPower.setPower(power.id, power.name, p.heroPowerCost ?? power.cost);
      this.#sides[p.id].hero.setHero(
        p.boss ?? p.class,
        bossOf(p.boss)?.name ?? className(p.class) ?? '',
      );
      this.#sides[p.id].deck.setBack(this.#backs[p.id]);
      this.#entities.set(p.hero.uid, p.hero);
      this.#sides[p.id].hero.update(p.hero);
      this.#sides[p.id].hero.setTrap(this.#trapMark(p.hero));
      this.#homeHero(p.id);
      this.#sides[p.id].spirit.update(p.spirit, p.maxSpirit);
      this.#sides[p.id].deck.update(p.deckCount);
      this.#sides[p.id].heroPower.update(p.heroPowerUsed, 'none');
      this.#boards[p.id] = p.board.map((e) => e.uid);
      for (const e of p.board) this.#entities.set(e.uid, e);
    }

    // Minions.
    const onBoard = new Set([...this.#boards[0], ...this.#boards[1]]);
    for (const [uid, v] of this.#minions) {
      if (!onBoard.has(uid)) {
        destroyView(v);
        this.#minions.delete(uid);
      }
    }
    for (const uid of onBoard) {
      const e = this.#entities.get(uid) as Entity;
      let v = this.#minions.get(uid) ?? null;
      if (v && v.cardId !== e.cardId) {
        destroyView(v);
        this.#minions.delete(uid);
        v = null;
      }
      v ??= this.#createMinion(e);
      if (v) {
        v.update(e);
        v.setTrap(this.#trapMark(e));
        v.alpha = 1;
        v.zIndex = 0;
        v.rotation = 0;
        v.scale.set(1);
      }
    }

    // Own hand.
    this.#hand = view.hand.map((e) => e.uid);
    this.#openSlots = [];
    if (this.#dropped && !this.#hand.includes(this.#dropped.uid)) {
      // Played while animations were skipped: nothing else will release the gap.
      this.#dropped = null;
      this.#gap = null;
    }
    for (const [uid, v] of this.#handViews) {
      if (!this.#hand.includes(uid)) {
        destroyView(v);
        this.#handViews.delete(uid);
      }
    }
    for (const e of view.hand) this.#handCardIds.set(e.uid, e.cardId);
    for (const e of view.hand)
      if (!this.#handViews.has(e.uid)) this.#createHandCard(e.uid, e.cardId, X.deck, DECK_Y.player);

    // Opponent hand: keep known keys, then pad or trim to the real count.
    const count = view.players[1 - this.me]?.handCount ?? 0;
    while (this.#opponentHandKeys.length > count)
      destroyView(this.#removeBack(this.#opponentHandKeys.at(-1) as number));
    while (this.#opponentHandKeys.length < count) this.#addBack(this.#nextBackKey--);

    if (this.#inFlight) {
      destroyView(this.#inFlight);
      this.#inFlight = null;
    }
    for (const card of this.#pendingMinionCards.values()) destroyView(card);
    this.#pendingMinionCards.clear();
    this.#layout(animate ? 0.25 : 0);
    this.#applyGlows();
  }

  #trapMark(e: Entity): TrapMark {
    if (e.trapUid === null) return null;
    const id = this.#trapCards.get(e.trapUid) ?? null;
    return { name: this.#card(id)?.name ?? null };
  }

  #homeHero(seat: PlayerId): void {
    const hero = this.#sides[seat].hero;
    gsap.killTweensOf(hero);
    hero.alpha = 1;
    hero.zIndex = 0;
    hero.position.set(CENTER_X, seat === this.me ? Y.playerHero : Y.opponentHero);
  }

  #createMinion(e: Entity): MinionView | null {
    const card = this.#card(e.cardId);
    if (!card) return null;
    const v = new MinionView(e, card);
    v.eventMode = 'static';
    v.cursor = 'pointer';
    const uid = e.uid;
    v.on('pointerdown', (ev: FederatedPointerEvent) => this.#onMinionDown(uid, ev));
    v.on('pointertap', (ev: FederatedPointerEvent) => {
      ev.stopPropagation();
      if (this.#suppressTap) {
        this.#suppressTap = false;
        return;
      }
      this.#click({ kind: 'character', uid });
    });
    this.#minions.set(uid, v);
    this.#minionLayer.addChild(v);
    return v;
  }

  #createHandCard(uid: number, cardId: string | null, x: number, y: number): CardView {
    const v = new CardView(uid, this.#card(cardId));
    v.position.set(x, y);
    v.eventMode = 'static';
    v.cursor = 'pointer';
    v.on('pointerdown', (ev: FederatedPointerEvent) => this.#onCardDown(uid, ev));
    v.on('pointerover', () => this.#setHovered(uid));
    v.on('pointerout', () => this.#setHovered(null));
    this.#handViews.set(uid, v);
    this.#handLayer.addChild(v);
    return v;
  }

  #addBack(key: number, x: number = X.deck, y: number = DECK_Y.opponent): CardView {
    const back = new CardView(key, null, this.#backs[(1 - this.me) as PlayerId]);
    back.scale.set(HAND_SCALE);
    const local = this.#opponentHand.toLocal({ x, y }, this.#world);
    back.position.copyFrom(local);
    this.#backViews.set(key, back);
    this.#opponentHandKeys.push(key);
    this.#opponentHand.addChild(back);
    return back;
  }

  #removeBack(key: number): CardView | null {
    const v = this.#backViews.get(key);
    this.#opponentHandKeys = this.#opponentHandKeys.filter((k) => k !== key);
    this.#backViews.delete(key);
    if (v) this.#opponentHand.removeChild(v);
    return v ?? null;
  }

  // -------------------------------------------------------------------------
  // Layout
  // -------------------------------------------------------------------------

  #minionTarget(seat: PlayerId, uid: number): { x: number; y: number } {
    const board = this.#boards[seat];
    const i = board.indexOf(uid);
    const y = seat === this.me ? Y.playerBoard : Y.opponentBoard;
    if (seat === this.me && this.#gap !== null) {
      const count = board.length + 1;
      const slot = i >= this.#gap ? i + 1 : i;
      return { x: minionX(slot, count), y };
    }
    return { x: minionX(i, board.length), y };
  }

  #handTarget(uid: number): {
    x: number;
    y: number;
    rotation: number;
    scale: number;
    z: number;
    lifted: boolean;
  } {
    const i = this.#hand.indexOf(uid);
    const n = this.#hand.length;
    const selected = this.#selection?.kind === 'card' && this.#selection.uid === uid;
    const lifted = (selected || this.#hovered === uid) && !this.#drag;
    const arc = handArc(i, n);
    return lifted
      ? { x: handX(i, n), y: Y.playerHand - 110, rotation: 0, scale: 1.25, z: 100, lifted }
      : {
          x: handX(i, n),
          y: Y.playerHand + arc.dy,
          rotation: arc.rotation,
          scale: HAND_SCALE,
          z: i,
          lifted,
        };
  }

  /** Moves every view to where the display model says it belongs. */
  #layout(duration: number, tl?: Timeline): void {
    const move = (target: Container, vars: gsap.TweenVars) => {
      if (duration <= 0) {
        gsap.killTweensOf(target);
        gsap.set(target, vars);
      } else if (tl) tl.to(target, { ...vars, duration, ease: 'power2.out' }, 0);
      else gsap.to(target, { ...vars, duration, ease: 'power2.out', overwrite: 'auto' });
    };
    for (const seat of [0, 1] as const) {
      for (const uid of this.#boards[seat]) {
        const v = this.#minions.get(uid);
        if (v) move(v, this.#minionTarget(seat, uid));
      }
    }
    for (const uid of this.#hand) {
      const v = this.#handViews.get(uid);
      if (!v || (this.#drag?.kind === 'card' && this.#drag.uid === uid && this.#drag.moved))
        continue;
      if (this.#dropped?.uid === uid) continue;
      const t = this.#handTarget(uid);
      v.zIndex = t.z;
      v.setLifted(t.lifted);
      move(v, { x: t.x, y: t.y, rotation: t.rotation });
      move(v.scale as unknown as Container, { x: t.scale, y: t.scale });
    }
    const n = this.#opponentHandKeys.length;
    this.#opponentHandKeys.forEach((key, i) => {
      const v = this.#backViews.get(key);
      if (!v) return;
      const arc = handArc(i, n);
      move(v, {
        x: rivalHandX(i, n) - CENTER_X,
        y: -arc.dy,
        rotation: -arc.rotation,
      });
      move(v.scale as unknown as Container, { x: RIVAL_HAND_SCALE, y: RIVAL_HAND_SCALE });
    });
  }

  /**
   * Who would die: every target the current choice is strong enough to kill, plus everything else
   * (the attacker, neighbours) that would die with the target under the pointer.
   */
  #updateDoomed(): boolean {
    const doomed = new Set<number>();
    if (this.#highlights) {
      for (const [target, dead] of this.#forecast) {
        if (target !== null && dead.has(target)) doomed.add(target);
      }
      const over = this.#characterAt(this.#pointer.x, this.#pointer.y);
      const aimed = this.#highlights.targets.size > 0 ? over : null;
      const untargeted = this.#highlights.targets.size === 0;
      if (aimed !== null || untargeted) {
        for (const uid of this.#forecast.get(aimed) ?? []) doomed.add(uid);
      }
    }
    const key = [...doomed].sort((a, b) => a - b).join();
    if (key === this.#doomedKey) return false;
    this.#doomedKey = key;
    for (const [uid, tween] of this.#doomed) {
      if (doomed.has(uid)) continue;
      tween?.kill();
      this.#doomed.delete(uid);
      const v = this.#minions.get(uid);
      if (v && !v.destroyed) v.rotation = 0;
    }
    for (const uid of doomed) {
      if (this.#doomed.has(uid)) continue;
      const v = this.#minions.get(uid);
      const tween =
        v && !this.reducedMotion
          ? gsap.fromTo(
              v,
              { rotation: -0.035 },
              { rotation: 0.035, duration: 0.07, yoyo: true, repeat: -1, ease: 'sine.inOut' },
            )
          : null;
      this.#doomed.set(uid, tween);
    }
    return true;
  }

  #applyGlows(): void {
    this.#updateDoomed();
    const h = this.#highlights;
    const sel = this.#selection;
    const glowFor = (uid: number, selectable: boolean): Glow => {
      if (!h) return 'none';
      if (this.#doomed.has(uid)) return 'lethal';
      if (h.targets.has(uid)) return 'target';
      if ((sel?.kind === 'attacker' || sel?.kind === 'card') && sel.uid === uid) return 'selected';
      return selectable && !sel ? 'playable' : 'none';
    };
    for (const side of Object.values(this.#sides)) {
      side.hero.setGlow(glowFor(side.hero.entityUid, !!h?.attackers.has(side.hero.entityUid)));
    }
    const mine = this.#sides[this.me];
    const hpGlow: Glow = !h
      ? 'none'
      : sel?.kind === 'heroPower'
        ? 'selected'
        : h.heroPowerUsable && !sel
          ? 'playable'
          : 'none';
    mine.heroPower.setGlow(hpGlow);
    for (const [uid, v] of this.#minions) v.setGlow(glowFor(uid, !!h?.attackers.has(uid)));

    // While aiming, characters that are not legal targets are dimmed.
    const aiming = !!h && !!sel && h.targets.size > 0;
    const dim = (v: Container, uid: number) => {
      const source = (sel?.kind === 'attacker' || sel?.kind === 'card') && sel.uid === uid;
      const keep = source || this.#doomed.has(uid);
      v.tint = aiming && !keep && !h.targets.has(uid) ? COLORS.dimmed : COLORS.untinted;
    };
    for (const side of Object.values(this.#sides)) dim(side.hero, side.hero.entityUid);
    for (const [uid, v] of this.#minions) dim(v, uid);
    this.#updateGuardPulses(sel?.kind === 'attacker' ? (h?.targets ?? null) : null);
    for (const [uid, v] of this.#handViews) {
      const selected = sel?.kind === 'card' && sel.uid === uid;
      v.setGlow(selected ? 'selected' : h?.playable.has(uid) && !sel ? 'playable' : 'none');
    }

    this.#slots.removeChildren().forEach((c) => destroyView(c));
    const count = this.#boards[this.me].length;
    for (const position of h?.positions ?? []) {
      if (this.#drag) break;
      // Nothing is drawn: a click on the board puts the minion in the nearest slot.
      const slot = new Container();
      slot.position.set(slotX(position, count), Y.playerBoard);
      slot.eventMode = 'static';
      slot.cursor = 'pointer';
      // The outer slots reach to the ends of the board.
      const left = position === 0 ? CENTER_X - LANE_W / 2 - slot.x : -MINION_SPACING / 2;
      const right = position === count ? CENTER_X + LANE_W / 2 - slot.x : MINION_SPACING / 2;
      slot.hitArea = new Rectangle(left, -LANE_H / 2, right - left, LANE_H);
      slot.on('pointertap', (e: FederatedPointerEvent) => {
        e.stopPropagation();
        this.#click({ kind: 'slot', position });
      });
      this.#slots.addChild(slot);
    }
    this.#drawPlayerLane(
      !!h?.playZone ||
        (this.#drag?.kind === 'card' &&
          this.#drag.moved &&
          !this.#drag.targeted &&
          this.#pointer.y < PLAY_LINE_Y),
    );
    // Aiming the next attack must not pull at minions that are still being animated.
    if (!(this.#busy && sel?.kind === 'attacker')) this.#layout(0.15);
  }

  #setHovered(uid: number | null): void {
    if (this.#hovered === uid || this.#drag) return;
    this.#hovered = uid;
    this.#layout(0.15);
  }

  /** The opponent's hand wiggles while the computer "thinks" (05-animations.md §3). */
  setOpponentThinking(thinking: boolean): void {
    if (thinking === !!this.#thinking) return;
    this.#thinking?.revert();
    this.#thinking = null;
    if (thinking && !this.reducedMotion) {
      this.#thinking = gsap.to(this.#opponentHand, {
        rotation: 0.015,
        duration: 0.25,
        yoyo: true,
        repeat: -1,
        ease: 'sine.inOut',
      });
    }
  }

  // -------------------------------------------------------------------------
  // Pointer input: drag and drop, attack drag, targeting arrow
  // -------------------------------------------------------------------------

  #local(e: FederatedPointerEvent): { x: number; y: number } {
    return e.getLocalPosition(this.#world);
  }

  #onCardDown(uid: number, e: FederatedPointerEvent): void {
    e.stopPropagation();
    if (this.#locked || e.button === 2) return;
    const view = this.#handViews.get(uid);
    const h = this.#highlights;
    if (!view || !h) return;
    // Unplayable cards are not picked up; a press still selects nothing via the click path.
    if (!h.playable.has(uid)) return;
    const p = this.#local(e);
    const card = this.#card(this.#handCardIds.get(uid) ?? null);
    const isMinion = card?.type === 'minion';
    const targeted = !isMinion && card?.targeting === 'required';
    this.#drag = {
      kind: 'card',
      uid,
      view,
      startX: p.x,
      startY: p.y,
      moved: false,
      isMinion,
      targeted,
    };
  }

  /** The hero power works by click and then target, and by dragging from it to the target. */
  #onPowerDown(e: FederatedPointerEvent): void {
    if (this.#locked || this.#busy || e.button === 2) return;
    const p = this.#local(e);
    this.#pointer = p;
    const selected = this.#selection?.kind === 'heroPower';
    if (selected || this.#highlights?.heroPowerUsable) this.#handlers.onHeroPowerPressed();
    this.#drag = { kind: 'power', selected, startX: p.x, startY: p.y, moved: false };
    // Chosen on the press, so the arrow is there before the pointer moves.
    if (!selected && this.#powerNeedsTarget()) this.#click({ kind: 'heroPower' });
  }

  #powerNeedsTarget(): boolean {
    return gameData.powerDb[this.#powerIds[this.me]]?.targeting === 'required';
  }

  #onPowerUp(d: Extract<Drag, { kind: 'power' }>, p: Point): void {
    const button = this.#sides[this.me].heroPower.position;
    const onButton = Math.hypot(p.x - button.x, p.y - button.y) <= HERO_POWER_R + 20;
    const target = this.#characterAt(p.x, p.y);
    if (target !== null && this.#highlights?.targets.has(target)) {
      this.#click({ kind: 'character', uid: target });
    } else if (this.#powerNeedsTarget()) {
      // A press on the chosen power puts it back.
      if (onButton && d.selected) this.#click({ kind: 'heroPower' });
    } else if (onButton || target === this.#sides[(1 - this.me) as PlayerId].hero.entityUid) {
      // Without a target to choose (Long Shot): used on release, also when dragged to the enemy hero.
      this.#click({ kind: 'heroPower' });
    }
    // Released anywhere else: the power stays chosen, the next click picks the target.
    this.#drawArrow();
  }

  /** Clicks the valid target under the pointer, as the arrow shows it (a bit beyond its edge). */
  #tapTarget(e: FederatedPointerEvent): boolean {
    const p = this.#local(e);
    const uid = this.#characterAt(p.x, p.y);
    if (uid === null || !this.#highlights?.targets.has(uid)) return false;
    this.#click({ kind: 'character', uid });
    return true;
  }

  #onMinionDown(uid: number, e: FederatedPointerEvent): void {
    if (this.#locked || e.button === 2) return;
    if (!this.#highlights?.attackers.has(uid)) return;
    const p = this.#local(e);
    this.#drag = { kind: 'attack', uid, startX: p.x, startY: p.y, moved: false };
  }

  #onMove(e: FederatedPointerEvent): void {
    const p = this.#local(e);
    this.#pointer = p;
    this.#tipPoint = p;
    const d = this.#drag;
    if (d && !d.moved && Math.hypot(p.x - d.startX, p.y - d.startY) > DRAG_THRESHOLD) {
      d.moved = true;
      this.#hovered = null;
      if (d.kind === 'card') {
        this.#handlers.onCardGrabbed();
        this.#startBending(d.view);
      }
      if (d.kind === 'power') {
        // Already chosen on the press.
      } else if (d.kind === 'attack') {
        if (!(this.#selection?.kind === 'attacker' && this.#selection.uid === d.uid)) {
          this.#click({ kind: 'character', uid: d.uid });
        }
      } else if (this.#selection?.kind !== 'card' || this.#selection.uid !== d.uid) {
        this.#click({ kind: 'hand', uid: d.uid });
      }
    }
    if (d?.kind === 'card' && d.moved) {
      if (d.targeted && p.y < PLAY_LINE_Y) {
        // Targeted spells turn into an arrow once they leave the hand: aim at the target.
        gsap.to(d.view, {
          x: handX(this.#hand.indexOf(d.uid), this.#hand.length),
          y: Y.playerHand - 110,
          rotation: 0,
          duration: 0.15,
          overwrite: 'auto',
        });
      } else {
        // A card that bends leans by itself.
        const tilt = Math.max(-0.35, Math.min(0.35, (p.x - d.view.x) * 0.01));
        const lean = this.#bending.has(d.view) ? {} : { rotation: tilt };
        gsap.to(d.view, { x: p.x, y: p.y, ...lean, duration: 0.08, overwrite: 'auto' });
        d.view.zIndex = 200;
      }
      const gap = d.isMinion && this.#overLane(p) ? this.#slotAt(p.x) : null;
      if (gap !== this.#gap) {
        this.#gap = gap;
        this.#layout(0.15);
      }
      this.#drawPlayerLane(!d.isMinion && !d.targeted && p.y < PLAY_LINE_Y);
    }
    if (this.#selection && this.#updateDoomed()) this.#applyGlows();
    this.#drawArrow();
  }

  #startBending(view: CardView, scale?: number): void {
    if (this.reducedMotion || !this.renderer) return;
    view.startBending(this.renderer, scale);
    this.#bending.add(view);
  }

  /** Cards in a player's grip, and those let go that still swing. */
  readonly #bend = (_time: number, deltaMs: number): void => {
    for (const v of this.#bending) {
      const dragged = this.#drag?.kind === 'card' && this.#drag.view === v;
      const held = dragged || this.#rivalCarries === v;
      if (v.destroyed || !v.carry(deltaMs / 1000, held)) this.#bending.delete(v);
    }
  };

  /** Keeps a dropped card in place; if no CardPlayed arrives (rejected play), it returns to hand. */
  #holdDropped(uid: number, gap: number | null): void {
    const held = { uid };
    this.#dropped = held;
    this.#gap = gap;
    const release = () => {
      if (this.#dropped !== held) return;
      // Still animating earlier events: CardPlayed may be queued behind them.
      // …or the card waits on the board for its target (Duel, Kiai).
      const sel = this.#selection;
      const aiming = sel?.kind === 'card' && sel.uid === uid && sel.position !== undefined;
      if (this.#locked || this.#busy || aiming) {
        setTimeout(release, aiming ? 50 : 300);
        return;
      }
      this.#dropped = null;
      this.#gap = null;
      this.#layout(0.3);
    };
    setTimeout(release, 800);
  }

  #onUp(e: FederatedPointerEvent): void {
    // A finger that is lifted no longer points at anything.
    if (e.pointerType === 'touch') this.#tipPoint = null;
    const d = this.#drag;
    if (!d) return;
    const p = this.#local(e);
    this.#drag = null;
    this.#suppressTap = d.kind === 'attack';
    if (d.kind === 'power') {
      this.#onPowerUp(d, p);
      return;
    }
    const gap = this.#gap;
    this.#gap = null;

    if (!d.moved) {
      // A press without movement is a click.
      if (d.kind === 'card' && this.#dropped?.uid === d.uid) this.#click({ kind: 'playZone' });
      else if (d.kind === 'card') this.#click({ kind: 'hand', uid: d.uid });
      else this.#click({ kind: 'character', uid: d.uid });
      return;
    }

    if (d.kind === 'attack') {
      const target = this.#characterAt(p.x, p.y);
      this.#click(target === null ? { kind: 'cancel' } : { kind: 'character', uid: target });
      return;
    }

    const target = this.#characterAt(p.x, p.y);
    if (d.isMinion && gap !== null) {
      this.#holdDropped(d.uid, gap);
      this.#click({ kind: 'slot', position: gap });
    } else if (
      !d.isMinion &&
      d.targeted &&
      target !== null &&
      this.#highlights?.targets.has(target)
    ) {
      // A two-target spell still needs its second target; it stays selected in the hand.
      const card = this.#card(this.#handCardIds.get(d.uid) ?? null);
      if (!card?.secondTargets) this.#holdDropped(d.uid, null);
      this.#click({ kind: 'character', uid: target });
    } else if (!d.isMinion && !d.targeted && p.y < PLAY_LINE_Y) {
      this.#holdDropped(d.uid, null);
      this.#click({ kind: 'playZone' });
    } else if (!(d.targeted && p.y < PLAY_LINE_Y)) {
      // Invalid drop: spring back to the hand.
      this.#click({ kind: 'cancel' });
      const t = this.#handTarget(d.uid);
      gsap.to(d.view, {
        x: t.x,
        y: t.y,
        rotation: t.rotation,
        duration: 0.5,
        ease: 'elastic.out(1, 0.6)',
        overwrite: 'auto',
      });
    }
    this.#layout(0.2);
    this.#drawArrow();
  }

  #overLane(p: { x: number; y: number }): boolean {
    return (
      p.y > Y.divider - DROP_PAST_LINE &&
      p.y < Y.playerBoard + LANE_H / 2 + 40 &&
      Math.abs(p.x - CENTER_X) < LANE_W / 2 + 40
    );
  }

  #slotAt(x: number): number {
    const n = this.#boards[this.me].length;
    let best = 0;
    for (let j = 0; j <= n; j++) {
      if (Math.abs(slotX(j, n) - x) < Math.abs(slotX(best, n) - x)) best = j;
    }
    const allowed = this.#highlights?.positions ?? [];
    return allowed.includes(best) || allowed.length === 0 ? best : (allowed[0] ?? best);
  }

  /** Which character (hero or minion uid) is under a design-space point. */
  #characterAt(x: number, y: number): number | null {
    for (const side of Object.values(this.#sides)) {
      if (Math.hypot(x - side.hero.x, y - side.hero.y) <= HERO_R + 10) return side.hero.entityUid;
    }
    for (const [uid, v] of this.#minions) {
      if (Math.abs(x - v.x) <= MINION_W / 2 + 8 && Math.abs(y - v.y) <= MINION_H / 2 + 8)
        return uid;
    }
    return null;
  }

  #arrowSource(): { x: number; y: number } | null {
    const sel = this.#selection;
    const h = this.#highlights;
    if (!sel || !h || h.targets.size === 0) return null;
    if (sel.kind === 'attacker') {
      const v = this.#minions.get(sel.uid);
      return v ? { x: v.x, y: v.y } : null;
    }
    if (sel.kind === 'heroPower') return this.#sides[this.me].heroPower.position;
    if (sel.target !== undefined) {
      const p = this.#pos(sel.target);
      return { x: p.x, y: p.y };
    }
    if (sel.position !== undefined) {
      return { x: slotX(sel.position, this.#boards[this.me].length), y: Y.playerBoard };
    }
    const v = this.#handViews.get(sel.uid);
    return v ? { x: v.x, y: v.y - CARD_H / 2 } : null;
  }

  /** Targeting arrow: straight ahead, curving as it moves sideways (05-animations.md §3). */
  #drawArrow(): void {
    const g = this.#arrow;
    g.clear();
    const from = this.#arrowSource();
    if (!from) return;
    const to = this.#pointer;
    const over = this.#characterAt(to.x, to.y);
    const valid = over !== null && !!this.#highlights?.targets.has(over);
    const lethal = valid && over !== null && !!this.#forecast.get(over)?.has(over);
    const color = lethal ? COLORS.lethal : valid ? COLORS.target : COLORS.selected;
    const { x: cx, y: cy } = arrowControl(from, to);
    g.moveTo(from.x, from.y)
      .quadraticCurveTo(cx, cy, to.x, to.y)
      .stroke({ width: 12, color, alpha: 0.9, cap: 'round' });
    const angle = Math.atan2(to.y - cy, to.x - cx);
    const head = 34;
    g.poly([
      to.x + Math.cos(angle) * 10,
      to.y + Math.sin(angle) * 10,
      to.x - Math.cos(angle - 0.5) * head,
      to.y - Math.sin(angle - 0.5) * head,
      to.x - Math.cos(angle + 0.5) * head,
      to.y - Math.sin(angle + 0.5) * head,
    ]).fill(color);
  }

  // -------------------------------------------------------------------------
  // SceneApi: event animations (05-animations.md §2)
  // -------------------------------------------------------------------------

  #pos(uid: number): { x: number; y: number } {
    const m = this.#minions.get(uid);
    if (m) return { x: m.x, y: m.y };
    for (const side of Object.values(this.#sides))
      if (side.hero.entityUid === uid) return side.hero.position;
    return { x: CENTER_X, y: BOARD_CENTER_Y };
  }

  #refresh(uid: number): void {
    const e = this.#entities.get(uid);
    if (!e) return;
    const mark = this.#trapMark(e);
    const m = this.#minions.get(uid);
    m?.update(e);
    m?.setTrap(mark);
    for (const side of Object.values(this.#sides)) {
      if (side.hero.entityUid !== uid) continue;
      side.hero.update(e);
      side.hero.setTrap(mark);
    }
  }

  #d(seconds: number): number {
    return this.reducedMotion ? seconds * 0.6 : seconds;
  }

  /** The board has been there since the mulligan: the game goes on without a break. */
  gameStarted(): Timeline {
    return gsap.timeline();
  }

  banner(text: string): Timeline {
    const tl = gsap.timeline();
    if (!text) return tl;
    const banner = new BannerView(text);
    banner.position.set(CENTER_X, BOARD_CENTER_Y);
    banner.scale.set(0.6);
    banner.alpha = 0;
    this.#fxLayer.addChild(banner);
    tl.to(banner, { alpha: 1, duration: this.#d(0.2) });
    tl.to(banner.scale, { x: 1, y: 1, duration: this.#d(0.25), ease: 'back.out(2)' }, 0);
    tl.to(banner, { alpha: 0, duration: this.#d(0.25) }, `+=${this.#d(0.4)}`);
    tl.call(() => destroyView(banner));
    return tl;
  }

  returnToDeck(player: PlayerId, uids: readonly number[], count: number): Timeline {
    const tl = gsap.timeline();
    if (count === 0) return tl;
    const deck = this.#sides[player].deck;
    const views =
      player === this.me
        ? uids.map((uid) => this.#handViews.get(uid) ?? null)
        : this.#opponentHandKeys.slice(0, count).map((key) => this.#removeBack(key));
    if (player === this.me) {
      this.#openSlots = uids.map((uid) => this.#hand.indexOf(uid)).filter((i) => i >= 0);
      for (const uid of uids) {
        this.#handViews.delete(uid);
        this.#handCardIds.delete(uid);
      }
      this.#hand = this.#hand.filter((uid) => !uids.includes(uid));
    }
    for (const v of views) {
      if (!v) continue;
      if (player !== this.me) {
        destroyView(v);
        continue;
      }
      v.eventMode = 'none';
      tl.to(v, { x: deck.x, y: deck.y, duration: this.#d(0.35), ease: 'power2.in' }, 0);
      tl.to(v.scale, { x: 0.5, y: 0.5, duration: this.#d(0.35) }, 0);
      tl.call(() => destroyView(v), [], this.#d(0.35));
    }
    this.#layout(this.#d(0.25), tl);
    tl.call(() => deck.update(this.#deckCount(player) + count));
    return tl;
  }

  spirit(player: PlayerId, current: number, max: number): Timeline {
    const view = this.#sides[player].spirit;
    const tl = gsap.timeline();
    // The pulse runs alongside whatever comes next; it must not delay a card just played.
    tl.call(() => {
      if (view.destroyed) return;
      view.update(current, max);
      gsap.fromTo(
        view.scale,
        { x: 1.08, y: 1.08 },
        { x: 1, y: 1, duration: this.#d(0.3), ease: 'power2.out', overwrite: 'auto' },
      );
    });
    tl.to({}, { duration: 0.01 });
    return tl;
  }

  drawCard(player: PlayerId, uid: number, cardId: string | null): Timeline {
    const tl = gsap.timeline();
    const deck = this.#sides[player].deck;
    tl.call(() => deck.update(Math.max(0, this.#deckCount(player) - 1)));
    if (player === this.me) {
      this.#handCardIds.set(uid, cardId);
      const v = this.#createHandCard(uid, cardId, deck.x, deck.y);
      v.scale.set(0.5);
      const slot = this.#openSlots.shift();
      if (slot === undefined) this.#hand.push(uid);
      else {
        const stillOpen = this.#openSlots.filter((s) => s < slot).length;
        this.#hand.splice(slot - stillOpen, 0, uid);
      }
      const t = this.#handTarget(uid);
      tl.to(
        v,
        { x: t.x, y: t.y, rotation: t.rotation, duration: this.#d(0.45), ease: 'power2.inOut' },
        0,
      );
      // Flip face up mid-way: squash to 0 width and back.
      tl.fromTo(
        v.scale,
        { x: 0.05, y: 0.6 },
        { x: HAND_SCALE, y: HAND_SCALE, duration: this.#d(0.45), ease: 'power2.out' },
        0,
      );
      this.#layout(this.#d(0.3), tl);
    } else {
      const back = this.#addBack(uid, deck.x, deck.y);
      back.alpha = 0;
      tl.to(back, { alpha: 1, duration: 0.1 }, 0);
      this.#layout(this.#d(0.35), tl);
    }
    return tl;
  }

  #deckCount(player: PlayerId): number {
    return Number(this.#sides[player].deck.countText);
  }

  generateCard(player: PlayerId, uid: number, cardId: string | null): Timeline {
    const tl = gsap.timeline();
    if (player === this.me) {
      this.#handCardIds.set(uid, cardId);
      const v = this.#createHandCard(uid, cardId, CENTER_X, Y.playerHand - 200);
      v.alpha = 0;
      this.#hand.push(uid);
      tl.to(v, { alpha: 1, duration: this.#d(0.2) });
      tl.add(this.#fxLayer.burst(CENTER_X, Y.playerHand - 200, COLORS.shield, 12, 80, 0.3), 0);
      const t = this.#handTarget(uid);
      tl.to(v, { x: t.x, y: t.y, rotation: t.rotation, duration: this.#d(0.3) });
      this.#layout(this.#d(0.3), tl);
    } else {
      const back = this.#addBack(uid, CENTER_X, 140);
      back.alpha = 0;
      tl.to(back, { alpha: 1, duration: this.#d(0.2) });
      this.#layout(this.#d(0.3), tl);
    }
    return tl;
  }

  burnCard(player: PlayerId, uid: number, cardId: string): Timeline {
    const tl = gsap.timeline();
    const deck = this.#sides[player].deck;
    const v = new CardView(uid, this.#card(cardId));
    v.position.set(deck.x - 200, deck.y);
    v.scale.set(0.2);
    this.#fxLayer.addChild(v);
    tl.call(() => deck.update(Math.max(0, this.#deckCount(player) - 1)));
    tl.to(v.scale, { x: 1.2, y: 1.2, duration: this.#d(0.3), ease: 'back.out(1.5)' });
    tl.to(v, { alpha: 0, duration: this.#d(0.4) }, `+=${this.#d(0.2)}`);
    tl.add(this.#fxLayer.burst(v.x, v.y, COLORS.fire, 20, 120, 0.5), '<');
    tl.call(() => destroyView(v));
    return tl;
  }

  fatigue(player: PlayerId, amount: number): Timeline {
    const deck = this.#sides[player].deck;
    const tl = gsap.timeline();
    tl.add(shake(deck, 12, this.reducedMotion));
    tl.add(
      this.#fxLayer.floatText(
        deck.x,
        deck.y - 90,
        `Fatigue ${amount}`,
        COLORS.damagedOnDark,
        36,
        this.#d(0.7),
      ),
      0,
    );
    return tl;
  }

  playCard(player: PlayerId, uid: number, cardId: string | null): Timeline {
    const tl = gsap.timeline();
    const card = this.#card(cardId);
    let v: CardView | null;
    if (player === this.me) {
      if (this.#dropped?.uid === uid && card?.type !== 'minion') {
        // A dropped minion keeps its gap until summon() fills it, so the others never move.
        this.#dropped = null;
        this.#gap = null;
      }
      v = this.#handViews.get(uid) ?? null;
      this.#handViews.delete(uid);
      this.#hand = this.#hand.filter((u) => u !== uid);
      if (v) {
        this.#handLayer.removeChild(v);
        this.#fxLayer.addChild(v);
      }
      if (v && card?.type === 'minion') {
        // The card stays visible; summon() moves it into its slot and swaps in the minion.
        this.#pendingMinionCards.set(uid, v);
        v = null;
      }
      // The hand closes its gap alongside the summon or spell that follows.
      this.#layout(this.#d(0.25));
      tl.to({}, { duration: 0.01 });
    } else {
      // Opponent: a card back flies to the centre and is shown face up.
      const key = this.#opponentHandKeys.includes(uid)
        ? uid
        : (this.#opponentHandKeys.at(-1) ?? null);
      const back = key === null ? null : this.#backViews.get(key);
      // Read while it is still in the hand.
      const start = back ? this.#world.toLocal(back.getGlobalPosition()) : { x: CENTER_X, y: 0 };
      if (key !== null) destroyView(this.#removeBack(key));
      v = new CardView(uid, card, this.#backs[player]);
      v.position.set(start.x, start.y);
      v.scale.set(RIVAL_HAND_SCALE);
      this.#fxLayer.addChild(v);
      const { a, b } = this.#world.worldTransform;
      this.#startBending(v, Math.hypot(a, b) * 1.3);
      this.#rivalCarries = v;
      tl.to(v, { x: CENTER_X, y: BOARD_CENTER_Y, duration: this.#d(0.3), ease: 'power2.out' });
      tl.to(v.scale, { x: 1.2, y: 1.2, duration: this.#d(0.3), ease: 'power2.out' }, 0);
      tl.to({}, { duration: this.#d(0.3) });
      this.#layout(this.#d(0.25), tl);
      if (card?.type === 'minion') {
        this.#pendingMinionCards.set(uid, v);
        v = null;
      }
    }
    if (cardId !== null) this.#sourceCards.set(uid, cardId);
    this.#hits = null;
    if (this.#inFlight) destroyView(this.#inFlight);
    this.#inFlight = v;
    return tl;
  }

  summon(player: PlayerId, uid: number, cardId: string, position: number): Timeline {
    const tl = gsap.timeline();
    const card = this.#card(cardId);
    if (!card) return tl;
    const e = baseEntity(uid, player, card);
    this.#entities.set(uid, e);
    const board = this.#boards[player];
    board.splice(Math.min(position, board.length), 0, uid);
    if (this.#dropped?.uid === uid) {
      this.#dropped = null;
      this.#gap = null;
    }
    const v = this.#minions.get(uid) ?? this.#createMinion(e);
    if (!v) return tl;
    const target = this.#minionTarget(player, uid);
    const played = this.#pendingMinionCards.get(uid);
    // Let go: it swings flat and settles as it goes into its slot.
    if (played && played === this.#rivalCarries) this.#rivalCarries = null;
    this.#pendingMinionCards.delete(uid);
    this.#layout(this.#d(0.2), tl);
    // Touchdown: the tap, dust and shake all happen here.
    const landing = this.#d(played && !played.destroyed ? 0.22 : 0.26);
    // The card sound's tap comes about 0.1 s in.
    tl.addLabel(IMPACT, Math.max(0, landing - 0.1));
    if (played && !played.destroyed) {
      // Continuous: the card flies into its slot, shrinks to minion size and is replaced by the
      // minion in the same frame, so nothing ever disappears.
      const move = landing;
      v.position.set(target.x, target.y);
      v.scale.set(1);
      v.alpha = 0;
      played.zIndex = 300;
      tl.to(
        played,
        { x: target.x, y: target.y, rotation: 0, alpha: 1, duration: move, ease: 'power2.inOut' },
        0,
      );
      tl.to(
        played.scale,
        { x: MINION_W / CARD_W, y: MINION_H / CARD_H, duration: move, ease: 'power2.inOut' },
        0,
      );
      tl.set(v, { alpha: 1 }, move);
      tl.call(() => destroyView(played), [], move);
      tl.fromTo(
        v.scale,
        { x: 1.12, y: 1.12 },
        { x: 1, y: 1, duration: this.#d(0.18), ease: 'back.out(3)' },
        move,
      );
    } else {
      v.position.set(target.x, target.y - 70);
      v.scale.set(1.35);
      v.alpha = 0;
      tl.to(v, { alpha: 1, duration: this.#d(0.1) }, this.#d(0.1));
      tl.to(v, { y: target.y, duration: this.#d(0.25), ease: 'back.out(2.5)' }, this.#d(0.15));
      tl.to(v.scale, { x: 1, y: 1, duration: this.#d(0.25), ease: 'back.out(2.5)' }, this.#d(0.15));
    }
    tl.add(
      this.#fxLayer.burst(target.x, target.y + MINION_H / 2, COLORS.dust, 10, 70, 0.35),
      landing,
    );
    if (card.cost >= 5) tl.add(shake(this.#world, 6, this.reducedMotion), landing);
    return tl;
  }

  castSpell(player: PlayerId, uid: number, cardId: string, target: number | null): Timeline {
    const tl = gsap.timeline();
    let v = this.#inFlight;
    this.#inFlight = null;
    this.#rivalCarries = null;
    if (!v) {
      v = new CardView(uid, this.#card(cardId));
      v.position.set(CENTER_X, BOARD_CENTER_Y);
      this.#fxLayer.addChild(v);
    }
    const card = v;
    tl.to(card, {
      x: CENTER_X,
      y: BOARD_CENTER_Y,
      rotation: 0,
      duration: this.#d(0.2),
      ease: 'power2.out',
    });
    tl.to(card.scale, { x: 1.3, y: 1.3, duration: this.#d(0.2) }, 0);
    tl.to(card, { alpha: 0, duration: this.#d(0.2) }, `+=${this.#d(0.1)}`);
    tl.call(() => destroyView(card));
    const color = player === this.me ? COLORS.selected : COLORS.fire;
    this.#sourceCards.set(uid, cardId);
    this.#hits = null;
    const style = this.hitStyle(uid);
    if (style === 'smoke') {
      tl.add(this.#fxLayer.smoke(CENTER_X, BOARD_CENTER_Y, this.#d(0.4)), '-=0.15');
    } else if (style === 'poison' && target !== null) {
      const to = this.#pos(target);
      tl.add(this.#fxLayer.drips(to.x, to.y, this.#d(0.5)), '-=0.15');
    } else if (style === 'slash_vertical' && target !== null) {
      // Reversal: a glint on the minion that takes the stance.
      const to = this.#pos(target);
      tl.add(this.#fxLayer.slash(to.x, to.y, Math.PI / 2, 170, this.#d(0.35)), '-=0.15');
    } else if (style === 'quake') {
      tl.addLabel(IMPACT, '-=0.15');
      tl.add(shake(this.#world, 18, this.reducedMotion), IMPACT);
      for (const x of [-600, -300, 0, 300, 600]) {
        tl.add(
          this.#fxLayer.burst(CENTER_X + x, BOARD_CENTER_Y, COLORS.dust, 12, 130, this.#d(0.5)),
          IMPACT,
        );
      }
    } else if (style === 'sand') {
      const y = player === this.me ? Y.opponentBoard : Y.playerBoard;
      tl.add(
        this.#fxLayer.sandThrow({ x: CENTER_X, y: BOARD_CENTER_Y }, { x: CENTER_X, y }),
        '-=0.15',
      );
    } else if (style === 'heal') {
      const y = player === this.me ? Y.playerBoard : Y.opponentBoard;
      tl.add(this.#fxLayer.burst(CENTER_X, y, COLORS.heal, 20, 260, this.#d(0.5)), '-=0.15');
    } else if (style === 'curse') {
      const y = player === this.me ? Y.opponentBoard : Y.playerBoard;
      const to = target === null ? { x: CENTER_X, y } : this.#pos(target);
      tl.add(this.#fxLayer.curse(to.x, to.y, target === null ? 260 : 80, this.#d(0.5)), '-=0.15');
    } else if (style !== 'magic' && style !== 'blunt') {
      // Blades and projectiles are drawn by each hit (see `damage`).
    } else if (target !== null) {
      const to = this.#pos(target);
      tl.add(
        this.#fxLayer.projectile(CENTER_X, BOARD_CENTER_Y, to.x, to.y, color, this.#d(0.25)),
        '-=0.15',
      );
    } else {
      tl.add(this.#fxLayer.burst(CENTER_X, BOARD_CENTER_Y, color, 20, 200, 0.4), '-=0.15');
    }
    return tl;
  }

  pulse(uid: number, label: string): Timeline {
    const tl = gsap.timeline();
    const source = this.#entities.get(uid);
    if (
      label === 'Kiai' &&
      this.#card(source?.cardId ?? null)?.effects.some(
        (e) => e.action.type === 'remove_keyword' && e.target === 'all_enemies',
      )
    ) {
      // Spotter: a light sweeps across the enemy board.
      const y = source?.owner === this.me ? Y.opponentBoard : Y.playerBoard;
      tl.add(this.#fxLayer.sweep(y, LANE_W, LANE_H, this.#d(0.5)), 0);
    }
    const v = this.#minions.get(uid);
    const p = this.#pos(uid);
    if (v && v.parent)
      tl.fromTo(v.scale, { x: 1.15, y: 1.15 }, { x: 1, y: 1, duration: this.#d(0.25) });
    tl.add(this.#fxLayer.floatText(p.x, p.y - 60, label, COLORS.shield, 24, this.#d(0.4)), 0);
    return tl;
  }

  heroPower(player: PlayerId, powerId: string, target: number | null): Timeline {
    const tl = gsap.timeline();
    const button = this.#sides[player].heroPower;
    const power = gameData.powerDb[powerId];
    this.#hits = null;
    tl.to(button.scale, { x: 0, duration: this.#d(0.1) });
    tl.call(() => button.update(true, 'none'));
    tl.to(button.scale, { x: 1, duration: this.#d(0.1) });
    if (target !== null && (power?.fx ?? 'magic') === 'magic') {
      const to = this.#pos(target);
      tl.add(this.#fxLayer.projectile(button.x, button.y, to.x, to.y, COLORS.blade, this.#d(0.25)));
    } else if (target !== null && power?.fx === 'sand') {
      const to = this.#pos(target);
      tl.add(this.#fxLayer.sandThrow({ x: button.x, y: button.y }, { x: to.x, y: to.y }));
    } else if (target !== null && power?.fx === 'devour') {
      const to = this.#pos(target);
      const close = this.#d(0.4);
      tl.add(this.#fxLayer.devour(to.x, to.y, close));
      tl.add(shake(this.#world, 12, this.reducedMotion), `-=${this.#d(0.1)}`);
    }
    return tl;
  }

  // -------------------------------------------------------------------------
  // Attacks and hits (13-classes.md §11.6)
  // -------------------------------------------------------------------------

  #sideOfHero(uid: number): Side | null {
    return Object.values(this.#sides).find((x) => x.hero.entityUid === uid) ?? null;
  }

  #characterView(uid: number): MinionView | HeroView | null {
    return this.#minions.get(uid) ?? this.#sideOfHero(uid)?.hero ?? null;
  }

  #home(uid: number): Point | null {
    const side = this.#sideOfHero(uid);
    if (side) return { x: CENTER_X, y: side.seat === this.me ? Y.playerHero : Y.opponentHero };
    const owner = this.#entities.get(uid)?.owner;
    if (owner === undefined || !this.#boards[owner].includes(uid)) return null;
    return this.#minionTarget(owner, uid);
  }

  hitStyle(source: number | null): FxStyle {
    if (source === null) return 'blunt';
    const side = this.#sideOfHero(source);
    if (side) return gameData.powerDb[this.#powerIds[side.seat]]?.fx ?? 'magic';
    const card = this.#card(
      this.#sourceCards.get(source) ?? this.#entities.get(source)?.cardId ?? null,
    );
    if (!card) return 'blunt';
    return card.fx ?? DEFAULT_FX[card.type];
  }

  /** A minion readies its weapon: it lifts a little where it stands, with a glint of steel. */
  #ready(v: MinionView, uid: number, tl: Timeline): number {
    const time = this.#d(0.2);
    const home = this.#home(uid) ?? { x: v.x, y: v.y };
    v.zIndex = RAISED;
    tl.to(v.scale, { x: 1.08, y: 1.08, duration: time, ease: 'power2.out' }, 0);
    tl.add(this.#fxLayer.glint(home.x, home.y, MINION_W * 0.55, time), 0);
    return time;
  }

  /** The attacker never leaves its place: it readies its weapon; the hit itself is `damage`. */
  attack(attacker: number, defender: number): Timeline {
    const tl = gsap.timeline();
    const a = this.#characterView(attacker);
    if (!a) return tl;
    this.#releaseAttack();
    this.#attack = { attacker, defender };
    this.#hits = null;
    const from = { x: a.x, y: a.y };
    const isHero = this.#sideOfHero(attacker) !== null;
    this.#heroStrike = isHero ? { attacker, defender } : null;
    if (isHero) {
      // The hero draws and stays where it is; the cut is `damage`.
      const draw = this.#d(KATANA.draw);
      tl.to({}, { duration: draw }, 0);
      tl.add(this.#fxLayer.ring(from.x, from.y, COLORS.white, HERO_R, draw), 0);
      tl.add(this.#fxLayer.glint(from.x, from.y, HERO_R, draw), 0);
      if (!this.reducedMotion) tl.to(this.#dim, { alpha: KATANA_DIM, duration: draw * 0.6 }, 0);
      return tl;
    }
    const minion = this.#minions.get(attacker);
    if (minion) this.#ready(minion, attacker, tl);
    return tl;
  }

  /** The attacker goes home in the background, so nothing waits for it. */
  #releaseAttack(delay = 0): void {
    this.#lighten();
    const attack = this.#attack;
    this.#attack = null;
    if (attack) this.#sendHome(attack.attacker, delay);
  }

  #lighten(): void {
    if (this.#dim.alpha > 0) {
      gsap.to(this.#dim, { alpha: 0, duration: this.#d(0.2), overwrite: true });
    }
  }

  #sendHome(uid: number, delay: number): void {
    const v = this.#characterView(uid);
    const home = this.#home(uid);
    if (!v || !home) return;
    gsap.to(v, { ...home, duration: this.#d(0.22), delay, ease: 'power2.out', overwrite: 'auto' });
    gsap.to(v.scale, { x: 1, y: 1, duration: this.#d(0.2), delay, overwrite: 'auto' });
    v.zIndex = 0;
  }

  /**
   * Draws one hit: travel (if the weapon flies) and impact. Returns the timeline and the moment
   * of impact; the number and the health change appear `hold` later. `cut`: the line a blade drew.
   * `launch`: when the arrow or star sets off, if there is one.
   */
  #hit(source: number | null, target: number, heavy: boolean, kills: boolean): Hit {
    const tl = gsap.timeline();
    const fx = this.#fxLayer;
    const to = { x: this.#pos(target).x, y: this.#pos(target).y };
    if (source === null) return { tl, impact: 0, hold: 0, cut: null, launch: null, wound: null };

    const index = this.#hits?.source === source ? this.#hits.count : 0;
    const first = this.#hits?.source === source ? this.#hits.first : to;
    this.#hits = { source, count: index + 1, first };

    const style = this.hitStyle(source);
    const inPlay = this.#characterView(source) !== null;
    const origin = inPlay ? { x: this.#pos(source).x, y: this.#pos(source).y } : null;
    const from: Point = origin ?? { x: CENTER_X, y: BOARD_CENTER_Y };
    const dir = Math.sign(to.x - from.x) || 1;
    const down = Math.sign(to.y - from.y) || -1;
    const dur = this.#d(CUT_TIME);
    let impact = 0;
    let hold = 0;
    let cut: Cut | null = null;
    let launch: number | null = this.flies(source) ? 0 : null;
    // Killing arrows and stars go right through.
    const through = kills && !this.reducedMotion;
    let at: Point = { x: 0, y: 0 };
    const slash = (angle: number, length: number, color?: number) => {
      cut = { angle, length };
      tl.add(fx.slash(to.x, to.y, angle, length, dur, color), impact);
    };

    switch (style) {
      case 'slash_horizontal':
        slash(dir > 0 ? 0 : Math.PI, 190);
        break;
      case 'slash_vertical':
        slash(Math.PI / 2, 220);
        break;
      case 'slash_diagonal': {
        if (this.#sideOfHero(source)) {
          impact = this.#d(KATANA.stroke);
          hold = this.reducedMotion ? 0 : KATANA.hold;
          cut = { angle: KATANA_ANGLE, length: KATANA_LENGTH };
          const times = { stroke: impact, hold, fade: this.#d(KATANA.fade) };
          tl.add(fx.katana(to.x, to.y, KATANA_ANGLE, KATANA_LENGTH, times, KATANA_SIDE), 0);
          break;
        }
        // Slash: one big cut, then smaller ones flick to the neighbours.
        const small = !inPlay && index > 0;
        impact = small ? this.#d(0.1) : 0;
        const falling = small && to.x < first.x;
        slash(falling ? (Math.PI * 3) / 4 : Math.PI / 4, small ? 110 : 220);
        break;
      }
      case 'double_cut':
        // Down, then up.
        impact = index * this.#d(0.3);
        slash(index % 2 === 0 ? Math.PI / 2 : -Math.PI / 2, 210);
        break;
      case 'clash':
        tl.add(fx.clash(to.x, to.y, dur), 0);
        cut = { angle: Math.random() < 0.5 ? Math.PI / 4 : (Math.PI * 3) / 4, length: 150 };
        break;
      case 'thrown_star':
        // Kunai Runner attacks with a blade in hand; thrown stars come from spells.
        if (inPlay) {
          slash(Math.PI / 4, 130);
        } else {
          impact = this.#d(0.22);
          tl.add(fx.thrownStar(from, to, impact, through), 0);
        }
        break;
      case 'arrow': {
        // Long Shot flies straight; an archer that strikes back looses a quick arrow.
        const hero = this.#sideOfHero(source) !== null;
        impact = this.#d(hero ? 0.3 : 0.2);
        tl.add(fx.arrow(from, to, hero ? 0 : 50, impact, { through }), 0);
        break;
      }
      case 'arrow_volley':
        if (index === 0 || this.#attack?.attacker !== source) {
          impact = this.#d(0.2);
          tl.add(fx.arrow(from, to, 40, impact, { through }), 0);
        } else {
          // Splits on impact into smaller arrows for the neighbours.
          impact = this.#d(0.32);
          launch = this.#d(0.2);
          tl.add(fx.arrow(first, to, 25, this.#d(0.12), { size: 0.6, through }), this.#d(0.2));
        }
        break;
      case 'arrow_rain': {
        const start = index * this.#d(0.11);
        impact = start + this.#d(0.18);
        launch = start;
        at = { x: ((index * 37) % 60) - 30, y: ((index * 23) % 40) - 20 };
        const land = { x: to.x + at.x, y: to.y + at.y };
        tl.add(
          fx.arrow({ x: land.x + 60, y: -60 }, land, 0, this.#d(0.18), { size: 0.8, through }),
          start,
        );
        break;
      }
      case 'arrow_pierce':
        // Straight through the minion, then on to the hero with the excess.
        if (index === 0) {
          impact = this.#d(0.14);
          tl.add(fx.arrow(from, to, 0, impact, { stick: false, through }), 0);
        } else {
          impact = this.#d(0.28);
          launch = this.#d(0.14);
          tl.add(fx.arrow(first, to, 0, this.#d(0.14)), this.#d(0.14));
        }
        break;
      case 'arrow_pin':
        impact = this.#d(0.2);
        tl.add(fx.arrow(from, to, 30, impact, { through }), 0);
        tl.add(fx.ring(to.x, to.y, COLORS.frozen, 46, this.#d(0.35)), impact);
        break;
      case 'poison':
        slash(Math.PI / 4, 130, COLORS.poison);
        break;
      case 'trap_caltrops':
        tl.add(fx.spikes(to.x, to.y + MINION_H / 2, this.#d(0.5)), 0);
        break;
      case 'thrust': {
        // A spear goes in along the line from its bearer.
        const angle = Math.atan2(to.y - from.y, to.x - from.x);
        impact = this.#d(0.16);
        tl.add(fx.spear(to.x, to.y, angle, impact), 0);
        break;
      }
      case 'blunt':
        tl.add(fx.blow(to.x, to.y, Math.PI / 2 - dir * 0.5, dur), 0);
        break;
      case 'trap_feint':
      case 'trap_throw':
      case 'smoke':
        tl.add(fx.ring(to.x, to.y, COLORS.white, 60, this.#d(0.2)), 0);
        break;
      case 'sand':
        tl.add(fx.burst(to.x, to.y, COLORS.sand, 14, 70, this.#d(0.35)), 0);
        break;
      case 'quake':
        tl.add(fx.burst(to.x, to.y + MINION_H / 2, COLORS.dust, 12, 80, this.#d(0.4)), 0);
        break;
      case 'fox_fire':
        impact = this.#d(0.3);
        tl.add(fx.projectile(from.x, from.y, to.x, to.y, COLORS.foxFire, impact), 0);
        break;
      case 'curse':
        tl.add(fx.curse(to.x, to.y, 70, this.#d(0.4)), 0);
        break;
      case 'devour':
      case 'heal':
      case 'trap_paralyze':
        tl.add(fx.ring(to.x, to.y, COLORS.frozen, 60, this.#d(0.25)), 0);
        break;
      case 'magic':
        // Spells and hero powers send their own; a minion's magic flies from where it stands.
        if (this.#minions.has(source)) {
          impact = this.#d(0.25);
          tl.add(fx.projectile(from.x, from.y, to.x, to.y, COLORS.blade, impact), 0);
        }
        break;
    }

    // Poison rides on whatever hit carried it.
    const poisonous =
      style === 'poison' || !!this.#entities.get(source)?.keywords.includes('poisonous');
    if (poisonous && this.#minions.has(target)) {
      this.#poisoned.add(target);
      tl.add(fx.drips(to.x, to.y, this.#d(0.5)), impact);
    }

    const katana = style === 'slash_diagonal' && this.#sideOfHero(source) !== null;
    // Knock-back: away from where the hit came from, back home afterwards.
    const view = katana ? this.#characterView(target) : this.#minions.get(target);
    if (view && !this.reducedMotion && style !== 'magic' && target !== this.#attack?.attacker) {
      const push = heavy ? 16 : 9;
      const horizontal = style === 'slash_horizontal' || style === 'thrown_star';
      // A katana pushes along its cut.
      const nx = katana ? KATANA_SIDE * push * 0.7 : horizontal ? dir * push : 0;
      const ny = katana
        ? push * 0.7
        : horizontal
          ? 0
          : style === 'slash_vertical'
            ? push
            : down * push;
      tl.call(
        () => {
          const home = this.#home(target);
          if (view.destroyed || !home) return;
          gsap.set(view, { x: home.x + nx, y: home.y + ny });
          gsap.to(view, { ...home, duration: 0.2, ease: 'power2.out', overwrite: 'auto' });
        },
        [],
        impact + hold,
      );
    }
    // Poison kills dissolve instead.
    const line = cut as Cut | null;
    const wound =
      through && !this.#poisoned.has(target)
        ? woundOf(style, line?.angle ?? null, Math.atan2(to.y - from.y, to.x - from.x), at)
        : null;
    return { tl, impact, hold, cut, launch, wound };
  }

  /** The struck minion's turn. Returns when the hit starts; the caller lets the minion settle. */
  #strikeBack(s: { attacker: number; defender: number }, tl: Timeline): number {
    const v = this.#minions.get(s.defender);
    return v ? this.#ready(v, s.defender, tl) : 0;
  }

  flies(source: number): boolean {
    const style = this.hitStyle(source);
    if (style === 'thrown_star') return this.#characterView(source) === null;
    return style.startsWith('arrow');
  }

  wardedFrom(uid: number): number | null {
    return this.#warded?.uid === uid ? this.#warded.attacker : null;
  }

  isHero(uid: number): boolean {
    return this.#sideOfHero(uid) !== null;
  }

  /** Who draws blood with a hit from this source (for the drawing and its sound). */
  bleeds(source: number | null): 'hero' | 'minion' | null {
    if (source === null || this.reducedMotion) return null;
    if (this.#sideOfHero(source)) {
      return BLOODLESS_POWERS.has(this.hitStyle(source)) ? null : 'hero';
    }
    // Arrows and stars draw blood whoever sends them, spells too.
    if (this.flies(source)) return 'minion';
    // So do the blades of spells (Slash, Swallow Cut).
    if (BLADE_SPELLS.has(this.hitStyle(source))) return 'minion';
    return this.#minions.has(source) && !BLOODLESS.has(this.hitStyle(source)) ? 'minion' : null;
  }

  /** Heroes' hits spray blood to one side; minions' hits only fling a few drops. */
  #bloodOf(
    source: number,
    p: Point,
    level: BloodLevel | 'scratch',
    cut: Cut | null,
  ): { drops: Spray; time: number } | null {
    const by = this.bleeds(source);
    if (!by) return null;
    const from = this.#pos(source);
    if (by === 'hero') {
      // A katana's blood flies the way its curved cut bulges, against its side.
      return {
        drops: makeSpray(
          level,
          cut ? (-KATANA_SIDE as 1 | -1) : bloodSide(p.x - from.x, Math.random),
        ),
        time: 0.6,
      };
    }
    const away = Math.atan2(p.y - from.y, p.x - from.x);
    const fleck = level === 'scratch' ? 'light' : level;
    return { drops: makeFleck(fleck, away, cut), time: 0.45 };
  }

  damage(source: number | null, target: number, amount: number, healthAfter: number): Timeline {
    const tl = gsap.timeline();
    const p = { x: this.#pos(target).x, y: this.#pos(target).y };
    const kills = healthAfter <= 0 && this.#minions.has(target);
    const heavy = amount >= HEAVY_HIT || kills;
    const counter = this.#heroStrike;
    const strikesBack =
      counter !== null && source === counter.defender && target === counter.attacker;
    let start = 0;
    if (strikesBack) {
      this.#heroStrike = null;
      start = this.#strikeBack(counter, tl);
    }
    const {
      tl: hit,
      impact: travel,
      hold,
      cut,
      launch,
      wound,
    } = this.#hit(source, target, heavy, kills);
    // A katana's cut is heard when it lands, but shows its work after a moment of stillness.
    const landing = start + travel;
    const impact = landing + hold;
    const katana = source !== null && this.#sideOfHero(source) !== null && cut !== null;
    if (wound) {
      this.#wounds.set(target, wound);
      if (wound.kind === 'hole') {
        const view = this.#minions.get(target);
        tl.call(
          () => {
            if (view && !view.destroyed) view.punch(wound.holes);
          },
          [],
          impact,
        );
      }
    }
    tl.add(hit, start);
    if (strikesBack) {
      tl.call(() => this.#sendHome(counter.defender, heavy ? HIT_STOP : 0), [], impact);
    }
    tl.addLabel(IMPACT, landing);
    if (launch !== null) tl.addLabel(LAUNCH, start + launch);
    tl.call(
      () => {
        const e = this.#entities.get(target);
        if (e) {
          e.health = healthAfter;
          this.#refresh(target);
        }
      },
      [],
      impact,
    );
    // Heavy hits hold for a moment before the attacker pulls back.
    const a = this.#attack;
    if (a && (source === a.attacker || (source === a.defender && target === a.attacker))) {
      const delay = heavy ? HIT_STOP : 0;
      tl.call(() => this.#releaseAttack(delay), [], impact);
    }
    // Arrows and stars are sharp: no splash behind their number.
    const sharp = source !== null && this.flies(source);
    if (!sharp) tl.add(this.#fxLayer.splash(p.x, p.y, COLORS.splash, 50, this.#d(0.5)), impact);
    if (source !== null && amount > 0) {
      // A minion that survives a hero's hit bleeds little, however hard it was.
      const survives = healthAfter > 0 && this.#minions.has(target);
      const level =
        survives && this.bleeds(source) === 'hero'
          ? 'scratch'
          : bloodLevel(amount, healthAfter <= 0);
      const spray = this.#bloodOf(source, p, level, cut);
      const flies = travel > 0 && !cut;
      const delay = katana
        ? KATANA_BLOOD
        : cut
          ? BLOOD_IN_CUT
          : flies
            ? BLOOD_AFTER_IMPACT
            : BLOOD_IN_BLOW;
      if (spray && katana && wound) {
        this.#lateBlood.set(target, spray);
        // The minion comes apart once this is over.
        tl.to({}, { duration: this.#d(KATANA_WHOLE) }, impact);
      } else if (spray) {
        tl.add(
          this.#fxLayer.blood(p.x, p.y, spray.drops, this.#d(spray.time)),
          impact + this.#d(delay),
        );
      }
      const attacks = a !== null && (source === a.attacker || source === a.defender);
      const by = this.bleeds(source);
      if (kills && by !== 'hero' && (by === 'minion' || attacks)) {
        // Like the hero's blood, but less of it and the other way.
        const side = cut ? KATANA_SIDE : bloodSide(this.#pos(source).x - p.x, Math.random);
        this.#lateBlood.set(target, { drops: makeSpray('death', side), time: 0.7 });
      }
    }
    const number = this.#fxLayer.floatText(
      p.x,
      p.y,
      `-${amount}`,
      COLORS.white,
      sharp ? 42 : 48,
      this.#d(0.5),
      !sharp,
    );
    tl.add(number, impact);
    const shakes = heavy || (katana && this.isHero(target));
    if (shakes) {
      tl.add(shake(this.#world, amount >= HEAVY_HIT ? 14 : 6, this.reducedMotion), impact);
    }
    return tl;
  }

  // -------------------------------------------------------------------------
  // Traps, fights and Reload
  // -------------------------------------------------------------------------

  trapAttached(player: PlayerId, trap: number, host: number, cardId: string | null): Timeline {
    const tl = gsap.timeline();
    this.#trapCards.set(trap, cardId);
    const to = this.#pos(host);
    let v = this.#inFlight;
    this.#inFlight = null;
    this.#rivalCarries = null;
    if (!v) {
      v = new CardView(trap, player === this.me ? this.#card(cardId) : null, this.#backs[player]);
      v.position.set(CENTER_X, BOARD_CENTER_Y);
      this.#fxLayer.addChild(v);
    }
    const card = v;
    const land = this.#d(0.3);
    tl.addLabel(IMPACT, land);
    tl.to(card, { x: to.x, y: to.y, rotation: 0, duration: land, ease: 'power2.in' }, 0);
    tl.to(card.scale, { x: 0.22, y: 0.22, duration: land, ease: 'power2.in' }, 0);
    tl.call(
      () => {
        const e = this.#entities.get(host);
        if (e) e.trapUid = trap;
        this.#refresh(host);
        destroyView(card);
      },
      [],
      land,
    );
    tl.add(this.#fxLayer.ring(to.x, to.y, COLORS.trapEdge, 40, this.#d(0.25)), land);
    return tl;
  }

  /** Clears the token of a Trap that left its host. */
  #dropTrap(host: number): void {
    const e = this.#entities.get(host);
    if (e) e.trapUid = null;
    this.#refresh(host);
  }

  trapTriggered(trap: number, cardId: string, host: number): Timeline {
    const tl = gsap.timeline();
    this.#sourceCards.set(trap, cardId);
    this.#hits = null;
    const at = this.#pos(host);
    const mine =
      this.#boards[this.me].includes(host) || this.#sideOfHero(host) === this.#sides[this.me];
    const owner = mine ? this.me : ((1 - this.me) as PlayerId);
    const card = new CardView(trap, this.#card(cardId));
    const back = new CardView(trap, null, this.#backs[owner]);
    for (const v of [card, back]) {
      v.position.set(at.x, at.y);
      v.scale.set(0.22);
      this.#fxLayer.addChild(v);
    }
    card.visible = false;
    // Beside the fight, so it never hides the attacker and its target.
    const x = CENTER_X - 620;
    const move = { x, y: BOARD_CENTER_Y, duration: this.#d(0.25), ease: 'power2.out' };
    tl.call(() => this.#dropTrap(host), [], 0);
    tl.to([card, back], move, 0);
    tl.to(back.scale, { x: 0.02, y: 1.4, duration: this.#d(0.25) }, 0);
    tl.call(() => {
      destroyView(back);
      card.visible = true;
    });
    tl.fromTo(card.scale, { x: 0.02, y: 1.4 }, { x: 1.4, y: 1.4, duration: this.#d(0.15) });
    tl.add(this.#fxLayer.ring(x, BOARD_CENTER_Y, COLORS.trapEdge, 110, this.#d(0.3)), '<');
    tl.to(card, { alpha: 0, duration: this.#d(0.2) }, `+=${this.#d(0.6)}`);
    tl.call(() => destroyView(card));
    return tl;
  }

  trapDestroyed(_trap: number, host: number): Timeline {
    const tl = gsap.timeline();
    const p = this.#pos(host);
    tl.call(() => this.#dropTrap(host));
    if (this.#characterView(host)) {
      tl.add(this.#fxLayer.burst(p.x, p.y + 30, COLORS.trapEdge, 8, 50, this.#d(0.3)), 0);
    } else tl.to({}, { duration: 0.01 });
    return tl;
  }

  /** Feint: the attacker's blow goes astray in a puff of smoke, to its new target. */
  attackRedirected(attacker: number, _oldDefender: number, newDefender: number): Timeline {
    const tl = gsap.timeline();
    if (this.#attack?.attacker === attacker) this.#attack.defender = newDefender;
    if (this.#heroStrike?.attacker === attacker) this.#heroStrike.defender = newDefender;
    this.#hits = null;
    const v = this.#characterView(attacker);
    if (!v) return tl;
    tl.add(this.#fxLayer.smoke(v.x, v.y, this.#d(0.4)), 0);
    tl.fromTo(v, { alpha: 0.35 }, { alpha: 1, duration: this.#d(0.3) }, 0);
    return tl;
  }

  attackCancelled(attacker: number): Timeline {
    const tl = gsap.timeline();
    const p = this.#pos(attacker);
    this.#heroStrike = null;
    tl.call(() => this.#releaseAttack());
    if (this.#characterView(attacker)) {
      tl.add(
        this.#fxLayer.floatText(p.x, p.y - 60, 'Cancelled', COLORS.muted, 26, this.#d(0.4)),
        0,
      );
    }
    return tl;
  }

  /** Shoulder Throw: the minion is thrown in an arc back to its owner's hand. */
  returnToHand(uid: number, owner: PlayerId): Timeline {
    const tl = gsap.timeline();
    const v = this.#minions.get(uid);
    const cardId = this.#entities.get(uid)?.cardId ?? null;
    if (this.#attack?.attacker === uid) this.#attack = null;
    this.#boards[owner] = this.#boards[owner].filter((u) => u !== uid);
    this.#minions.delete(uid);
    const start = v ? { x: v.x, y: v.y } : { x: CENTER_X, y: BOARD_CENTER_Y };
    const handY = owner === this.me ? Y.playerHand : Y.opponentHand;
    const fly = this.#d(0.45);
    if (v) {
      v.zIndex = 60;
      const peak = Math.min(start.y, handY) - 80;
      tl.to(v, { x: CENTER_X, duration: fly, ease: 'none' }, 0);
      tl.to(v, { y: peak, duration: fly * 0.45, ease: 'power2.out' }, 0);
      tl.to(v, { y: handY, duration: fly * 0.55, ease: 'power2.in' }, fly * 0.45);
      if (!this.reducedMotion) tl.to(v, { rotation: Math.PI * 2, duration: fly, ease: 'none' }, 0);
      tl.call(() => destroyView(v), [], fly);
    }
    tl.call(
      () => {
        if (owner === this.me) {
          this.#handCardIds.set(uid, cardId);
          this.#sourceCards.delete(uid);
          if (!this.#handViews.has(uid)) this.#createHandCard(uid, cardId, CENTER_X, handY);
          this.#hand.push(uid);
        } else this.#addBack(uid, CENTER_X, handY);
        this.#layout(this.#d(0.2));
      },
      [],
      fly,
    );
    tl.to({}, { duration: this.#d(0.2) }, fly);
    return tl;
  }

  /** Both minions meet in the middle, clash, and go back while the damage shows. */
  fight(a: number, b: number): Timeline {
    const tl = gsap.timeline();
    const [x, y] = [this.#minions.get(a), this.#minions.get(b)];
    this.#hits = null;
    if (!x || !y) return tl;
    const mid = { x: (x.x + y.x) / 2, y: (x.y + y.y) / 2 };
    // Both stay in place; their blades meet between them.
    const meet = Math.max(this.#ready(x, a, tl), this.#ready(y, b, tl));
    tl.addLabel(IMPACT, meet);
    tl.add(this.#fxLayer.clash(mid.x, mid.y, this.#d(0.35)), meet);
    tl.add(shake(this.#world, 6, this.reducedMotion), meet);
    tl.call(() => {
      for (const uid of [a, b]) this.#sendHome(uid, this.#d(0.3));
    });
    return tl;
  }

  /** The challenger calls out the enemy minion: a spark flies over and a banner stays on it. */
  challenge(uid: number, challenger: number | null): Timeline {
    const tl = gsap.timeline();
    const fly = challenger === null ? 0 : this.#d(0.3);
    tl.call(
      () => {
        const e = this.#entities.get(uid);
        if (!e) return;
        e.challengedBy = challenger;
        this.#refresh(uid);
      },
      [],
      fly,
    );
    if (challenger === null) {
      tl.to({}, { duration: 0.01 }, 0);
      return tl;
    }
    const from = this.#pos(challenger);
    const to = this.#pos(uid);
    const red = COLORS.lethal;
    tl.addLabel(IMPACT, fly);
    tl.add(this.#fxLayer.ring(from.x, from.y, red, 70, this.#d(0.25)), 0);
    tl.add(this.#fxLayer.projectile(from.x, from.y, to.x, to.y, red, fly), 0);
    tl.add(this.#fxLayer.ring(to.x, to.y, red, 80, this.#d(0.35)), fly);
    tl.add(this.#fxLayer.floatText(to.x, to.y - 50, 'Challenged!', red, 32, this.#d(0.6)), fly);
    return tl;
  }

  victory(uid: number): Timeline {
    const tl = gsap.timeline();
    const p = this.#home(uid) ?? this.#pos(uid);
    tl.add(this.#fxLayer.ring(p.x, p.y, COLORS.shield, 90, this.#d(0.45)), 0);
    tl.add(this.#fxLayer.burst(p.x, p.y, COLORS.shield, 18, 110, this.#d(0.5)), 0);
    tl.add(this.#fxLayer.floatText(p.x, p.y - 50, 'Victory!', COLORS.shield, 40, this.#d(0.6)), 0);
    return tl;
  }

  reload(uid: number, reloading: boolean): Timeline {
    const tl = gsap.timeline();
    const p = this.#pos(uid);
    tl.call(() => {
      const e = this.#entities.get(uid);
      if (!e) return;
      e.reloading = reloading;
      this.#refresh(uid);
    });
    if (reloading) tl.to({}, { duration: 0.01 });
    else
      tl.add(this.#fxLayer.floatText(p.x, p.y - 50, 'Ready', COLORS.playable, 24, this.#d(0.3)), 0);
    return tl;
  }

  /** Hex: the minion folds away and something else stands in its place. */
  transform(uid: number, cardId: string): Timeline {
    const tl = gsap.timeline();
    const card = this.#card(cardId);
    const old = this.#minions.get(uid);
    const before = this.#entities.get(uid);
    if (!card || !before) return tl;
    const e = { ...baseEntity(uid, before.owner, card), summoningSick: before.summoningSick };
    this.#entities.set(uid, e);
    this.#sourceCards.set(uid, cardId);
    this.#minions.delete(uid);
    const v = this.#createMinion(e);
    if (!v) return tl;
    const at = this.#minionTarget(e.owner, uid);
    v.position.set(at.x, at.y);
    v.alpha = 0;
    const turn = this.#d(0.2);
    if (old) {
      tl.to(old.scale, { x: 0.02, duration: turn, ease: 'power2.in' }, 0);
      tl.call(() => destroyView(old), [], turn);
    }
    tl.add(this.#fxLayer.smoke(at.x, at.y, this.#d(0.45)), 0);
    tl.set(v, { alpha: 1 }, turn);
    tl.fromTo(
      v.scale,
      { x: 0.02, y: 1 },
      { x: 1, y: 1, duration: turn, ease: 'back.out(2)', immediateRender: false },
      turn,
    );
    return tl;
  }

  /** Mirror of Souls: the minion walks over to the other side. */
  takeControl(uid: number, player: PlayerId, position: number): Timeline {
    const tl = gsap.timeline();
    const e = this.#entities.get(uid);
    if (!e) return tl;
    const p = this.#pos(uid);
    tl.add(this.#fxLayer.ring(p.x, p.y, COLORS.curse, 80, this.#d(0.35)), 0);
    for (const seat of [0, 1] as const) {
      this.#boards[seat] = this.#boards[seat].filter((u) => u !== uid);
    }
    this.#boards[player].splice(position, 0, uid);
    this.#entities.set(uid, { ...e, owner: player, challengedBy: null, trapUid: null });
    const v = this.#minions.get(uid);
    if (v) v.zIndex = RAISED;
    tl.call(() => this.#refresh(uid));
    this.#layout(this.#d(0.5), tl);
    tl.call(() => {
      if (v && !v.destroyed) v.zIndex = 0;
    });
    return tl;
  }

  /** Stolen Technique: the copied card is shown to both players. */
  cardCopied(player: PlayerId, uid: number, cardId: string): Timeline {
    const tl = gsap.timeline();
    const v = new CardView(uid, this.#card(cardId));
    v.position.set(CENTER_X, BOARD_CENTER_Y);
    v.scale.set(0.2);
    this.#fxLayer.addChild(v);
    tl.to(v.scale, { x: 1.3, y: 1.3, duration: this.#d(0.25), ease: 'back.out(1.5)' });
    tl.to(
      v,
      { y: player === this.me ? Y.playerHand : Y.opponentHand, alpha: 0, duration: this.#d(0.3) },
      `+=${this.#d(0.7)}`,
    );
    tl.call(() => destroyView(v));
    return tl;
  }

  heal(target: number, amount: number, healthAfter: number): Timeline {
    const tl = gsap.timeline();
    const p = this.#pos(target);
    tl.call(() => {
      const e = this.#entities.get(target);
      if (e) {
        e.health = healthAfter;
        this.#refresh(target);
      }
    });
    tl.add(this.#fxLayer.splash(p.x, p.y, COLORS.playable, 44, this.#d(0.45)), 0);
    tl.add(this.#fxLayer.floatText(p.x, p.y, `+${amount}`, COLORS.white, 44, this.#d(0.45)), 0);
    return tl;
  }

  #setKeyword(uid: number, keyword: Keyword, gained: boolean): void {
    const e = this.#entities.get(uid);
    if (!e) return;
    e.keywords = gained
      ? [...new Set([...e.keywords, keyword])]
      : e.keywords.filter((k) => k !== keyword);
    this.#refresh(uid);
  }

  omamoriBroken(uid: number): Timeline {
    const tl = gsap.timeline();
    const p = this.#pos(uid);
    // A warded hit still shows its weapon, then the charm breaking.
    const a = this.#attack;
    let impact = 0;
    if (this.#warded?.uid === uid) this.#warded = null;
    if (a?.defender === uid) {
      this.#warded = { uid, attacker: a.attacker };
      const hit = this.#hit(a.attacker, uid, false, false);
      impact = hit.impact;
      tl.add(hit.tl, 0);
      tl.call(() => this.#releaseAttack(), [], impact);
      if (hit.launch !== null) tl.addLabel(LAUNCH, hit.launch);
    }
    tl.addLabel(IMPACT, impact);
    tl.call(() => this.#setKeyword(uid, 'omamori', false), [], impact);
    tl.add(this.#fxLayer.ring(p.x, p.y, COLORS.shield, 80, this.#d(0.3)), impact);
    tl.add(this.#fxLayer.burst(p.x, p.y, COLORS.shield, 12, 80, this.#d(0.35)), impact);
    return tl;
  }

  stats(uid: number, attack: number, health: number, maxHealth: number): Timeline {
    const tl = gsap.timeline();
    tl.call(() => {
      const e = this.#entities.get(uid);
      if (!e) return;
      if (attack < e.attack) {
        const p = this.#pos(uid);
        this.#fxLayer.floatText(
          p.x,
          p.y - 50,
          `-${e.attack - attack} Attack`,
          COLORS.damagedOnDark,
          26,
          this.#d(0.5),
        );
      }
      Object.assign(e, { attack, health, maxHealth });
      this.#refresh(uid);
    });
    const v = this.#minions.get(uid);
    if (v)
      tl.fromTo(
        v.scale,
        { x: 1.2, y: 1.2 },
        { x: 1, y: 1, duration: this.#d(0.3), ease: 'back.out(2)' },
        0,
      );
    return tl;
  }

  keyword(uid: number, keyword: Keyword, gained: boolean): Timeline {
    const tl = gsap.timeline();
    const p = this.#pos(uid);
    tl.call(() => this.#setKeyword(uid, keyword, gained));
    const name = keyword.replace('_', ' ');
    if (keyword === 'stealth' && gained) {
      tl.add(this.#fxLayer.smoke(p.x, p.y, this.#d(0.4)), 0);
    }
    tl.add(
      this.#fxLayer.floatText(
        p.x,
        p.y - 50,
        gained ? `+${name}` : `-${name}`,
        COLORS.muted,
        22,
        this.#d(0.25),
      ),
      0,
    );
    return tl;
  }

  frozen(uid: number, frozen: boolean): Timeline {
    const tl = gsap.timeline();
    const p = this.#pos(uid);
    tl.call(() => {
      const e = this.#entities.get(uid);
      if (!e) return;
      e.frozen = frozen;
      this.#refresh(uid);
    });
    if (frozen) tl.add(this.#fxLayer.burst(p.x, p.y, COLORS.frozen, 14, 80, this.#d(0.3)), 0);
    else tl.to({}, { duration: this.#d(0.3) });
    return tl;
  }

  silenced(uid: number): Timeline {
    const tl = gsap.timeline();
    const p = this.#pos(uid);
    tl.call(() => {
      const e = this.#entities.get(uid);
      if (!e) return;
      e.silenced = true;
      e.keywords = [];
      e.reloading = false;
      e.challengedBy = null;
      this.#refresh(uid);
    });
    tl.add(this.#fxLayer.ring(p.x, p.y, COLORS.muted, 70, this.#d(0.4)), 0);
    return tl;
  }

  /** How a minion killed by a weapon falls: in pieces, or with a hole in it. */
  #fall(v: MinionView, e: Entity, wound: Wound, tl: Timeline): boolean {
    v.eventMode = 'none';
    v.zIndex = RAISED;
    const time = this.#d(0.45);
    if (wound.kind === 'hole') {
      const spin = Math.cos(wound.angle) < 0 ? -1 : 1;
      tl.to(
        v,
        {
          x: v.x + Math.cos(wound.angle) * 24,
          y: v.y + Math.sin(wound.angle) * 24 + 16,
          rotation: spin * 0.22,
          duration: time,
          ease: 'power1.in',
        },
        0,
      );
      tl.to(v.scale, { x: 0.86, y: 0.86, duration: time, ease: 'power1.in' }, 0);
      tl.to(v, { alpha: 0, duration: time * 0.5, ease: 'power1.in' }, time * 0.5);
      tl.call(() => destroyView(v));
      return true;
    }
    const card = this.#card(e.cardId);
    if (!card) return false;
    const pieces = wound.kind === 'cut' ? cutPieces(wound.angle) : shatterPieces();
    const parts = pieces.map((piece, i) => {
      if (i === 0) return { piece, view: v };
      const view = new MinionView(e, card);
      view.position.copyFrom(v.position);
      view.eventMode = 'none';
      view.visible = false;
      view.zIndex = RAISED;
      this.#minionLayer.addChild(view);
      return { piece, view };
    });
    tl.call(
      () => {
        for (const { piece, view } of parts) {
          if (view.destroyed) continue;
          view.keepOnly(piece.outline);
          view.visible = true;
        }
      },
      [],
      0,
    );
    for (const { piece, view } of parts) {
      tl.to(
        view,
        {
          x: v.x + piece.dx,
          y: v.y + piece.dy,
          rotation: piece.rotation,
          duration: time,
        },
        0,
      );
      tl.to(view, { alpha: 0, duration: time * 0.5, ease: 'power1.in' }, time * 0.5);
    }
    tl.call(() => {
      for (const { view } of parts) destroyView(view);
    });
    return true;
  }

  die(uid: number): Timeline {
    const tl = gsap.timeline();
    const v = this.#minions.get(uid);
    const e = this.#entities.get(uid);
    const seat = e?.owner;
    if (seat !== undefined) this.#boards[seat] = this.#boards[seat].filter((u) => u !== uid);
    if (!v) return tl;
    this.#minions.delete(uid);
    if (this.#attack?.attacker === uid) this.#attack = null;
    if (this.#heroStrike?.defender === uid) this.#heroStrike = null;
    const green = this.#poisoned.delete(uid);
    const wound = green ? undefined : this.#wounds.get(uid);
    this.#wounds.delete(uid);
    const blood = this.#lateBlood.get(uid);
    this.#lateBlood.delete(uid);
    if (blood) {
      tl.add(
        this.#fxLayer.blood(v.x, v.y, blood.drops, this.#d(blood.time)),
        this.#d(KATANA_KILL_BLOOD),
      );
    }
    if (wound && e && this.#fall(v, e, wound, tl)) {
      const gap = gsap.timeline();
      this.#layout(this.#d(0.2), gap);
      tl.add(gap, this.#d(0.4));
      return tl;
    }
    tl.to(v, { alpha: 0, rotation: 0.15, duration: this.#d(0.4), ease: 'power1.in' });
    tl.to(v.scale, { x: 0.6, y: 0.6, duration: this.#d(0.4), ease: 'power1.in' }, 0);
    if (green) v.tint = COLORS.poison;
    tl.add(this.#fxLayer.burst(v.x, v.y, green ? COLORS.poison : COLORS.smoke, 16, 90, 0.45), 0);
    tl.call(() => destroyView(v));
    const closeGap = gsap.timeline();
    this.#layout(this.#d(0.2), closeGap);
    tl.add(closeGap, this.#d(0.3));
    return tl;
  }

  turnEnded(player: PlayerId): Timeline {
    const tl = gsap.timeline();
    if (player === this.me) {
      tl.to(this.#endTurn.scale, { x: 0.92, y: 0.92, duration: this.#d(0.07) });
      tl.to(this.#endTurn.scale, { x: 1, y: 1, duration: this.#d(0.08) });
    }
    return tl;
  }

  gameOver(winner: PlayerId | null): Timeline {
    const tl = gsap.timeline();
    const losers = Object.values(this.#sides).filter((s) => winner === null || s.seat !== winner);
    for (const side of losers) {
      tl.add(shake(side.hero, 16, this.reducedMotion), 0);
      tl.add(this.#fxLayer.burst(side.hero.x, side.hero.y, COLORS.fire, 24, 180, 0.8), 0.3);
      tl.to(side.hero, { alpha: 0.25, duration: this.#d(0.6) }, 0.4);
    }
    tl.to({}, { duration: this.#d(0.5) });
    return tl;
  }
}

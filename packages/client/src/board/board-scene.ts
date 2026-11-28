import {
  HERO_POWER_COST,
  type CardDb,
  type CardDefinition,
  type Entity,
  type Keyword,
  type PlayerId,
  type PlayerView,
} from '@card-game/engine';
import { gsap } from 'gsap';
import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { IMPACT, type SceneApi, type Timeline } from '../animation/scene-api.ts';
import type { Click, Highlights, Selection } from '../input/selection.ts';
import {
  arrowControl,
  CARD_H,
  CARD_W,
  CENTER_X,
  handArc,
  handX,
  HERO_R,
  MINION_H,
  MINION_SPACING,
  MINION_W,
  minionX,
  slotX,
  X,
  Y,
} from './board-layout.ts';
import { destroyView, Effects, shake } from './effects.ts';
import { DESIGN_HEIGHT, DESIGN_WIDTH } from './layout.ts';
import { makeText } from './text.ts';
import { COLORS } from './theme.ts';
import {
  ButtonView,
  CardView,
  DeckView,
  HeroPowerView,
  HeroView,
  ManaView,
  MinionView,
  type Glow,
} from './views.ts';

export interface SceneHandlers {
  onClick: (click: Click) => void;
  onEndTurn: () => void;
}

const LANE_W = MINION_SPACING * 7 + 60;
const LANE_H = MINION_H + 50;
const OPPONENT_HAND_SCALE = 0.55;
/** Pointer travel (design units) before a press becomes a drag. */
const DRAG_THRESHOLD = 14;
/** Dropping a card above this line counts as "played onto the board". */
const PLAY_LINE_Y = Y.playerHand - CARD_H / 2 - 10;
const BOARD_CENTER_Y = Y.divider;

interface Side {
  seat: PlayerId;
  hero: HeroView;
  heroPower: HeroPowerView;
  mana: ManaView;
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
  | { kind: 'attack'; uid: number; startX: number; startY: number; moved: boolean };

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
  readonly #backViews = new Map<number, CardView>();
  /** A card in flight between `playCard` and `summon`/`castSpell`. */
  #inFlight: CardView | null = null;
  /** Played minion cards waiting for their MinionSummoned event, which morphs them into minions. */
  readonly #pendingMinionCards = new Map<number, CardView>();

  #highlights: Highlights | null = null;
  #selection: Selection = null;
  #locked = true;
  /** Looping pulse on Guard minions that block an attack (phase 4.8). */
  readonly #guardPulses = new Map<number, gsap.core.Tween>();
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
  /** A drag already handled this press; ignore the tap that follows the pointerup. */
  #suppressTap = false;

  constructor(db: CardDb, me: PlayerId, handlers: SceneHandlers) {
    super();
    this.#db = db;
    this.me = me;
    this.#handlers = handlers;
    const opponent = (1 - me) as PlayerId;

    const table = new Graphics().rect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT).fill(COLORS.table);
    table.eventMode = 'static';
    table.on('pointertap', () => this.#click({ kind: 'cancel' }));
    table.on('rightclick', () => this.#click({ kind: 'cancel' }));
    const opponentLane = new Graphics()
      .roundRect(CENTER_X - LANE_W / 2, Y.opponentBoard - LANE_H / 2, LANE_W, LANE_H, 28)
      .fill(COLORS.lane)
      .stroke({ width: 2, color: COLORS.laneEdge });
    this.#playerLane.eventMode = 'static';
    this.#playerLane.on('pointertap', () => this.#click({ kind: 'playZone' }));
    this.#playerLane.on('rightclick', () => this.#click({ kind: 'cancel' }));
    this.#drawPlayerLane(false);

    this.#sides = {
      [me]: this.#makeSide(
        me,
        Y.playerHero,
        Y.playerHand + 30,
        Y.playerBoard + 120,
        'You',
        COLORS.heroPlayer,
      ),
      [opponent]: this.#makeSide(
        opponent,
        Y.opponentHero,
        60,
        Y.opponentBoard - 120,
        'Computer',
        COLORS.heroOpponent,
      ),
    } as Record<PlayerId, Side>;

    this.#endTurn.position.set(X.endTurn, Y.divider);
    this.#endTurn.on('pointertap', () => {
      if (!this.#locked) this.#handlers.onEndTurn();
    });

    this.#opponentHand.position.set(
      CENTER_X,
      Y.opponentHand + (CARD_H * OPPONENT_HAND_SCALE) / 2 - 70,
    );
    this.#handLayer.sortableChildren = true;
    this.#minionLayer.sortableChildren = true;
    this.#arrow.eventMode = 'none';

    this.#world.addChild(
      table,
      opponentLane,
      this.#playerLane,
      this.#slots,
      ...Object.values(this.#sides).flatMap((s) => [s.hero, s.heroPower, s.mana, s.deck]),
      this.#minionLayer,
      this.#endTurn,
      this.#opponentHand,
      this.#handLayer,
      this.#fxLayer,
      this.#arrow,
    );
    this.addChild(this.#world);

    this.eventMode = 'static';
    this.on('globalpointermove', (e: FederatedPointerEvent) => this.#onMove(e));
    this.on('pointerup', (e: FederatedPointerEvent) => this.#onUp(e));
    this.on('pointerupoutside', (e: FederatedPointerEvent) => this.#onUp(e));
  }

  // -------------------------------------------------------------------------
  // Construction helpers
  // -------------------------------------------------------------------------

  #makeSide(
    seat: PlayerId,
    heroY: number,
    manaY: number,
    deckY: number,
    label: string,
    color: number,
  ): Side {
    const hero = new HeroView(seat, label, color);
    hero.position.set(CENTER_X, heroY);
    hero.eventMode = 'static';
    hero.cursor = 'pointer';
    hero.on('pointertap', () => this.#click({ kind: 'character', uid: hero.entityUid }));
    const heroPower = new HeroPowerView(HERO_POWER_COST);
    heroPower.position.set(CENTER_X + X.heroPowerOffset, heroY);
    if (seat === this.me) {
      heroPower.eventMode = 'static';
      heroPower.cursor = 'pointer';
      heroPower.on('pointertap', () => this.#click({ kind: 'heroPower' }));
    }
    const mana = new ManaView();
    mana.position.set(X.mana, manaY);
    const deck = new DeckView();
    deck.position.set(X.deck, deckY);
    return { seat, hero, heroPower, mana, deck };
  }

  #click(click: Click): void {
    if (this.#locked && click.kind !== 'cancel') return;
    this.#handlers.onClick(click);
  }

  #drawPlayerLane(highlight: boolean): void {
    this.#playerLane
      .clear()
      .roundRect(CENTER_X - LANE_W / 2, Y.playerBoard - LANE_H / 2, LANE_W, LANE_H, 28)
      .fill(COLORS.lane)
      .stroke(
        highlight ? { width: 6, color: COLORS.target } : { width: 2, color: COLORS.laneEdge },
      );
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
    this.#endTurn.update(this.#myTurn ? 'End Turn' : 'Enemy Turn', this.#myTurn && !this.#locked);
  }

  /** Locks input (queue playing or not our turn) and updates highlights. */
  setInteraction(locked: boolean, h: Highlights | null, selection: Selection): void {
    this.#locked = locked;
    this.#updateEndTurn();
    this.#highlights = locked ? null : h;
    this.#selection = locked ? null : selection;
    if (locked) {
      this.#drag = null;
      if (!this.#dropped) this.#gap = null;
    }
    this.#applyGlows();
    this.#drawArrow();
  }

  /** Re-renders from the player view; positions tween when `animate` is set. */
  render(view: PlayerView, animate = true): void {
    this.#myTurn = view.phase === 'playing' && view.activePlayer === this.me;
    this.#updateEndTurn();
    for (const p of view.players) {
      this.#entities.set(p.hero.uid, p.hero);
      this.#sides[p.id].hero.update(p.hero);
      this.#sides[p.id].mana.update(p.mana, p.maxMana);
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
      const v = this.#minions.get(uid) ?? this.#createMinion(e);
      if (v) {
        v.update(e);
        v.alpha = 1;
        v.scale.set(1);
      }
    }

    // Own hand.
    this.#hand = view.hand.map((e) => e.uid);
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
      if (!this.#handViews.has(e.uid))
        this.#createHandCard(e.uid, e.cardId, X.deck, Y.playerBoard + 120);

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

  #addBack(key: number, x: number = X.deck, y: number = Y.opponentBoard - 120): CardView {
    const back = new CardView(key, null);
    back.scale.set(OPPONENT_HAND_SCALE);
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
          scale: 1,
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
        x: (handX(i, n) - CENTER_X) * OPPONENT_HAND_SCALE,
        y: -arc.dy * 0.5,
        rotation: -arc.rotation,
      });
    });
  }

  #applyGlows(): void {
    const h = this.#highlights;
    const sel = this.#selection;
    const glowFor = (uid: number, selectable: boolean): Glow => {
      if (!h) return 'none';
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
      v.tint = aiming && !source && !h.targets.has(uid) ? 0x6b6b78 : 0xffffff;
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
      const slot = new Graphics()
        .roundRect(-22, -MINION_H / 2, 44, MINION_H, 12)
        .fill({ color: COLORS.target, alpha: 0.25 })
        .stroke({ width: 3, color: COLORS.target });
      slot.position.set(slotX(position, count), Y.playerBoard);
      slot.eventMode = 'static';
      slot.cursor = 'pointer';
      slot.hitArea = new Rectangle(-MINION_SPACING / 2, -MINION_H / 2, MINION_SPACING, MINION_H);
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
    this.#layout(0.15);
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

  #onMinionDown(uid: number, e: FederatedPointerEvent): void {
    if (this.#locked || e.button === 2) return;
    if (!this.#highlights?.attackers.has(uid)) return;
    const p = this.#local(e);
    this.#drag = { kind: 'attack', uid, startX: p.x, startY: p.y, moved: false };
  }

  #onMove(e: FederatedPointerEvent): void {
    const p = this.#local(e);
    this.#pointer = p;
    const d = this.#drag;
    if (d && !d.moved && Math.hypot(p.x - d.startX, p.y - d.startY) > DRAG_THRESHOLD) {
      d.moved = true;
      this.#hovered = null;
      if (d.kind === 'attack') {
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
        const tilt = Math.max(-0.35, Math.min(0.35, (p.x - d.view.x) * 0.01));
        gsap.to(d.view, { x: p.x, y: p.y, rotation: tilt, duration: 0.08, overwrite: 'auto' });
        d.view.zIndex = 200;
      }
      const gap = d.isMinion && this.#overLane(p) ? this.#slotAt(p.x) : null;
      if (gap !== this.#gap) {
        this.#gap = gap;
        this.#layout(0.15);
      }
      this.#drawPlayerLane(!d.isMinion && !d.targeted && p.y < PLAY_LINE_Y);
    }
    this.#drawArrow();
  }

  /** Keeps a dropped card in place; if no CardPlayed arrives (rejected play), it returns to hand. */
  #holdDropped(uid: number, gap: number | null): void {
    const held = { uid };
    this.#dropped = held;
    this.#gap = gap;
    const release = () => {
      if (this.#dropped !== held) return;
      // Still animating earlier events: CardPlayed may be queued behind them.
      if (this.#locked) {
        setTimeout(release, 300);
        return;
      }
      this.#dropped = null;
      this.#gap = null;
      this.#layout(0.3);
    };
    setTimeout(release, 800);
  }

  #onUp(e: FederatedPointerEvent): void {
    const d = this.#drag;
    if (!d) return;
    const p = this.#local(e);
    this.#drag = null;
    this.#suppressTap = d.kind === 'attack';
    const gap = this.#gap;
    this.#gap = null;

    if (!d.moved) {
      // A press without movement is a click.
      if (d.kind === 'card') this.#click({ kind: 'hand', uid: d.uid });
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
      this.#holdDropped(d.uid, null);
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
      Math.abs(p.y - Y.playerBoard) < LANE_H / 2 + 40 && Math.abs(p.x - CENTER_X) < LANE_W / 2 + 40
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
    const color = valid ? COLORS.target : COLORS.selected;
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
    this.#minions.get(uid)?.update(e);
    for (const side of Object.values(this.#sides))
      if (side.hero.entityUid === uid) side.hero.update(e);
  }

  #d(seconds: number): number {
    return this.reducedMotion ? seconds * 0.6 : seconds;
  }

  gameStarted(): Timeline {
    const tl = gsap.timeline();
    tl.fromTo(this.#world, { alpha: 0 }, { alpha: 1, duration: this.#d(0.6) });
    for (const side of Object.values(this.#sides)) {
      const y = side.hero.y;
      tl.fromTo(
        side.hero,
        { y: side.seat === this.me ? y + 200 : y - 200 },
        { y, duration: this.#d(0.6), ease: 'power3.out' },
        0,
      );
    }
    return tl;
  }

  banner(text: string): Timeline {
    const tl = gsap.timeline();
    if (!text) return tl;
    const bg = new Graphics()
      .roundRect(-330, -60, 660, 120, 24)
      .fill({ color: 0x0b0d14, alpha: 0.85 });
    const label = makeText(text, { fontSize: 56, fontWeight: '800' });
    const banner = new Container();
    banner.addChild(bg, label);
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

  mana(player: PlayerId, current: number, max: number): Timeline {
    const view = this.#sides[player].mana;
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
      this.#hand.push(uid);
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
        { x: 1, y: 1, duration: this.#d(0.45), ease: 'power2.out' },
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

  generateCard(player: PlayerId, uid: number, cardId: string): Timeline {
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
    tl.add(this.#fxLayer.burst(v.x, v.y, 0xff8a3d, 20, 120, 0.5), '<');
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
        COLORS.damaged,
        36,
        this.#d(0.7),
      ),
      0,
    );
    return tl;
  }

  playCard(player: PlayerId, uid: number, cardId: string): Timeline {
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
      const back = key === null ? null : this.#removeBack(key);
      const start = back ? this.#world.toLocal(back.getGlobalPosition()) : { x: CENTER_X, y: 0 };
      destroyView(back);
      v = new CardView(uid, card);
      v.position.set(start.x, start.y);
      v.scale.set(0.5);
      this.#fxLayer.addChild(v);
      tl.to(v, { x: CENTER_X, y: BOARD_CENTER_Y, duration: this.#d(0.3), ease: 'power2.out' });
      tl.to(v.scale, { x: 1.2, y: 1.2, duration: this.#d(0.3), ease: 'power2.out' }, 0);
      tl.to({}, { duration: this.#d(0.3) });
      this.#layout(this.#d(0.25), tl);
      if (card?.type === 'minion') {
        this.#pendingMinionCards.set(uid, v);
        v = null;
      }
    }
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
    this.#pendingMinionCards.delete(uid);
    this.#layout(this.#d(0.2), tl);
    // Touchdown: the sound, dust and shake all happen here.
    const landing = this.#d(played && !played.destroyed ? 0.22 : 0.26);
    tl.addLabel(IMPACT, landing);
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
    tl.add(this.#fxLayer.burst(target.x, target.y + MINION_H / 2, 0xb0a48a, 10, 70, 0.35), landing);
    if (card.cost >= 5) tl.add(shake(this.#world, 6, this.reducedMotion), landing);
    return tl;
  }

  castSpell(player: PlayerId, uid: number, cardId: string, target: number | null): Timeline {
    const tl = gsap.timeline();
    let v = this.#inFlight;
    this.#inFlight = null;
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
    const color = player === this.me ? COLORS.selected : 0xff8a3d;
    if (target !== null) {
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
    const v = this.#minions.get(uid);
    const p = this.#pos(uid);
    if (v && v.parent)
      tl.fromTo(v.scale, { x: 1.15, y: 1.15 }, { x: 1, y: 1, duration: this.#d(0.25) });
    tl.add(this.#fxLayer.floatText(p.x, p.y - 60, label, COLORS.shield, 24, this.#d(0.4)), 0);
    return tl;
  }

  heroPower(player: PlayerId, target: number): Timeline {
    const tl = gsap.timeline();
    const button = this.#sides[player].heroPower;
    const to = this.#pos(target);
    tl.to(button.scale, { x: 0, duration: this.#d(0.1) });
    tl.call(() => button.update(true, 'none'));
    tl.to(button.scale, { x: 1, duration: this.#d(0.1) });
    tl.add(this.#fxLayer.projectile(button.x, button.y, to.x, to.y, 0xd6d6ff, this.#d(0.25)));
    return tl;
  }

  attack(attacker: number, defender: number): Timeline {
    const tl = gsap.timeline();
    const a = this.#minions.get(attacker);
    if (!a) return tl;
    const from = { x: a.x, y: a.y };
    const to = this.#pos(defender);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy) || 1;
    const stop = dist - (MINION_H * 0.55 + 10);
    const hitX = from.x + (dx / dist) * stop;
    const hitY = from.y + (dy / dist) * stop;
    a.zIndex = 50;
    // Anticipation, fast lunge, impact, return (05-animations.md §4).
    tl.to(a.scale, { x: 1.12, y: 1.12, duration: this.#d(0.12), ease: 'power1.out' });
    tl.to(
      a,
      { x: from.x - (dx / dist) * 20, y: from.y - (dy / dist) * 20, duration: this.#d(0.12) },
      0,
    );
    tl.to(a, { x: hitX, y: hitY, duration: this.#d(0.12), ease: 'power3.in' });
    tl.add(this.#fxLayer.ring(to.x, to.y, 0xffffff, 60, this.#d(0.2)));
    const defenderView = this.#minions.get(defender);
    if (defenderView) tl.add(shake(defenderView, 10, this.reducedMotion), '<');
    tl.to(a, { x: from.x, y: from.y, duration: this.#d(0.2), ease: 'power2.out' });
    tl.to(a.scale, { x: 1, y: 1, duration: this.#d(0.2) }, '<');
    tl.call(() => {
      a.zIndex = 0;
    });
    return tl;
  }

  damage(target: number, amount: number, healthAfter: number): Timeline {
    const tl = gsap.timeline();
    const p = this.#pos(target);
    tl.call(() => {
      const e = this.#entities.get(target);
      if (e) {
        e.health = healthAfter;
        this.#refresh(target);
      }
    });
    tl.add(this.#fxLayer.splash(p.x, p.y, COLORS.health, 50, this.#d(0.5)), 0);
    tl.add(this.#fxLayer.floatText(p.x, p.y, `-${amount}`, 0xffffff, 48, this.#d(0.5)), 0);
    if (amount >= 5) tl.add(shake(this.#world, 14, this.reducedMotion), 0);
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
    tl.add(this.#fxLayer.floatText(p.x, p.y, `+${amount}`, 0xffffff, 44, this.#d(0.45)), 0);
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

  shieldLost(uid: number): Timeline {
    const tl = gsap.timeline();
    const p = this.#pos(uid);
    tl.call(() => this.#setKeyword(uid, 'divine_shield', false));
    tl.add(this.#fxLayer.ring(p.x, p.y, COLORS.shield, 80, this.#d(0.3)), 0);
    return tl;
  }

  stats(uid: number, attack: number, health: number, maxHealth: number): Timeline {
    const tl = gsap.timeline();
    tl.call(() => {
      const e = this.#entities.get(uid);
      if (!e) return;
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
      this.#refresh(uid);
    });
    tl.add(this.#fxLayer.ring(p.x, p.y, COLORS.muted, 70, this.#d(0.4)), 0);
    return tl;
  }

  die(uid: number): Timeline {
    const tl = gsap.timeline();
    const v = this.#minions.get(uid);
    const e = this.#entities.get(uid);
    const seat = e?.owner;
    if (seat !== undefined) this.#boards[seat] = this.#boards[seat].filter((u) => u !== uid);
    if (!v) return tl;
    this.#minions.delete(uid);
    tl.to(v, { alpha: 0, rotation: 0.15, duration: this.#d(0.4), ease: 'power1.in' });
    tl.to(v.scale, { x: 0.6, y: 0.6, duration: this.#d(0.4), ease: 'power1.in' }, 0);
    tl.add(this.#fxLayer.burst(v.x, v.y, 0x8a8fa8, 16, 90, 0.45), 0);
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
      tl.add(this.#fxLayer.burst(side.hero.x, side.hero.y, 0xff8a3d, 24, 180, 0.8), 0.3);
      tl.to(side.hero, { alpha: 0.25, duration: this.#d(0.6) }, 0.4);
    }
    tl.to({}, { duration: this.#d(0.5) });
    return tl;
  }
}

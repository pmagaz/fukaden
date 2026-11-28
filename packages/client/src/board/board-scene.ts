import {
  HERO_POWER_COST,
  type CardDb,
  type Entity,
  type PlayerId,
  type PlayerView,
} from '@card-game/engine';
import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import type { Click, Highlights, Selection } from '../input/selection.ts';
import {
  CARD_H,
  CENTER_X,
  handArc,
  handX,
  MINION_H,
  MINION_SPACING,
  minionX,
  slotX,
  X,
  Y,
} from './board-layout.ts';
import { DESIGN_HEIGHT, DESIGN_WIDTH } from './layout.ts';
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

interface Side {
  hero: HeroView;
  heroPower: HeroPowerView;
  mana: ManaView;
  deck: DeckView;
}

/**
 * The whole board as one Pixi container. It renders only from the player view and asks
 * `SceneHandlers` to act; it never changes game state itself.
 */
export class BoardScene extends Container {
  readonly #db: CardDb;
  readonly #me: PlayerId;
  readonly #handlers: SceneHandlers;

  readonly #playerLane = new Graphics();
  readonly #slots = new Container();
  readonly #minionLayer = new Container();
  readonly #handLayer = new Container();
  readonly #opponentHand = new Container();
  readonly #endTurn = new ButtonView('End Turn', 200, 72);
  readonly #sides: [Side, Side];

  readonly #minions = new Map<number, MinionView>();
  readonly #hand = new Map<number, CardView>();
  #opponentHandCount = -1;
  #hovered: number | null = null;
  #last: { view: PlayerView; h: Highlights; selection: Selection } | null = null;

  constructor(db: CardDb, me: PlayerId, handlers: SceneHandlers) {
    super();
    this.#db = db;
    this.#me = me;
    this.#handlers = handlers;
    const opponent = (1 - me) as PlayerId;

    const table = new Graphics().rect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT).fill(COLORS.table);
    table.eventMode = 'static';
    table.on('pointertap', () => handlers.onClick({ kind: 'cancel' }));
    table.on('rightclick', () => handlers.onClick({ kind: 'cancel' }));
    const opponentLane = new Graphics()
      .roundRect(CENTER_X - LANE_W / 2, Y.opponentBoard - LANE_H / 2, LANE_W, LANE_H, 28)
      .fill(COLORS.lane)
      .stroke({ width: 2, color: COLORS.laneEdge });
    this.#playerLane.eventMode = 'static';
    this.#playerLane.on('pointertap', () => handlers.onClick({ kind: 'playZone' }));
    this.#playerLane.on('rightclick', () => handlers.onClick({ kind: 'cancel' }));
    this.#drawPlayerLane(false);

    this.#sides = [
      this.#makeSide(
        me,
        Y.playerHero,
        X.mana,
        Y.playerHand + 30,
        Y.playerBoard + 120,
        'You',
        COLORS.heroPlayer,
      ),
      this.#makeSide(
        opponent,
        Y.opponentHero,
        X.mana,
        60,
        Y.opponentBoard - 120,
        'Computer',
        COLORS.heroOpponent,
      ),
    ];

    this.#endTurn.position.set(X.endTurn, Y.divider);
    this.#endTurn.on('pointertap', () => handlers.onEndTurn());

    this.#opponentHand.position.set(CENTER_X, Y.opponentHand);
    this.addChild(
      table,
      opponentLane,
      this.#playerLane,
      this.#slots,
      ...this.#sides.flatMap((s) => [s.hero, s.heroPower, s.mana, s.deck]),
      this.#minionLayer,
      this.#endTurn,
      this.#opponentHand,
      this.#handLayer,
    );
  }

  #makeSide(
    seat: PlayerId,
    heroY: number,
    manaX: number,
    manaY: number,
    deckY: number,
    label: string,
    color: number,
  ): Side {
    const hero = new HeroView(seat, label, color);
    hero.position.set(CENTER_X, heroY);
    hero.eventMode = 'static';
    hero.cursor = 'pointer';
    hero.on('pointertap', () => this.#handlers.onClick({ kind: 'character', uid: hero.entityUid }));
    const heroPower = new HeroPowerView(HERO_POWER_COST);
    heroPower.position.set(CENTER_X + X.heroPowerOffset, heroY);
    if (seat === this.#me) {
      heroPower.eventMode = 'static';
      heroPower.cursor = 'pointer';
      heroPower.on('pointertap', () => this.#handlers.onClick({ kind: 'heroPower' }));
    }
    const mana = new ManaView();
    mana.position.set(manaX, manaY);
    const deck = new DeckView();
    deck.position.set(X.deck, deckY);
    return { hero, heroPower, mana, deck };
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

  /** Re-renders everything from the player view (phase 3: instantly, no animation). */
  render(view: PlayerView, h: Highlights, selection: Selection): void {
    this.#last = { view, h, selection };
    const me = view.players[this.#me];
    const opponent = view.players[1 - this.#me] as PlayerView['players'][number];
    const myTurn = view.phase === 'playing' && view.activePlayer === this.#me;

    const glowFor = (uid: number, selectable: boolean): Glow => {
      if (h.targets.has(uid)) return 'target';
      if ((selection?.kind === 'attacker' || selection?.kind === 'card') && selection.uid === uid)
        return 'selected';
      return selectable && !selection ? 'playable' : 'none';
    };

    // Heroes, hero powers, mana, decks.
    for (const [side, data] of [
      [this.#sides[0], me],
      [this.#sides[1], opponent],
    ] as const) {
      side.hero.update(data.hero);
      side.hero.setGlow(glowFor(data.hero.uid, h.attackers.has(data.hero.uid)));
      side.mana.update(data.mana, data.maxMana);
      side.deck.update(data.deckCount);
    }
    const hpGlow: Glow =
      selection?.kind === 'heroPower'
        ? 'selected'
        : h.heroPowerUsable && !selection
          ? 'playable'
          : 'none';
    this.#sides[0].heroPower.update(me.heroPowerUsed, hpGlow);
    this.#sides[1].heroPower.update(opponent.heroPowerUsed, 'none');

    // Boards.
    this.#syncMinions([...me.board, ...opponent.board]);
    this.#placeBoard(me.board, Y.playerBoard, glowFor, h);
    this.#placeBoard(opponent.board, Y.opponentBoard, glowFor, h);

    // Insertion slots for a selected minion.
    this.#slots.removeChildren().forEach((c) => c.destroy());
    for (const position of h.positions) {
      const slot = new Graphics()
        .roundRect(-22, -MINION_H / 2, 44, MINION_H, 12)
        .fill({ color: COLORS.target, alpha: 0.25 })
        .stroke({ width: 3, color: COLORS.target });
      slot.position.set(slotX(position, me.board.length), Y.playerBoard);
      slot.eventMode = 'static';
      slot.cursor = 'pointer';
      slot.hitArea = new Rectangle(-MINION_SPACING / 2, -MINION_H / 2, MINION_SPACING, MINION_H);
      slot.on('pointertap', (e: FederatedPointerEvent) => {
        e.stopPropagation();
        this.#handlers.onClick({ kind: 'slot', position });
      });
      this.#slots.addChild(slot);
    }
    this.#drawPlayerLane(h.playZone);

    // Hands.
    this.#syncHand(view.hand, h, selection);
    this.#syncOpponentHand(opponent.handCount);

    this.#endTurn.update(
      myTurn ? 'End Turn' : view.phase === 'over' ? 'Game Over' : 'Enemy Turn',
      h.canEndTurn,
    );
  }

  #syncMinions(entities: Entity[]): void {
    const alive = new Set(entities.map((e) => e.uid));
    for (const [uid, v] of this.#minions) {
      if (!alive.has(uid)) {
        v.destroy({ children: true });
        this.#minions.delete(uid);
      }
    }
    for (const e of entities) {
      let v = this.#minions.get(e.uid);
      const card = e.cardId ? this.#db[e.cardId] : undefined;
      if (!card) continue;
      if (!v) {
        v = new MinionView(e, card);
        v.eventMode = 'static';
        v.cursor = 'pointer';
        const uid = e.uid;
        v.on('pointertap', () => this.#handlers.onClick({ kind: 'character', uid }));
        this.#minions.set(e.uid, v);
        this.#minionLayer.addChild(v);
      }
      v.update(e);
    }
  }

  #placeBoard(
    board: Entity[],
    y: number,
    glowFor: (uid: number, s: boolean) => Glow,
    h: Highlights,
  ): void {
    board.forEach((e, i) => {
      const v = this.#minions.get(e.uid);
      if (!v) return;
      v.position.set(minionX(i, board.length), y);
      v.setGlow(glowFor(e.uid, h.attackers.has(e.uid)));
    });
  }

  #syncHand(hand: Entity[], h: Highlights, selection: Selection): void {
    const present = new Set(hand.map((e) => e.uid));
    for (const [uid, v] of this.#hand) {
      if (!present.has(uid)) {
        v.destroy({ children: true });
        this.#hand.delete(uid);
      }
    }
    hand.forEach((e, i) => {
      let v = this.#hand.get(e.uid);
      if (!v) {
        v = new CardView(e.uid, e.cardId ? (this.#db[e.cardId] ?? null) : null);
        v.eventMode = 'static';
        v.cursor = 'pointer';
        const uid = e.uid;
        v.on('pointertap', (ev: FederatedPointerEvent) => {
          ev.stopPropagation();
          this.#handlers.onClick({ kind: 'hand', uid });
        });
        v.on('pointerover', () => this.#setHovered(uid));
        v.on('pointerout', () => this.#setHovered(null));
        this.#hand.set(e.uid, v);
        this.#handLayer.addChild(v);
      }
      const selected = selection?.kind === 'card' && selection.uid === e.uid;
      const lifted = selected || this.#hovered === e.uid;
      const arc = handArc(i, hand.length);
      // Lift selected or hovered cards fully into view (05-animations.md §3, animated in phase 4).
      v.position.set(handX(i, hand.length), lifted ? Y.playerHand - 110 : Y.playerHand + arc.dy);
      v.rotation = lifted ? 0 : arc.rotation;
      v.scale.set(lifted ? 1.25 : 1);
      v.zIndex = lifted ? 100 : i;
      v.setGlow(selected ? 'selected' : h.playable.has(e.uid) && !selection ? 'playable' : 'none');
    });
    this.#handLayer.sortableChildren = true;
  }

  #setHovered(uid: number | null): void {
    if (this.#hovered === uid) return;
    this.#hovered = uid;
    if (this.#last) this.render(this.#last.view, this.#last.h, this.#last.selection);
  }

  #syncOpponentHand(count: number): void {
    if (count === this.#opponentHandCount) return;
    this.#opponentHandCount = count;
    this.#opponentHand.removeChildren().forEach((c) => c.destroy({ children: true }));
    for (let i = 0; i < count; i++) {
      const back = new CardView(-1, null);
      back.scale.set(OPPONENT_HAND_SCALE);
      const arc = handArc(i, count);
      back.position.set((handX(i, count) - CENTER_X) * OPPONENT_HAND_SCALE, -arc.dy * 0.5);
      back.rotation = -arc.rotation;
      this.#opponentHand.addChild(back);
    }
    this.#opponentHand.y = Y.opponentHand + (CARD_H * OPPONENT_HAND_SCALE) / 2 - 70;
  }
}

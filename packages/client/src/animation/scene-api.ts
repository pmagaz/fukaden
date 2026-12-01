import type { FxStyle, Keyword, PlayerId } from '@card-game/engine';

export type Timeline = gsap.core.Timeline;

/**
 * Optional label on a scene timeline: the moment of impact (a minion landing, for example). Sounds
 * play there; without the label they play when the animation starts.
 */
export const IMPACT = 'impact';

/** Optional label: an arrow or thrown star sets off. */
export const LAUNCH = 'launch';

/**
 * What animation builders may ask the board to do. Each method updates the board's display model
 * and returns a timeline that shows the change. The board implements it; tests use a stub.
 */
export interface SceneApi {
  readonly me: PlayerId;
  reducedMotion: boolean;
  gameStarted(firstPlayer: PlayerId): Timeline;
  banner(text: string): Timeline;
  /** Cards replaced in the mulligan go back; `uids` is empty for the rival's hidden cards. */
  returnToDeck(player: PlayerId, uids: readonly number[], count: number): Timeline;
  spirit(player: PlayerId, current: number, max: number): Timeline;
  drawCard(player: PlayerId, uid: number, cardId: string | null): Timeline;
  generateCard(player: PlayerId, uid: number, cardId: string | null): Timeline;
  burnCard(player: PlayerId, uid: number, cardId: string): Timeline;
  fatigue(player: PlayerId, amount: number): Timeline;
  playCard(player: PlayerId, uid: number, cardId: string | null): Timeline;
  summon(player: PlayerId, uid: number, cardId: string, position: number): Timeline;
  castSpell(player: PlayerId, uid: number, cardId: string, target: number | null): Timeline;
  pulse(uid: number, label: string): Timeline;
  heroPower(player: PlayerId, powerId: string, target: number | null): Timeline;
  attack(attacker: number, defender: number): Timeline;
  damage(source: number | null, target: number, amount: number, healthAfter: number): Timeline;
  heal(target: number, amount: number, healthAfter: number): Timeline;
  omamoriBroken(uid: number): Timeline;
  stats(uid: number, attack: number, health: number, maxHealth: number): Timeline;
  keyword(uid: number, keyword: Keyword, gained: boolean): Timeline;
  frozen(uid: number, frozen: boolean): Timeline;
  silenced(uid: number): Timeline;
  die(uid: number): Timeline;
  trapAttached(player: PlayerId, trap: number, host: number, cardId: string | null): Timeline;
  trapTriggered(trap: number, cardId: string, host: number, attacker: number): Timeline;
  trapDestroyed(trap: number, host: number): Timeline;
  attackRedirected(attacker: number, oldDefender: number, newDefender: number): Timeline;
  attackCancelled(attacker: number): Timeline;
  returnToHand(uid: number, owner: PlayerId): Timeline;
  fight(a: number, b: number): Timeline;
  challenge(uid: number, challenger: number | null): Timeline;
  victory(uid: number): Timeline;
  reload(uid: number, reloading: boolean): Timeline;
  transform(uid: number, cardId: string): Timeline;
  takeControl(uid: number, player: PlayerId, position: number): Timeline;
  cardCopied(player: PlayerId, uid: number, cardId: string): Timeline;
  /** How hits from this source look and sound. */
  hitStyle(source: number | null): FxStyle;
  turnEnded(player: PlayerId): Timeline;
  gameOver(winner: PlayerId | null): Timeline;
}

import type { Keyword, PlayerId } from '@card-game/engine';

export type Timeline = gsap.core.Timeline;

/**
 * Optional label on a scene timeline: the moment of impact (a minion landing, for example). Sounds
 * play there; without the label they play when the animation starts.
 */
export const IMPACT = 'impact';

/**
 * What animation builders may ask the board to do. Each method updates the board's display model
 * and returns a timeline that shows the change. The board implements it; tests use a stub.
 */
export interface SceneApi {
  readonly me: PlayerId;
  reducedMotion: boolean;
  gameStarted(firstPlayer: PlayerId): Timeline;
  banner(text: string): Timeline;
  mana(player: PlayerId, current: number, max: number): Timeline;
  drawCard(player: PlayerId, uid: number, cardId: string | null): Timeline;
  generateCard(player: PlayerId, uid: number, cardId: string): Timeline;
  burnCard(player: PlayerId, uid: number, cardId: string): Timeline;
  fatigue(player: PlayerId, amount: number): Timeline;
  playCard(player: PlayerId, uid: number, cardId: string): Timeline;
  summon(player: PlayerId, uid: number, cardId: string, position: number): Timeline;
  castSpell(player: PlayerId, uid: number, cardId: string, target: number | null): Timeline;
  pulse(uid: number, label: string): Timeline;
  heroPower(player: PlayerId, target: number): Timeline;
  attack(attacker: number, defender: number): Timeline;
  damage(target: number, amount: number, healthAfter: number): Timeline;
  heal(target: number, amount: number, healthAfter: number): Timeline;
  shieldLost(uid: number): Timeline;
  stats(uid: number, attack: number, health: number, maxHealth: number): Timeline;
  keyword(uid: number, keyword: Keyword, gained: boolean): Timeline;
  frozen(uid: number, frozen: boolean): Timeline;
  silenced(uid: number): Timeline;
  die(uid: number): Timeline;
  turnEnded(player: PlayerId): Timeline;
  gameOver(winner: PlayerId | null): Timeline;
}

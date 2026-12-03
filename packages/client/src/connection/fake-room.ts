import type { MatchRoomLike } from './server-connection.ts';

/** Tests only. A room the test drives by hand: `emit` plays the server, `sent` records what the client sent. */
export class FakeRoom implements MatchRoomLike {
  readonly roomId = 'ROOM42';
  readonly handlers = new Map<string, (payload: unknown) => void>();
  readonly sent: { type: string; payload: unknown; reply: (r: unknown, e?: Error) => void }[] = [];
  left: boolean | undefined;
  #leave: ((code: number) => void) | null = null;
  #drop: (() => void) | null = null;
  #reconnect: (() => void) | null = null;

  onMessage(type: string, cb: (payload: unknown) => void) {
    this.handlers.set(type, cb);
  }
  send(type: string, payload: unknown, reply: (r: unknown, e?: Error) => void) {
    this.sent.push({ type, payload, reply });
  }
  async leave(consented?: boolean) {
    this.left = consented;
    return 4000;
  }
  onLeave(cb: (code: number) => void) {
    this.#leave = cb;
  }
  onDrop(cb: () => void) {
    this.#drop = cb;
  }
  onReconnect(cb: () => void) {
    this.#reconnect = cb;
  }
  emit(type: string, payload: unknown) {
    this.handlers.get(type)?.(payload);
  }
  drop() {
    this.#drop?.();
  }
  reconnect() {
    this.#reconnect?.();
  }
  close() {
    this.#leave?.(1000);
  }
}

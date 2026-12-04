# Phase 7 — Authoritative server

**Status:** In progress (7.1–7.8 built; 100-match run, crash recovery and staging 7.10 open) · **Estimate:** 3 weeks (path A; see `07-backend-decision.md` for other paths) · **Depends on:** Phase 6 gate · **Decisions needed:** **D2 (server stack)**

## Goal

Two players in two browsers play a full match through a server that runs the same rules engine, validates every action, and sends each player only what they may see. The client switches from `LocalConnection` to `ServerConnection` with no changes to the board, animations or engine.

## Prerequisites

- [ ] Phase 6 gate passed (Release 1 live).
- [x] **D2 recorded** in `12-decision-log.md`: Node + Colyseus, Redis, MongoDB (2026-12-03).
- [ ] Turn timer length decided (`01-game-rules.md` §14, Q-2).

## Read first

`07-backend-decision.md` (all), `03-architecture.md` §1, §4, §7, `01-game-rules.md` §13.

## Branch by D2

| D2 | Server package | Key notes |
| --- | --- | --- |
| Node + Colyseus | `packages/server` using Colyseus rooms | Keep the engine state inside the room but **outside** synced schema state; send views and events as per-player messages (or StateView). Use built-in reconnection and matchmaking hooks. |
| SpacetimeDB | SpacetimeDB **TypeScript** module | Model matches, seats and actions as tables; reducers call the engine to validate; per-player visibility through views; check license terms before starting. |
| Custom Node (ws) | `packages/server` | Same engine package; you build rooms, reconnection and matchmaking yourself. |
| ~~Custom Rust (axum + tokio)~~ | — | Ruled out by D1 = TypeScript (would need the rules rewritten in Rust). |

Steps below apply to every branch.

## Steps

### 7.1 Protocol package
- [x] `packages/protocol`: versioned messages.
  - Client → server: `join`, `mulligan`, `action`, `concede`, `ping`.
  - Server → client: `joined`, `view`, `events`, `error`, `opponentStatus` (connected, disconnected, reconnecting), `turnTimer`, `gameOver`.
- [x] Reject messages with an unknown protocol version.

### 7.2 Match room lifecycle
- [x] Create a match for two seats; deal decks; mulligan phase (both submit); turns; game over; dispose and persist the log.

### 7.3 Validation
- [x] Every intent goes through the engine's `applyAction`. Illegal → `error` to that player only; state unchanged.
- [x] Check that the sender owns the seat in the action.
- [x] Rate limits and message size limits.

### 7.4 Hidden information
- [x] Send each player only `getPlayerView` and `filterEventsFor` results. Never send the full state, the seed, or deck order.

### 7.5 ServerConnection in the client
- [x] Implement `GameConnection` over the server: `start` joins a match; `send` submits intents; events and views feed the existing animation queue and store.
- [x] Main menu: "Play Online" via an invite link or room code (matchmaking queue comes in phase 8). Owner choices (2026-12-03): optional nickname (blank → `Guest-1234`, 3–16 letters/numbers/`_`/`-`, not unique, no word filter yet); Quick match = public room, waits until Cancel; Play with a friend = create (shows code) or join by code; no rematch (Play again → online screen).

### 7.6 Reconnection
- [x] A disconnected player can rejoin within a grace period (tunable; 60–120 s) and receives the current view; after the grace period the match is forfeited.
- [x] Opponent sees "reconnecting…" status.

### 7.7 Turn timer
- [x] Server-side timer per turn; warning event near the end (rope animation on the client); auto end-turn on timeout.

### 7.8 Game logs
- [x] Keep seed, decks and action list per match in Redis while it runs (`match:{id}`); delete it when the match ends, or keep it for `MATCH_TTL_AFTER_END_SECONDS` (D2: nothing about a match is stored long term).

### 7.9 Tests
- [x] Server unit tests: room lifecycle, validation, timer, reconnection.
- [ ] Integration: two headless clients driven by bots play 100 full matches through the server with no errors.
- [x] Leak test: capture every message sent to player A across those matches; none contains player B's hand card ids or deck order.
- [x] Replay: server logs replay in the engine to the same final hash.

### 7.10 Staging
- [ ] Deploy a staging server; client staging build points to it.

## Gate

- [ ] Two people on two devices finish a match on staging.
- [ ] 100-match bot integration run clean; leak test clean; replays match.
- [ ] Reconnection and turn timer work.
- [ ] Phase summary written below.

## Out of scope

Accounts, matchmaking queue, deck builder, production launch.

## Pitfalls

- Syncing the whole engine state through a framework's automatic state sync (leaks hidden cards).
- Trusting client-sent seat ids or targets without validation.
- Different engine versions on client and server: include the engine version in `join` and reject mismatches.

## Phase summary

_(In progress, 2026-12-03.)_

**Built (server side):** `packages/protocol` (join options with protocol + `ENGINE_VERSION` check, `action`/`ping` requests with replies, `joined`/`update`/`opponentStatus`/`turnTimer` messages; `update` carries the player's filtered events, view and **legal actions**, since legal actions need the full state). `packages/server`: Colyseus 0.18 `match` room — private rooms joined by room id (invite code) or public `joinOrCreate`; options validated in `onAuth` before a seat is taken; locked once both seats are filled; every action through `applyAction` with the sender's seat; mulligan and turn timer (warning, then auto keep / End Turn); reconnection grace via `allowReconnection`, forfeit (Concede) on leave or expiry; `maxMessagesPerSecond` and WebSocket `maxPayload`. Running matches are snapshotted to Redis (`{prefix}match:{id}`: seed, decks, classes, actions) and deleted when the match ends. MongoDB connects at boot with `users` and `decks` collections (used from phase 8). Config from the repo-root `.env` (`.env.example`). Run with `pnpm server`.

**Found and fixed:** `GameStarted` carried the real seed through `filterEventsFor`; with the public deck lists it revealed both deck orders. Filtered events now have `seed: null`.

**Tests:** 4 full bot matches through a real server over WebSocket, every `update` compared with `getPlayerView` / `filterEventsFor` / `getLegalActions` on the replayed log (exact leak test), replay hash, no seed on the wire; version rejection; illegal and foreign actions; turn and mulligan timeouts; reconnect within grace; forfeit on leave and after grace; public pairing.

**Client (7.5):** `ServerConnection` (`connection/server-connection.ts`) implements `GameConnection` over a Colyseus room: views, events and legal actions from the server, `send` resolves with the server's reply, own link state (reconnecting/closed) and the server turn clock. `GameSession({ online })` runs it with the same board and animations; the store gets `online` (names, statuses) and `secondsLeft` from the server timer. Main menu → **Play Online** (`screens/online-screen.tsx`): nickname and class (remembered in settings), Quick match, Create a game (code to share, Copy), Join by code; waiting screen with time and Cancel. In game, `OnlineBar` shows both names and "reconnecting… / left". Leaving with Menu concedes. Server URL: `VITE_SERVER_URL`, else `/api` on the page's own origin (forwarded to the match server by the web server, and by Vite in dev and preview). The old "Player vs Player" button still plays the computer.

**Not yet:** 100-match run (the test plays 4); rebuilding a room from its Redis snapshot after a server crash (snapshots are written, not read back); resuming a match after a page reload (the SDK reconnects only while the page stays open); staging (7.10).

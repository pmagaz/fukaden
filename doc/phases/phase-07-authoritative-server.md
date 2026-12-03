# Phase 7 — Authoritative server

**Status:** Not started · **Estimate:** 3 weeks (path A; see `07-backend-decision.md` for other paths) · **Depends on:** Phase 6 gate · **Decisions needed:** **D2 (server stack)**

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
- [ ] `packages/protocol`: versioned messages.
  - Client → server: `join`, `mulligan`, `action`, `concede`, `ping`.
  - Server → client: `joined`, `view`, `events`, `error`, `opponentStatus` (connected, disconnected, reconnecting), `turnTimer`, `gameOver`.
- [ ] Reject messages with an unknown protocol version.

### 7.2 Match room lifecycle
- [ ] Create a match for two seats; deal decks; mulligan phase (both submit); turns; game over; dispose and persist the log.

### 7.3 Validation
- [ ] Every intent goes through the engine's `applyAction`. Illegal → `error` to that player only; state unchanged.
- [ ] Check that the sender owns the seat in the action.
- [ ] Rate limits and message size limits.

### 7.4 Hidden information
- [ ] Send each player only `getPlayerView` and `filterEventsFor` results. Never send the full state, the seed, or deck order.

### 7.5 ServerConnection in the client
- [ ] Implement `GameConnection` over the server: `start` joins a match; `send` submits intents; events and views feed the existing animation queue and store.
- [ ] Main menu: "Play Online" via an invite link or room code (matchmaking queue comes in phase 8).

### 7.6 Reconnection
- [ ] A disconnected player can rejoin within a grace period (tunable; 60–120 s) and receives the current view; after the grace period the match is forfeited.
- [ ] Opponent sees "reconnecting…" status.

### 7.7 Turn timer
- [ ] Server-side timer per turn; warning event near the end (rope animation on the client); auto end-turn on timeout.

### 7.8 Game logs
- [ ] Keep seed, decks and action list per match in Redis while it runs (`match:{id}`); delete it when the match ends, or keep it for `MATCH_TTL_AFTER_END_SECONDS` (D2: nothing about a match is stored long term).

### 7.9 Tests
- [ ] Server unit tests: room lifecycle, validation, timer, reconnection.
- [ ] Integration: two headless clients driven by bots play 100 full matches through the server with no errors.
- [ ] Leak test: capture every message sent to player A across those matches; none contains player B's hand card ids or deck order.
- [ ] Replay: server logs replay in the engine to the same final hash.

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

_(Fill in at the end.)_

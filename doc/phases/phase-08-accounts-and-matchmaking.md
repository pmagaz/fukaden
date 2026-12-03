# Phase 8 — Accounts and matchmaking

**Status:** Not started · **Estimate:** 2 weeks (path A) · **Depends on:** Phase 7 gate · **Decisions needed:** D2 (already recorded); auth provider (owner picks at step 8.1)

## Goal

Players sign in, build and save decks, join a queue that matches them with strangers, and see their match history and replays.

## Prerequisites

- [ ] Phase 7 gate passed.
- [ ] Owner picks the auth approach: the server stack's own auth (e.g. Colyseus auth) or a hosted provider. If not chosen, **stop and ask**.

## Read first

`03-architecture.md` §7, `07-backend-decision.md` §3, `04-cards.md` §1 and §5.

## Steps

### 8.1 Authentication
- [ ] Sign up, sign in, sign out with the chosen approach; guest play optional (owner decides).
- [ ] Every server message is tied to an authenticated user.

### 8.2 Database
- [ ] MongoDB (D2). Collections: `users` and `decks` (card list embedded); names from `DB_COLLECTION_USERS` / `DB_COLLECTION_DECKS`. Matches are **not** stored long term (D2): match data lives in Redis only while the match runs.
- [ ] Indexes and schema changes as versioned scripts in the repo; a `schemaVersion` field on documents.

### 8.3 Deck builder
- [ ] Screen to create, edit, delete decks from the collectible cards; validation: 30 cards, max 2 copies (same validator as the engine).
- [ ] Choose a deck before queueing; starter deck always available.

### 8.4 Matchmaking queue
- [ ] Join and cancel queue; first-in-first-out pairing; timeout message after a configurable wait.
- [ ] Prevent a user from being in two matches at once.

### 8.5 Match history and replays (dropped by D2 unless the owner reopens it: no match is stored after it ends)
- [ ] ~~List past matches; replay viewer that feeds stored actions through the engine and the animation queue (both players' cards revealed in replays only after the match ends — owner confirms).~~

### 8.6 Rewarded single-player (only if the owner adds rewards)
- [ ] Run rewarded games on the server as a match with the bot in the second seat.

### 8.7 Security
- [ ] Auth checked on every message; rate limits per user; input size limits; no full state in any message; secrets only in environment configuration.

### 8.8 Tests
- [ ] Auth flows; deck validation; queue pairing (including cancel and timeout); history and replay; security checks.
- [ ] Playwright: two browser contexts sign in, queue, get matched, finish a game.

## Gate

- [ ] Two new accounts can sign up, build decks, queue, be matched and finish a match.
- [ ] ~~Match appears in both histories and replays correctly.~~ (dropped by D2)
- [ ] Phase summary written below.

## Out of scope

Ranked ladder, friends, chat, card collection economy.

## Pitfalls

- Separate deck validation logic in the client and the server: reuse the engine's validator.
- Storing replays without the engine version (old replays break after rule changes).

## Phase summary

_(Fill in at the end.)_

# Phase 5 — AI opponent

**Status:** Done (2026-11-28), except timing on the reference laptop · **Estimate:** 2 weeks · **Depends on:** Phase 2 gate (can run in parallel with phase 4) · **Decisions needed:** none

## Goal

Easy and Normal computer opponents that play sensibly, never cheat, never make illegal moves, and decide fast enough for smooth games.

## Prerequisites

- [x] Phase 2 gate passed.
- [x] Phase 3 worker skeleton available (or build it here first).

## Read first

`06-ai-opponent.md` (all), `01-game-rules.md` §13, `03-architecture.md` §4.

## Steps

### 5.1 Worker protocol
- [x] Implement the messages in `06-ai-opponent.md` §6. The worker receives only the bot's player view and legal actions.

### 5.2 Mulligan
- [x] Rule from `06-ai-opponent.md` §2, per difficulty.

### 5.3 Board scorer
- [x] Score function with the terms in `06-ai-opponent.md` §4; weights in one config file.
- Tests: hand-built positions produce the expected ordering of scores.

### 5.4 Greedy turn (Normal)
- [x] Lethal check first; then apply-and-score each legal action on a copy; take the best if it improves the score; otherwise end turn; action cap per turn.
- Tests: takes lethal when available; trades into a Taunt when it must; does not suicide minions for no gain.

### 5.5 Easy
- [x] Greedy variant that picks randomly among the top 3 and sometimes ends the turn early.

### 5.6 Difficulty in the menu
- [x] Main menu: choose Easy or Normal before starting; remember the last choice.

### 5.7 Simulation and tuning
- [x] `tools/simulate`: Normal vs Random and Normal vs Easy, 1,000 games each, both seat orders; report win rates and decision times.
- [x] Tune weights until Normal clearly beats Random and Easy in both seats.

### 5.8 Performance
- [x] Measure average and worst decision time in the browser worker; keep it below the think delay.

### 5.9 Optional — Hard (MCTS)
- [ ] Only after phase 6 and only if the owner asks: determinized MCTS with a time budget, behind a setting.

## Gate

- [x] Normal beats Random clearly in both seats over 1,000 games.
- [x] 0 illegal actions submitted across all simulations (CI check).
- [x] Decision time below the think delay on a mid-range laptop. _(measured on the development machine and headless Chromium: average 34 ms, worst 51 ms in the worker vs a 550 ms pause; reference laptop still to confirm)_
- [x] Easy and Normal selectable in the menu.
- [x] Phase summary written below.

## Out of scope

MCTS (optional, later), server-side bots (phase 8, only if rewards exist).

## Pitfalls

- Passing the full state to the worker "just for convenience". Never.
- Scoring that ignores Taunt and leaves the hero open.

## Phase summary

**Built (`packages/ai`):** `determinize` rebuilds a playable state from the bot's own player view; the opponent's hand and both decks become unplayable placeholder cards, so simulation can never use hidden information. `scoreState` implements the §4 table, with all weights in `src/weights.ts` (two extra terms: enemy Taunt −2 and enemy Divine Shield −2, mirroring the own-side bonuses). `createGreedyBot`: lethal search first (depth-first over face attacks, Taunt removal, buffs and plays, 1,500-node budget, plan reused across calls), then scores every candidate action with one step of lookahead and plays the best one only if it improves the score; 30-action cap. Minion placement is evaluated for the rightmost slot only (no adjacency cards yet). Normal = top-1 with lookahead, mulligan cost ≥ 4. Easy = random among the top 3, 15 % chance per decision to end the turn early, no lethal search or lookahead, mulligan cost ≥ 5. The worker protocol now sends card definitions with `init`; difficulty is chosen in the main menu and remembered.

**Simulation (1,000 games per seat order):** Normal vs Random 997/1000 as seat 0 and 999/1000 as seat 1; Normal vs Easy 931 and 936; Easy vs Random 473/500 and 471/500. 0 crashes, 0 illegal actions, 0 invariant failures. The simulator now plays both seat orders, times every decision and can fail on a minimum win rate (`--expect-win`); CI runs 500 games per order, nightly 1,000.

**Decision time:** Node average 0.8 ms, worst 35 ms; in the browser worker (round trip included) average 34 ms, worst 51 ms. The dev panel shows the numbers, and the full-game Playwright test asserts the average stays below the think pause.

**Tests:** scorer ordering, lethal over a good trade, two-step lethal through a Taunt, forced Taunt trade, no pointless suicide attack, development when mana allows, legal-only output, mulligan rules per level, determinize hides cards and keeps the bot's legal actions identical.

**Open:** timing on the reference laptop (owner). Normal never plays The Coin because it only pays off two plays later; acceptable for now.

# Phase 5 — AI opponent

**Status:** Not started · **Estimate:** 2 weeks · **Depends on:** Phase 2 gate (can run in parallel with phase 4) · **Decisions needed:** none

## Goal

Easy and Normal computer opponents that play sensibly, never cheat, never make illegal moves, and decide fast enough for smooth games.

## Prerequisites

- [ ] Phase 2 gate passed.
- [ ] Phase 3 worker skeleton available (or build it here first).

## Read first

`06-ai-opponent.md` (all), `01-game-rules.md` §13, `03-architecture.md` §4.

## Steps

### 5.1 Worker protocol
- [ ] Implement the messages in `06-ai-opponent.md` §6. The worker receives only the bot's player view and legal actions.

### 5.2 Mulligan
- [ ] Rule from `06-ai-opponent.md` §2, per difficulty.

### 5.3 Board scorer
- [ ] Score function with the terms in `06-ai-opponent.md` §4; weights in one config file.
- Tests: hand-built positions produce the expected ordering of scores.

### 5.4 Greedy turn (Normal)
- [ ] Lethal check first; then apply-and-score each legal action on a copy; take the best if it improves the score; otherwise end turn; action cap per turn.
- Tests: takes lethal when available; trades into a Taunt when it must; does not suicide minions for no gain.

### 5.5 Easy
- [ ] Greedy variant that picks randomly among the top 3 and sometimes ends the turn early.

### 5.6 Difficulty in the menu
- [ ] Main menu: choose Easy or Normal before starting; remember the last choice.

### 5.7 Simulation and tuning
- [ ] `tools/simulate`: Normal vs Random and Normal vs Easy, 1,000 games each, both seat orders; report win rates and decision times.
- [ ] Tune weights until Normal clearly beats Random and Easy in both seats.

### 5.8 Performance
- [ ] Measure average and worst decision time in the browser worker; keep it below the think delay.

### 5.9 Optional — Hard (MCTS)
- [ ] Only after phase 6 and only if the owner asks: determinized MCTS with a time budget, behind a setting.

## Gate

- [ ] Normal beats Random clearly in both seats over 1,000 games.
- [ ] 0 illegal actions submitted across all simulations (CI check).
- [ ] Decision time below the think delay on a mid-range laptop.
- [ ] Easy and Normal selectable in the menu.
- [ ] Phase summary written below.

## Out of scope

MCTS (optional, later), server-side bots (phase 8, only if rewards exist).

## Pitfalls

- Passing the full state to the worker "just for convenience". Never.
- Scoring that ignores Taunt and leaves the hero open.

## Phase summary

_(Fill in at the end.)_

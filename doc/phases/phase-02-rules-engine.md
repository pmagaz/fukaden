# Phase 2 — Rules engine

**Status:** Not started · **Estimate:** 3 weeks · **Depends on:** Phase 1 gate · **Decisions needed:** D1 — decided: TypeScript (2026-11-28)

## Goal

A headless, pure, deterministic rules engine that implements every MVP rule in `01-game-rules.md`, exposes the contract in `03-architecture.md` §4, and survives 10,000 random-bot games with no crash and no broken invariant. No graphics.

## Prerequisites

- [ ] Phase 1 gate passed.
- [x] D1 recorded in `12-decision-log.md`: **TypeScript**.

## Read first

`01-game-rules.md` (all), `03-architecture.md` §3–§5, `04-cards.md` §1–§5, `06-ai-opponent.md` §1–§2, `09-agent-playbook.md` §3–§5.

## Engine language

D1 = TypeScript: the engine lives in `packages/engine` as plain TypeScript. No Rust or WebAssembly tooling. Keep the engine fast to copy and apply (the AI simulates actions on copies of the state).

## Steps

### 2.1 Constants
- [ ] One constants module with every value from `01-game-rules.md` §1.

### 2.2 Seeded random generator
- [ ] Small seeded generator whose state is stored in the game state.
- [ ] Shuffle and "random pick" helpers built on it.
- Tests: same seed → same sequence; different seeds → different sequences; shuffle keeps all elements.

### 2.3 Card data
- [ ] `packages/cards/cards.json` with the **MVP** cards from `04-cards.md` §4 (all rows marked MVP, plus `the_coin`). Wave-2 cards come in phase 6.
- [ ] `packages/cards/decks/starter.json` per `04-cards.md` §5.
- [ ] Schema validation at load time; deck validation (30 cards, max 2 copies, all ids exist, only collectible cards).
- Tests: valid data loads; each kind of invalid data is rejected with a clear message.

### 2.4 State model
- [ ] Game state: players (hero, mana, fatigue counter, hero power used), entities by uid, zones, turn number, active player, phase (`mulligan`, `playing`, `over`), result, play-order counter, random generator state, event sequence counter.
- [ ] Card instance fields per `04-cards.md` §2.
- [ ] `serialize`, `deserialize`, and a stable **state hash**.
- Tests: serialize → deserialize → same hash.

### 2.5 createGame
- [ ] Setup steps 1–4 of `01-game-rules.md` §3; uid assignment order per §2.
- Tests: hand sizes 3 and 4; decks shuffled by seed; first player from seed.

### 2.6 Mulligan and The Coin
- [ ] `Mulligan` action for each player (setup §3 steps 5–8). Game starts when both are in.
- Tests: replaced cards never come straight back; second player gets The Coin; turn 1 starts for the first player.

### 2.7 Turn loop
- [ ] Start of turn (§4.1), draw rules (§4.4: draw, burn, fatigue), end of turn (§4.3), turn-90 draw.
- Tests: mana 1→10 cap; refill; fatigue 1, 2, 3; burn at 10 cards; draw at turn 90; summoning sickness cleared.

### 2.8 Events
- [ ] Every state change emits the events in `03-architecture.md` §4.4 with sequence numbers, in order.
- Tests: a scripted turn produces the exact expected event list.

### 2.9 Effect interpreter (MVP subset)
- [ ] Triggers: `battlecry`, `deathrattle`, `on_cast`, `start_of_turn`, `end_of_turn`.
- [ ] Actions: `damage`, `heal`, `draw`, `summon`, `buff`, `destroy`, `gain_mana_this_turn`.
- [ ] Target selectors from `04-cards.md` §3.
- [ ] Script registry for cards the language can't express (expected to stay empty in this phase).

### 2.10 Damage, healing, destroy
- [ ] Rules §8 including Divine Shield and area damage ordering. Poisonous and Lifesteal hooks may exist but are implemented in phase 6.

### 2.11 Playing cards
- [ ] Minions (§5.1, §5.2): positions, summoning sickness, Charge/Rush, Battlecry targeting (`optional_if_any`).
- [ ] Spells (§5.1, §5.3): required targets, effects in order, graveyard.
- [ ] The Coin (§5.4).

### 2.12 Attacking
- [ ] Legal attackers and defenders (§6.1, §6.2) including Taunt and Rush limits; resolution (§6.3).

### 2.13 Death check and game over
- [ ] Rules §9: simultaneous removal, Deathrattles in play order, summon at the dead minion's position, repeat until stable, then game-over check (win, loss, draw).

### 2.14 Hero power and concede
- [ ] Jab (§7), once per turn. Concede action.

### 2.15 Errors
- [ ] Every error code in `03-architecture.md` §4.3, returned as values. Invalid input never throws and never changes state.

### 2.16 Legal actions
- [ ] `getLegalActions` returns every legal action (all positions for minions, all valid targets).
- Tests (property-based): every listed action succeeds; random illegal actions fail with an error.

### 2.17 Player view and event filtering
- [ ] `getPlayerView` and `filterEventsFor` per `01-game-rules.md` §13.
- Tests: the opponent's view never contains the other player's hand card ids or deck order.

### 2.18 Card tests
- [ ] At least one test per MVP card showing its text works, plus edge cases (Martyr on a full board, Bomber chain deaths, Purge vs Divine Shield, Field Medic over-heal, Scholar with full hand).

### 2.19 Random bot
- [ ] In `packages/ai`: random legal action; ends turn when only `EndTurn` remains or after an action cap; random mulligan.

### 2.20 Simulator
- [ ] `tools/simulate`: run N games with given seeds and bots; check the invariants in `09-agent-playbook.md` §5 after every action; print a report (games, crashes, invariant failures, first-player win rate, average turns).
- [ ] CI: 1,000 games on every push; 10,000 in a nightly job.

### 2.21 Replay test
- [ ] Save several full game logs (seed + decks + actions + final hash) as fixtures. CI replays them and compares hashes.

### 2.22 Coverage
- [ ] Set an engine coverage threshold (aim ≥ 90% lines) and enforce it in CI.

### 2.23 Docs
- [ ] Add any discovered rule gaps to `01-game-rules.md` §14 (open questions). Do not resolve them yourself.

## Gate

- [ ] Every MVP rule in `01-game-rules.md` has at least one test.
- [ ] 10,000 random-bot games: 0 crashes, 0 invariant failures.
- [ ] Replay fixtures pass; same seed + actions → same hash.
- [ ] Engine has no forbidden imports or calls (lint).
- [ ] Coverage threshold met.
- [ ] Phase summary written below.

## Out of scope

Wave-2 keywords and cards (phase 6), any rendering, greedy bot (phase 5), server.

## Pitfalls

- Mutating the input state in `applyAction` (breaks AI simulation and replays).
- Iterating over unordered maps where order changes results (breaks determinism).
- Running the death check only once (misses Deathrattle chains).
- Letting a Battlecry trigger when a minion is summoned by an effect.

## Phase summary

_(Fill in at the end.)_

# Phase 2 — Rules engine

**Status:** Done (2026-11-28) · **Estimate:** 3 weeks · **Depends on:** Phase 1 gate · **Decisions needed:** D1 — decided: TypeScript (2026-11-28)

## Goal

A headless, pure, deterministic rules engine that implements every MVP rule in `01-game-rules.md`, exposes the contract in `03-architecture.md` §4, and survives 10,000 random-bot games with no crash and no broken invariant. No graphics.

## Prerequisites

- [ ] Phase 1 gate passed. (Not fully: CI-on-GitHub and deploy wait for the owner; the owner asked to continue.)
- [x] D1 recorded in `12-decision-log.md`: **TypeScript**.

## Read first

`01-game-rules.md` (all), `03-architecture.md` §3–§5, `04-cards.md` §1–§5, `06-ai-opponent.md` §1–§2, `09-agent-playbook.md` §3–§5.

## Engine language

D1 = TypeScript: the engine lives in `packages/engine` as plain TypeScript. No Rust or WebAssembly tooling. Keep the engine fast to copy and apply (the AI simulates actions on copies of the state).

## Steps

### 2.1 Constants
- [x] One constants module with every value from `01-game-rules.md` §1.

### 2.2 Seeded random generator
- [x] Small seeded generator whose state is stored in the game state.
- [x] Shuffle and "random pick" helpers built on it.
- Tests: same seed → same sequence; different seeds → different sequences; shuffle keeps all elements.

### 2.3 Card data
- [x] `packages/cards/cards.json` with the **MVP** cards from `04-cards.md` §4 (all rows marked MVP, plus `the_coin`). Wave-2 cards come in phase 6.
- [x] `packages/cards/decks/starter.json` per `04-cards.md` §5.
- [x] Schema validation at load time; deck validation (30 cards, max 2 copies, all ids exist, only collectible cards).
- Tests: valid data loads; each kind of invalid data is rejected with a clear message.

### 2.4 State model
- [x] Game state: players (hero, mana, fatigue counter, hero power used), entities by uid, zones, turn number, active player, phase (`mulligan`, `playing`, `over`), result, play-order counter, random generator state, event sequence counter.
- [x] Card instance fields per `04-cards.md` §2.
- [x] `serialize`, `deserialize`, and a stable **state hash**.
- Tests: serialize → deserialize → same hash.

### 2.5 createGame
- [x] Setup steps 1–4 of `01-game-rules.md` §3; uid assignment order per §2.
- Tests: hand sizes 3 and 4; decks shuffled by seed; first player from seed.

### 2.6 Mulligan and The Coin
- [x] `Mulligan` action for each player (setup §3 steps 5–8). Game starts when both are in.
- Tests: replaced cards never come straight back; second player gets The Coin; turn 1 starts for the first player.

### 2.7 Turn loop
- [x] Start of turn (§4.1), draw rules (§4.4: draw, burn, fatigue), end of turn (§4.3), turn-90 draw.
- Tests: mana 1→10 cap; refill; fatigue 1, 2, 3; burn at 10 cards; draw at turn 90; summoning sickness cleared.

### 2.8 Events
- [x] Every state change emits the events in `03-architecture.md` §4.4 with sequence numbers, in order.
- Tests: a scripted turn produces the exact expected event list.

### 2.9 Effect interpreter (MVP subset)
- [x] Triggers: `battlecry`, `deathrattle`, `on_cast`, `start_of_turn`, `end_of_turn`.
- [x] Actions: `damage`, `heal`, `draw`, `summon`, `buff`, `destroy`, `gain_mana_this_turn`.
- [x] Target selectors from `04-cards.md` §3.
- [x] Script registry for cards the language can't express (expected to stay empty in this phase).

### 2.10 Damage, healing, destroy
- [x] Rules §8 including Divine Shield and area damage ordering. Poisonous and Lifesteal hooks may exist but are implemented in phase 6.

### 2.11 Playing cards
- [x] Minions (§5.1, §5.2): positions, summoning sickness, Charge/Rush, Battlecry targeting (`optional_if_any`).
- [x] Spells (§5.1, §5.3): required targets, effects in order, graveyard.
- [x] The Coin (§5.4).

### 2.12 Attacking
- [x] Legal attackers and defenders (§6.1, §6.2) including Taunt and Rush limits; resolution (§6.3).

### 2.13 Death check and game over
- [x] Rules §9: simultaneous removal, Deathrattles in play order, summon at the dead minion's position, repeat until stable, then game-over check (win, loss, draw).

### 2.14 Hero power and concede
- [x] Jab (§7), once per turn. Concede action.

### 2.15 Errors
- [x] Every error code in `03-architecture.md` §4.3, returned as values. Invalid input never throws and never changes state.

### 2.16 Legal actions
- [x] `getLegalActions` returns every legal action (all positions for minions, all valid targets).
- Tests (property-based): every listed action succeeds; random illegal actions fail with an error.

### 2.17 Player view and event filtering
- [x] `getPlayerView` and `filterEventsFor` per `01-game-rules.md` §13.
- Tests: the opponent's view never contains the other player's hand card ids or deck order.

### 2.18 Card tests
- [x] At least one test per MVP card showing its text works, plus edge cases (Martyr on a full board, Bomber chain deaths, Purge vs Divine Shield, Field Medic over-heal, Scholar with full hand).

### 2.19 Random bot
- [x] In `packages/ai`: random legal action; ends turn when only `EndTurn` remains or after an action cap; random mulligan.

### 2.20 Simulator
- [x] `tools/simulate`: run N games with given seeds and bots; check the invariants in `09-agent-playbook.md` §5 after every action; print a report (games, crashes, invariant failures, first-player win rate, average turns).
- [x] CI: 1,000 games on every push; 10,000 in a nightly job.

### 2.21 Replay test
- [x] Save several full game logs (seed + decks + actions + final hash) as fixtures. CI replays them and compares hashes.

### 2.22 Coverage
- [x] Set an engine coverage threshold (aim ≥ 90% lines) and enforce it in CI.

### 2.23 Docs
- [x] Add any discovered rule gaps to `01-game-rules.md` §14 (open questions). Do not resolve them yourself.

## Gate

- [x] Every MVP rule in `01-game-rules.md` has at least one test.
- [x] 10,000 random-bot games: 0 crashes, 0 invariant failures.
- [x] Replay fixtures pass; same seed + actions → same hash.
- [x] Engine has no forbidden imports or calls (lint).
- [x] Coverage threshold met.
- [x] Phase summary written below.

## Out of scope

Wave-2 keywords and cards (phase 6), any rendering, greedy bot (phase 5), server.

## Pitfalls

- Mutating the input state in `applyAction` (breaks AI simulation and replays).
- Iterating over unordered maps where order changes results (breaks determinism).
- Running the death check only once (misses Deathrattle chains).
- Letting a Battlecry trigger when a minion is summoned by an effect.

## Phase summary

**Built:** a pure, deterministic TypeScript engine in `packages/engine` (state, seeded xoshiro128** generator, setup, mulligan, turn loop, effect interpreter, damage/healing/destroy, death check with Deathrattle chains, attacks, hero power, concede, every error code as a value, legal actions, player view, event filtering, serialize/hash, invariant checker). MVP card data and the starter deck in `packages/cards` with load-time validation. Random bot in `packages/ai`. Bot-vs-bot simulator with invariant checks, replay and fixtures in `tools/simulate`.

**Results:** 10,000 random-bot games (seeds 100000–109999): 0 crashes, 0 invariant failures, first-player win rate 45.7%, about 38 turns per game. Engine line coverage about 95% (threshold 90% enforced). Five replay fixtures pass.

**Contract additions** (DEC-09): `INVALID_ACTION` error, `CardGenerated` event, `createGame` takes card definitions and returns a result value, `deserialize` returns a result value.

**Open questions raised:** Q-3 to Q-9 in `01-game-rules.md` §14 (uid order, Martyr's Recruit stats, concede timing, Silence vs Freeze, stopping on game over, mulligan slots, Battlecry self-target). Each was implemented in the most conservative way and is easy to change.

**Follow-ups:** wave-2 keywords already have engine hooks (Freeze, Silence, Stealth, Windfury, Lifesteal, Poisonous, Spell Damage) and basic tests; full keyword tests and cards come in phase 6. The script registry (step 2.9) is not needed yet because the effect language covers every card.

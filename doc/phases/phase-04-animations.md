# Phase 4 — Animations

**Status:** Not started · **Estimate:** 3 weeks · **Depends on:** Phase 3 gate · **Decisions needed:** none

## Goal

Every engine event is animated in Hearthstone style, cards are played by drag and drop with a targeting arrow, and the game stays smooth (60 fps) on a mid-range laptop and phone. Input is never left locked.

## Prerequisites

- [ ] Phase 3 gate passed.

## Read first

`05-animations.md` (all), `03-architecture.md` §3 and §4.4, `02-tech-stack.md` "Rules for using the stack".

## Steps

### 4.1 Animation queue
- [ ] Implement the queue per `05-animations.md` §1: sequential playback, grouping of parallel events, input lock, speed setting (time scale), skip, reduced motion, re-render from the latest view when the queue empties.
- [ ] Builder registry: one timeline builder per event type.
- Tests: every event type in `03-architecture.md` §4.4 has a builder; the lock always releases (including after errors and skip).

### 4.2 Builders — flow events
- [ ] `GameStarted`, `TurnStarted` (banner), `ManaChanged`, `TurnEnded`, `GameOver`.

### 4.3 Builders — card movement
- [ ] `CardDrawn` (own and opponent), `CardBurned`, `FatigueDamage`, `CardPlayed` (opponent reveal), `MinionSummoned` (slam + neighbours slide), `SpellCast` (centre reveal + projectile).

### 4.4 Builders — combat
- [ ] `AttackDeclared` (lunge), `DamageDealt` (splash + number), `Healed`, `DivineShieldLost`, `MinionDied` (dissolve + gap closes), `HeroPowerUsed`, `BattlecryTriggered`, `DeathrattleTriggered`.

### 4.5 Builders — status
- [ ] `StatsChanged`, `KeywordChanged`, and placeholders for `Frozen`, `Thawed`, `Silenced` (finished in phase 6).

### 4.6 Hand
- [ ] Arc layout that adapts to hand size; hover zoom and lift; neighbours spread; playable glow from legal actions.

### 4.7 Drag and drop
- [ ] Drag a hand card: follows pointer with tilt; for minions, the board opens an insertion gap at the hovered position; drop on board plays it; drop elsewhere springs back.
- [ ] Spells and targeted Battlecries: after drop (or on drag start for spells), switch to targeting mode.
- [ ] Keep click-to-play from phase 3 as an accessible alternative.

### 4.8 Targeting arrow and attack drag
- [ ] Curved arrow from source to pointer, redrawn every frame; valid targets highlight, invalid dim.
- [ ] Drag from an attacker to a defender to attack; Taunt minions pulse when they must be attacked.

### 4.9 Effects
- [ ] Particle bursts (dust, sparks, embers) with a per-effect cap and object pooling.
- [ ] Glow and tint filters; short screen shake for big hits only.

### 4.10 Opponent pacing
- [ ] Think delay between bot actions (0.5–1 s); opponent hand cards wiggle while it "thinks".

### 4.11 Settings
- [ ] Settings screen: animation speed (0.5×–2×), reduced motion, (sound toggle placeholder). Persist in browser storage with safe fallbacks.

### 4.12 Performance and quality pass
- [ ] Measure on a mid-range phone and laptop: hold 60 fps on a full board with effects.
- [ ] Check text sharpness on high-DPI screens.

### 4.13 Tests
- [ ] Snapshot: fixed event lists produce timelines with expected total durations.
- [ ] Playwright: full game at 2× speed with drag and drop; no stuck input; no console errors.

## Gate

- [ ] Every event type has an animation (test enforced).
- [ ] Drag/drop, targeting arrow and attack drag work on mouse and touch.
- [ ] 60 fps on the reference devices; sharp text.
- [ ] Playwright full-game test at 2× passes.
- [ ] Phase summary written below.

## Out of scope

Sounds (phase 6), wave-2 keyword visuals beyond placeholders, card art.

## Pitfalls

- Changing game state inside animation callbacks. Animations only move visuals.
- Hand-written tween loops instead of GSAP.
- Unbounded particles on area effects.

## Phase summary

_(Fill in at the end.)_

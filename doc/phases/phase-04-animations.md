# Phase 4 — Animations

**Status:** Done (2026-11-28), except measurements on the reference phone and laptop · **Estimate:** 3 weeks · **Depends on:** Phase 3 gate · **Decisions needed:** none

## Goal

Every engine event is animated in Hearthstone style, cards are played by drag and drop with a targeting arrow, and the game stays smooth (60 fps) on a mid-range laptop and phone. Input is never left locked.

## Prerequisites

- [x] Phase 3 gate passed.

## Read first

`05-animations.md` (all), `03-architecture.md` §3 and §4.4, `02-tech-stack.md` "Rules for using the stack".

## Steps

### 4.1 Animation queue
- [x] Implement the queue per `05-animations.md` §1: sequential playback, grouping of parallel events, input lock, speed setting (time scale), skip, reduced motion, re-render from the latest view when the queue empties.
- [x] Builder registry: one timeline builder per event type.
- Tests: every event type in `03-architecture.md` §4.4 has a builder; the lock always releases (including after errors and skip).

### 4.2 Builders — flow events
- [x] `GameStarted`, `TurnStarted` (banner), `ManaChanged`, `TurnEnded`, `GameOver`.

### 4.3 Builders — card movement
- [x] `CardDrawn` (own and opponent), `CardBurned`, `FatigueDamage`, `CardPlayed` (opponent reveal), `MinionSummoned` (slam + neighbours slide), `SpellCast` (centre reveal + projectile).

### 4.4 Builders — combat
- [x] `AttackDeclared` (lunge), `DamageDealt` (splash + number), `Healed`, `DivineShieldLost`, `MinionDied` (dissolve + gap closes), `HeroPowerUsed`, `BattlecryTriggered`, `DeathrattleTriggered`.

### 4.5 Builders — status
- [x] `StatsChanged`, `KeywordChanged`, and placeholders for `Frozen`, `Thawed`, `Silenced` (finished in phase 6).

### 4.6 Hand
- [x] Arc layout that adapts to hand size; hover zoom and lift; neighbours spread; playable glow from legal actions.

### 4.7 Drag and drop
- [x] Drag a hand card: follows pointer with tilt; for minions, the board opens an insertion gap at the hovered position; drop on board plays it; drop elsewhere springs back.
- [x] Spells and targeted Battlecries: after drop (or on drag start for spells), switch to targeting mode.
- [x] Keep click-to-play from phase 3 as an accessible alternative.

### 4.8 Targeting arrow and attack drag
- [x] Curved arrow from source to pointer, redrawn every frame; valid targets highlight, invalid dim.
- [x] Drag from an attacker to a defender to attack; Taunt minions pulse when they must be attacked.

### 4.9 Effects
- [x] Particle bursts (dust, sparks, embers) with a per-effect cap and object pooling.
- [x] Glow and tint filters; short screen shake for big hits only.

### 4.10 Opponent pacing
- [x] Think delay between bot actions (0.5–1 s); opponent hand cards wiggle while it "thinks".

### 4.11 Settings
- [x] Settings screen: animation speed (0.5×–2×), reduced motion, (sound toggle placeholder). Persist in browser storage with safe fallbacks.

### 4.12 Performance and quality pass
- [ ] Measure on a mid-range phone and laptop: hold 60 fps on a full board with effects. _(owner: needs the reference devices)_
- [x] Check text sharpness on high-DPI screens.

### 4.13 Tests
- [x] Snapshot: fixed event lists produce timelines with expected total durations.
- [x] Playwright: full game at 2× speed with drag and drop; no stuck input; no console errors.

## Gate

- [x] Every event type has an animation (test enforced).
- [x] Drag/drop, targeting arrow and attack drag work on mouse and touch. _(mouse tested in Playwright; touch uses the same PixiJS pointer events, still to be tried on a phone)_
- [ ] 60 fps on the reference devices; sharp text. _(owner: text renders at device resolution, autoDensity on; frame rate not yet measured on devices)_
- [x] Playwright full-game test at 2× passes.
- [x] Phase summary written below.

## Out of scope

Sounds (phase 6), wave-2 keyword visuals beyond placeholders, card art.

## Pitfalls

- Changing game state inside animation callbacks. Animations only move visuals.
- Hand-written tween loops instead of GSAP.
- Unbounded particles on area effects.

## Phase summary

**Built:** `AnimationQueue` (`src/animation/`) plays engine events as GSAP timelines, grouping parallel events (area damage, simultaneous deaths), locking input while it plays and always unlocking in a `finally`; speed (0.5×–2×), Skip (button or Space), reduced motion. One builder per event type (`BUILDERS` is type-checked against the event list). `BoardScene` implements `SceneApi` with every animation from `05-animations.md`: turn banner, draw/burn/fatigue, minion slam with neighbours sliding, spell reveal and projectile, attack lunge, damage splash, Divine Shield ring, dissolve on death, hero power, keyword pops. Pooled particle bursts with caps (`src/board/effects.ts`), shake only for big hits. Hand arc with hover lift, playable glow. Drag and drop: playable cards follow the pointer with tilt; minions open an insertion gap on the board; targeted spells turn into a curved aiming arrow and drop onto a target; minions are dragged into attacks; invalid drops spring back; click-to-play still works. While aiming, invalid characters dim and blocking Taunt minions pulse. Opponent hand wiggles while the bot thinks (0.55–0.94 s pause). Settings screen (speed, reduced motion, sound placeholder) persisted with safe storage fallbacks. PixiJS moved out of the initial chunk (563 kB → 268 kB).

**Tests:** builder coverage and grouping, fixed event list → expected total duration, queue lock release after builder errors, playback errors and skip, speed as time scale; settings parsing and the settings screen. Playwright: full game at 2× with no console errors, real click on End Turn, and a seeded drag-and-drop test (minion dragged onto the board, then dragged into an attack).

**Notable fix:** views are detached first and destroyed a second later; destroying synchronously inside a timeline that Skip fast-forwards crashed sibling tweens.

**Open:** 60 fps measurement and touch play on the reference phone and laptop (owner).

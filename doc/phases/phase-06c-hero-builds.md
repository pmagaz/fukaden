# Phase 6c — Hero builds (stat points)

**Status:** Not started · **Estimate:** 2 weeks · **Depends on:** Phase 6b gate (classes) · **Decisions needed:** owner answers to `14-hero-builds.md` §9 (at least B-1)

## Goal

Players spend 3 build points on their hero before the mulligan, as specified in `14-hero-builds.md`, and every legal build stays balanced within the targets in §3 of that doc.

## Prerequisites

- [ ] Phase 6b gate passed.
- [ ] Owner has answered B-1 in `14-hero-builds.md` §9. If not, **stop and ask**.

## Read first

`14-hero-builds.md` (all), `13-classes.md` §5–§7 and §11.6, `01-game-rules.md` §3, `03-architecture.md` §4, `09-agent-playbook.md`.

## Steps

### 6c.1 Docs first
- [ ] Merge the build rules (`14-hero-builds.md` §2) into `01-game-rules.md` §3 (setup), the data model into `04-cards.md`, `CriticalHit` into `03-architecture.md` §4.4, the critical hit effect into `05-animations.md`.

### 6c.2 Data
- [ ] `builds.json` per `14-hero-builds.md` §1 and §5 (stats, prices, Frailty, presets); schema validation.

### 6c.3 Engine
- [ ] `createGame` accepts one build per player; validation (budget, one level per stat, max 1 flaw, class match). Invalid builds are rejected as values.
- [ ] Apply effects: hero health, hero power cost and damage, printed-stat changes for your own matching cards, Focus criticals with the `CriticalHit` event.
- [ ] Builds are public in both player views after the reveal.
- Tests: every stat of every class, Frailty, Silence on a build-buffed minion, Archer's Ranged attack counter for Focus, invalid builds.

### 6c.4 Measure Focus
- [ ] Gate step 1 in `14-hero-builds.md` §7; resize Focus if needed and update §1 and §4 of that doc.

### 6c.5 Simulator
- [ ] Builds in the simulator; reports per build and per preset pairing; matched seeds for with/without comparisons.

### 6c.6 Full balance run
- [ ] Gate steps 2 and 3 in `14-hero-builds.md` §7. Record the results in §4–§5 of that doc. Propose re-pricing to the owner if a target is missed; apply only approved changes.

### 6c.7 Client
- [ ] Build screen after class choice: stat cards (on/off), points left, Frailty toggle, presets tab, 45 s timer, default preset on timeout. Reveal both builds before the mulligan; build icons on the heroes.
- [ ] "CRITICAL" hit: bigger, brighter version of the attack's own hit effect (`13-classes.md` §11.6) and a "Critical" label on the number.

### 6c.8 AI
- [ ] Normal picks the best preset against the opponent's class (from 6c.6); Easy picks a random preset.

### 6c.9 Play-test
- [ ] At least 5 people try custom builds; watch hero-power builds (`14-hero-builds.md` §7 step 4).

## Gate

- [ ] Focus measured and within 5–9.5 points per class.
- [ ] Every legal build within ±3 points of its class average; class averages within 1.5 points.
- [ ] Preset pairings within 60/40; each class 45–55%.
- [ ] Classless mode and existing replay fixtures still pass.
- [ ] Phase summary written below.

## Out of scope

Level 2 stats, new stats, unlockable or purchasable stats.

## Phase summary

_(Fill in at the end.)_

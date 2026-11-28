# Phase 6 — Content and polish (Release 1)

**Status:** Not started · **Estimate:** 2 weeks · **Depends on:** Phase 4 and Phase 5 gates · **Decisions needed:** none (card balance changes need owner approval)

## Goal

All wave-2 keywords and cards, finished screens, sound, local stats, a balance pass and real play-tests. End with **Release 1: playable player-vs-computer game** in production.

## Prerequisites

- [ ] Phase 4 and phase 5 gates passed.

## Read first

`01-game-rules.md` §8 and §10, `04-cards.md` §4 and §7, `05-animations.md` §2 (status rows), `06-ai-opponent.md` §4.

## Steps

### 6.1 Wave-2 keywords in the engine
- [ ] Windfury, Stealth, Lifesteal, Poisonous, Freeze (with the thaw rule in §4.3), Silence, Spell Damage — exactly as in `01-game-rules.md` §10.
- [ ] Effect language additions: `give_keyword`, `freeze`, `silence`.
- Tests for each keyword and these pairs: Poisonous vs Divine Shield; Stealth + Guard; Silence on a buffed and damaged minion; Freeze applied on own turn vs opponent's turn; two Spell Damage sources; Lifesteal hitting a Divine Shield; Windfury with Rush.

### 6.2 Wave-2 cards
- [ ] Add `twin_striker`, `shade` and the five wave-2 cards in `04-cards.md` §4 to `cards.json`, with one test each.
- [ ] The starter deck stays unchanged unless the owner approves a change.

### 6.3 Visuals for wave-2 keywords
- [ ] Indicators and animations for Windfury, Stealth, Frozen/Thawed, Silenced, Lifesteal heal, Poisonous kill, Spell Damage badge.

### 6.4 Bot update
- [ ] Add scorer terms for the new keywords; re-run simulations.

### 6.5 Screens
- [ ] Mulligan screen polished (animated deal, replace, redeal).
- [ ] Game-over screen with stats: turns, damage dealt, cards played.
- [ ] Help overlay: keyword glossary; hover a keyword to see its rule.

### 6.6 Sound
- [ ] Sound effects for draw, play, summon, attack, damage, death, turn start, win/lose. Only original or properly licensed royalty-free sounds; list each source and license in `sources.md`.
- [ ] Volume and mute in settings.

### 6.7 Local stats
- [ ] Wins/losses by difficulty stored in browser storage, with safe fallbacks if storage is unavailable.

### 6.8 Accessibility
- [ ] Full game playable with click controls only; keyword indicators not based on colour alone; reduced-motion respected everywhere.

### 6.9 Balance pass
- [ ] 10,000 bot games (Normal vs Normal); report first-player win rate, average game length, per-card play rate and win rate when played (`04-cards.md` §7).
- [ ] Propose card changes to the owner; apply only approved ones; update `04-cards.md`.

### 6.10 Play-test
- [ ] At least 5 outside players; collect issues (rules confusion, animation readability, bugs); fix blockers.

### 6.11 Release 1
- [ ] Production deploy; version tag `v1.0.0`; short changelog.
- [ ] Update `08-roadmap.md` and `README.md`.

## Gate

- [ ] All wave-2 keywords and cards tested; 10,000-game simulation clean.
- [ ] Balance report reviewed by the owner.
- [ ] Play-test blockers fixed.
- [ ] Release 1 live in production.
- [ ] Phase summary written below.

## Out of scope

Server, accounts, deck builder, card art.

## Pitfalls

- Silence implemented as "remove keywords" only (it must also remove enchantments and triggered effects).
- Freeze thawing at the wrong end of turn.
- Unlicensed sound files.

## Phase summary

_(Fill in at the end.)_

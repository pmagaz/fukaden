# Phase 3 — Basic board

**Status:** Done (2026-11-28), except the human play-test on a real phone · **Estimate:** 2 weeks · **Depends on:** Phase 2 gate · **Decisions needed:** none

## Goal

A human can play a full game against the random bot in the browser, with click controls and **no animations yet**. The board renders only from the player view.

## Prerequisites

- [x] Phase 2 gate passed.

## Read first

`03-architecture.md` §1, §3, §6; `04-cards.md` §6; `05-animations.md` §3 (for layout expectations); `09-agent-playbook.md`.

## Steps

### 3.1 GameConnection and LocalConnection
- [x] Define the `GameConnection` interface (`03-architecture.md` §6).
- [x] `LocalConnection`: creates the game with a random seed, holds the full state privately, applies actions, and exposes only the local player's view, filtered events and legal actions.
- [x] The opponent (random bot) runs in a **Web Worker** skeleton that receives only its own player view (protocol in `06-ai-opponent.md` §6).

### 3.2 Client store
- [x] Holds: current player view, legal actions, selected card/attacker, UI flags, settings. Never the full game state.

### 3.3 Board layout
- [x] Zones on the 16:9 design area: opponent hero + hero power + hand (card backs) + deck pile with count + mana; opponent board (7 slots); player board (7 slots); player hero + hero power + hand + deck pile with count + mana; End Turn button.
- [x] Layout scales to fit the window; works on desktop and phone landscape.

### 3.4 Visual components (abstract)
- [x] Card view per `04-cards.md` §6 (cost, name, type, text, attack/health). Keywords in bold.
- [x] Minion token: attack, health, keyword indicators (Taunt border, Divine Shield ring, later others); damaged health red, buffed stats green.
- [x] Hero: health, name "Player"/"Computer"; hero power button with cost and used state.
- [x] Mana bar: filled and empty crystals plus "current/max".
- [x] Sharp text on high-DPI screens (bitmap text for numbers).

### 3.5 Click input
- [x] Click a playable hand card → valid slots/targets highlight → click a slot or target to play.
- [x] Click a minion that can attack → valid defenders highlight → click to attack.
- [x] Click hero power → targets highlight → click target.
- [x] Highlights come **only** from `legalActions()`; the client never re-implements rules.
- [x] Right-click or Escape cancels a selection.

### 3.6 Screens
- [x] Mulligan screen: show starting cards, toggle cards to replace, confirm.
- [x] Game-over screen: result, "Play again", "Main menu".
- [x] Main menu "Play vs Computer" starts a local game.

### 3.7 Rendering after actions
- [x] After each action (yours or the bot's), re-render from the new view. No animation yet.
- [x] A short pause between bot actions so the player can follow (temporary until phase 4).

### 3.8 Dev tools (development builds only)
- [x] Event log panel listing event text.
- [x] Show the seed; "Copy game log" button (seed + decks + actions) to reproduce bugs.
- [x] Test hook for Playwright exposing legal actions and a way to submit actions; stripped from production builds.

### 3.9 Tests
- [x] Unit: LocalConnection never exposes full state; store updates on events.
- [x] Playwright: start game → mulligan → play to game over against the random bot using the test hook.
- [x] Hidden-info check: the opponent's hand card ids never appear in the client store or DOM.

## Gate

- [ ] A human finishes a full game against the random bot on desktop and on a phone in landscape.
- [ ] Playwright full-game test passes in CI.
- [x] Hidden-info check passes.
- [x] Phase summary written below.

## Out of scope

Animations, drag and drop, greedy bot, sounds, settings.

## Pitfalls

- Duplicating rules in the client (e.g. checking mana in UI code). Use legal actions only.
- Rendering from anything other than the player view.

## Phase summary

**Built:** `GameConnection` + `LocalConnection` (engine in the browser, full state in a private field), random bot in a Web Worker (protocol in `packages/ai`), Zustand store holding only the player view, legal actions and filtered events, click-to-play state machine driven only by legal actions (`src/input/selection.ts`), PixiJS board (`src/board/`) with hands, boards, heroes, hero power, mana, decks and End Turn, insertion slots and target highlights, hover lift for hand cards, mulligan and game-over overlays, dev panel (event log, seed, copy game log), Playwright hook available only in `--mode e2e` builds.

**Tests:** unit tests for the connection, session, selection, layout and keyword markup; Playwright: mulligan through the UI, full game against the random bot via the hook, hidden-info check, "Play again", and a real click on End Turn. Phone landscape (844×390) checked with a screenshot.

**Open:** a human play-test on a real phone; "CI green" needs a push (owner). Bitmap fonts are used for every number.

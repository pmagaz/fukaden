# Phase 3 — Basic board

**Status:** Not started · **Estimate:** 2 weeks · **Depends on:** Phase 2 gate · **Decisions needed:** none

## Goal

A human can play a full game against the random bot in the browser, with click controls and **no animations yet**. The board renders only from the player view.

## Prerequisites

- [ ] Phase 2 gate passed.

## Read first

`03-architecture.md` §1, §3, §6; `04-cards.md` §6; `05-animations.md` §3 (for layout expectations); `09-agent-playbook.md`.

## Steps

### 3.1 GameConnection and LocalConnection
- [ ] Define the `GameConnection` interface (`03-architecture.md` §6).
- [ ] `LocalConnection`: creates the game with a random seed, holds the full state privately, applies actions, and exposes only the local player's view, filtered events and legal actions.
- [ ] The opponent (random bot) runs in a **Web Worker** skeleton that receives only its own player view (protocol in `06-ai-opponent.md` §6).

### 3.2 Client store
- [ ] Holds: current player view, legal actions, selected card/attacker, UI flags, settings. Never the full game state.

### 3.3 Board layout
- [ ] Zones on the 16:9 design area: opponent hero + hero power + hand (card backs) + deck pile with count + mana; opponent board (7 slots); player board (7 slots); player hero + hero power + hand + deck pile with count + mana; End Turn button.
- [ ] Layout scales to fit the window; works on desktop and phone landscape.

### 3.4 Visual components (abstract)
- [ ] Card view per `04-cards.md` §6 (cost, name, type, text, attack/health). Keywords in bold.
- [ ] Minion token: attack, health, keyword indicators (Taunt border, Divine Shield ring, later others); damaged health red, buffed stats green.
- [ ] Hero: health, name "Player"/"Computer"; hero power button with cost and used state.
- [ ] Mana bar: filled and empty crystals plus "current/max".
- [ ] Sharp text on high-DPI screens (bitmap text for numbers).

### 3.5 Click input
- [ ] Click a playable hand card → valid slots/targets highlight → click a slot or target to play.
- [ ] Click a minion that can attack → valid defenders highlight → click to attack.
- [ ] Click hero power → targets highlight → click target.
- [ ] Highlights come **only** from `legalActions()`; the client never re-implements rules.
- [ ] Right-click or Escape cancels a selection.

### 3.6 Screens
- [ ] Mulligan screen: show starting cards, toggle cards to replace, confirm.
- [ ] Game-over screen: result, "Play again", "Main menu".
- [ ] Main menu "Play vs Computer" starts a local game.

### 3.7 Rendering after actions
- [ ] After each action (yours or the bot's), re-render from the new view. No animation yet.
- [ ] A short pause between bot actions so the player can follow (temporary until phase 4).

### 3.8 Dev tools (development builds only)
- [ ] Event log panel listing event text.
- [ ] Show the seed; "Copy game log" button (seed + decks + actions) to reproduce bugs.
- [ ] Test hook for Playwright exposing legal actions and a way to submit actions; stripped from production builds.

### 3.9 Tests
- [ ] Unit: LocalConnection never exposes full state; store updates on events.
- [ ] Playwright: start game → mulligan → play to game over against the random bot using the test hook.
- [ ] Hidden-info check: the opponent's hand card ids never appear in the client store or DOM.

## Gate

- [ ] A human finishes a full game against the random bot on desktop and on a phone in landscape.
- [ ] Playwright full-game test passes in CI.
- [ ] Hidden-info check passes.
- [ ] Phase summary written below.

## Out of scope

Animations, drag and drop, greedy bot, sounds, settings.

## Pitfalls

- Duplicating rules in the client (e.g. checking mana in UI code). Use legal actions only.
- Rendering from anything other than the player view.

## Phase summary

_(Fill in at the end.)_

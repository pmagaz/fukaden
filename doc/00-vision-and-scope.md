# 00 — Vision and scope

## Vision

A browser card battler that plays and feels like Hearthstone: mana curve, minions on a board, spells, keywords, and juicy animations (cards flying from the deck, slamming onto the board, lunging attacks, damage splashes, deaths). It runs in any modern browser with no install.

## Iterations

| Iteration | Goal | Server | Visual style |
| --- | --- | --- | --- |
| 1 | Player vs computer, full core mechanics | None (everything in the browser) | Abstract: cards show only attributes and text, no images |
| 2 | Player vs player online | Authoritative game server (stack **pending**, see `07-backend-decision.md`) | Same as iteration 1; art can be added later |

## In scope — iteration 1

- Core rules from `01-game-rules.md`: 30 HP heroes, 30-card decks, mana 1→10, mulligan, The Coin, 10-card hand, 7-minion board, fatigue, overdraw burn, turn-90 draw.
- Three classes — Ninja, Ronin, Archer — each with its own hero power, mechanics and cards (`13-classes.md`, phase 6b). A classless mode (neutral hero with Jab) stays for tests and practice.
- MVP keywords: Guard, Charge, Rush, Divine Shield, Battlecry, Deathrattle.
- Wave-2 keywords (phase 6): Windfury, Stealth, Lifesteal, Poisonous, Freeze, Silence, Spell Damage.
- 25 original cards + The Coin (`04-cards.md`), one starter deck used by both sides.
- Computer opponent: random (tests), greedy (Easy/Normal).
- Hearthstone-style animations (`05-animations.md`).
- Main menu, game screen, mulligan screen, game-over screen, settings (animation speed, reduced motion, sound).
- Local stats stored in the browser.

## Out of scope — iteration 1

- Server, accounts, online play.
- More than three classes, named heroes, weapons, hidden secrets (Ninja Traps are the only face-down cards), discover, overload, combo.
- Deck builder and card collection.
- Card art, 3D, Spine animations.
- Monetisation.

## In scope — iteration 2

- Server-authoritative matches between two players.
- Accounts, saved decks, matchmaking queue, match history, replays.
- Reconnection and turn timer.
- Deck builder screen.

## Success criteria

- Iteration 1: a new player can finish a full game against the computer with no rules bugs; animations make every game event readable; 60 fps on a mid-range laptop and phone.
- Iteration 2: two players in different browsers finish a match; neither can see the other's hand or cheat by editing the client.

## Legal guardrail

Copy mechanics, not expression. Never use Hearthstone or Blizzard names, card names, card text, art, sounds, logos or UI look. All card names and texts in `04-cards.md` are original.

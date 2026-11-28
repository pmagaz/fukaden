# Phase 6b — Classes

**Status:** Implemented; visual check, balance run and owner review open · **Estimate:** 3–4 weeks · **Depends on:** Phase 6 steps 6.1–6.4 (wave-2 keywords, cards, visuals, bot) · **Decisions needed:** owner answers to `13-classes.md` §13 (at least C-1 names and C-2 timing)

## Goal

Three playable classes — Ninja, Ronin, Archer — with their hero powers, class mechanics (Traps, Duel, Ranged/Reload, Volley), class cards, starter decks, animations and AI support, exactly as specified in `13-classes.md`. The classless mode keeps working for tests and replays.

## Prerequisites

- [x] Phase 6 steps 6.1–6.4 done (Stealth, Poisonous, Freeze, Silence in the engine).
- [ ] Owner has answered C-1 (names) and C-2 (timing) in `13-classes.md` §13. If not, **stop and ask**.

## Read first

`13-classes.md` (all), `01-game-rules.md` §4, §6, §8–§13, `03-architecture.md` §4, `04-cards.md` §1–§3, `05-animations.md`, `06-ai-opponent.md`, `09-agent-playbook.md`.

## Steps

### 6b.1 Rename Taunt → Guard
- [x] One change across docs, card data, engine (keyword id `taunt` → `guard`, error `MUST_ATTACK_TAUNT` → `MUST_ATTACK_GUARD`), client labels and AI. Card ids stay the same.
- [x] Update replay fixtures only if their hashes change because of the rename; note it in the commit.
- Skip this step if the owner rejects the name in C-1 (use the approved name instead).

### 6b.2 Docs first
- [x] Merge the rules from `13-classes.md` §2, §4 and the class mechanics into `01-game-rules.md` (new sections), the data model into `04-cards.md`, the events into `03-architecture.md` §4.4, the animations into `05-animations.md`, the AI notes into `06-ai-opponent.md`. Keep `13-classes.md` as the class overview.

### 6b.3 Class data model
- [x] `classes.json`; card field `class`; card type `trap`; new keyword ids; deck field `class`; validation per `13-classes.md` §11.1.
- Tests: class cards rejected in another class's deck; neutral cards accepted everywhere.

### 6b.4 Data-driven hero powers
- [x] Replace the Jab constants with hero power definitions (cost, targeting, effect or script). Jab becomes the classless power.
- Tests: existing replay fixtures still pass in classless mode.

### 6b.5 Durations and hero Stealth
- [x] "Until your next turn" expiry (`13-classes.md` §4.2); hero Stealth rules (§4.3).

### 6b.6 Hero powers
- [x] Vanish with the hero-not-twice-in-a-row rule (§5.1).
- [x] Katana Strike as a hero attack: strike-back, Guard, Stealth, Frozen hero, Traps (§6.1).
- [x] Long Shot (§7.1).

### 6b.7 Traps
- [x] Card type, attach, limits, hidden identity in player views and filtered events, trigger timing, reveal, removal on death/Silence (§5.2).
- [x] Caltrops, Feint, Shoulder Throw with their card rules (§5.3).

### 6b.8 Fight, Duel, Victory, Challenge
- [x] Fight rules (§4.4), Duel and Victory (§6.2), Challenge, Reversal, Swallow Cut, Slash (§6.3).

### 6b.9 Ranged, Reload, Volley
- [x] Ranged + Reload (§7.2), Volley (§7.3), Quick Draw, Arrow Rain, Piercing Shot, Pinning Arrow, Spotter (§7.4).

### 6b.10 Effect language and scripts
- [x] Additions in §11.2. Scripts only for Piercing Shot and Reversal.

### 6b.11 Class cards and starter decks
- [x] All class cards in `13-classes.md` §5.3, §6.3, §7.4; three starter decks (§9). One test per card.

### 6b.12 Interaction tests (minimum)
- [x] Caltrops vs an attacker with Divine Shield; Caltrops killing the attacker cancels the attack.
- [x] Feint with no other valid target (doesn't trigger, stays attached); Feint redirecting a Katana Strike.
- [x] Shoulder Throw with a full hand; returned minion loses buffs.
- [x] Trap host Silenced or killed → Trap destroyed, identity never sent to the opponent.
- [x] Max Traps per player; 1 Trap per character.
- [x] Duel vs Divine Shield and Poisonous; Duel with no enemy minions; Duel ignores Guard and Traps.
- [x] Katana Strike vs Guard, vs Stealth, with a Frozen hero; strike-back damage.
- [x] Vanish on the hero two turns in a row is illegal; Long Shot illegal vs a Stealth hero; Spotter removes Vanish Stealth.
- [x] Ranged: no strike-back; Reload skips exactly one owner turn; Reload + Freeze; Quick Draw.
- [x] Volley at the board edge (one neighbour) and with neighbours dying in the same death check.
- [x] Arrow Rain with fewer minions than arrows; with Spell Damage (+arrows).
- [x] Piercing Shot excess vs Divine Shield (no excess).
- [x] Reversal vs a Poisonous defender.

### 6b.13 Simulator and invariants
- [x] Simulator accepts classes; new invariants: Trap count ≤ limit, at most 1 Trap per character, no Ranged minion attacks while reloading, hero Vanish never on two consecutive own turns.
- [x] 10,000 random-bot games per class pairing: 0 crashes, 0 invariant failures.

### 6b.14 Client
- [x] Class selection screen; class hero labels; hero power buttons and targeting per class; Trap tokens (face-down for the opponent); reload indicator; Duel targeting flow (§11.7).

### 6b.15 Animations
- [x] Every row in `13-classes.md` §11.6; every new event has a builder (test enforced).
- [ ] (implemented, not yet checked on screen) Hit effects match the attack (§11.6 "Hit effects by attack type"): cut direction follows the swing, stars burst on impact, arrows arc and stick, poison drips, damage numbers appear on the impact frame.
- [x] Every class card and hero power has an `fx` style in data (test enforced); neutral cards default to `blunt` (minions) or `magic` (spells).
- [ ] Visual review with the owner: one short recording per hit style.

### 6b.16 AI
- [x] Changes in `13-classes.md` §11.8; bots never learn hidden Trap identities (test the worker input).

### 6b.17 Balance
- [ ] 9 pairings × 10,000 Normal-vs-Normal games; report against `13-classes.md` §12; propose changes to the owner; apply only approved ones.

### 6b.18 Play-test
- [ ] At least 5 people play each class at least once; fix blockers.

## Gate

- [x] All three classes playable end to end with their starter decks.
- [x] All interaction tests (6b.12) pass; simulation clean for all pairings.
- [x] Classless mode and existing replay fixtures still pass.
- [x] Trap identity never reaches the opponent (view, events, AI worker).
- [ ] Hit effects reviewed by the owner and aligned with each attack type.
- [ ] Balance report reviewed by the owner.
- [x] Docs merged (6b.2) and `13-classes.md` §13 questions answered or recorded.
- [x] Phase summary written below.

## Out of scope

Deck builder (iteration 2), more classes, card art, class-specific hero health (unless C-3 says otherwise).

## Pitfalls

- Letting Duel count as an attack (it must not trigger Traps or use attacks).
- Sending a Trap's card id to the opponent in any view, event or AI message.
- Arrow Rain choosing all targets up front (each arrow picks among living minions).
- Breaking classless replays when making hero powers data-driven.

## Phase summary

The three classes are implemented: rules, 33 class cards, hero powers, starter decks, class screen, hit effects, sounds and AI. Classless mode and the existing replay fixtures still pass.

**Checked:** every class card has a test, plus the 6b.12 interactions. 90,000 random-bot games (10,000 per pairing) had 0 crashes and 0 invariant failures. End-to-end games pass for all classes. A test plays whole games and checks that no hidden Trap reaches the opponent's view, events or the bot's input.

**Open**
- Names (C-1) are approved; the other §13 answers are the proposed ones.
- Balance (6b.17): a first pass of owner-approved changes was applied; results in `13-classes.md` §12. The full 10,000-game run per pairing is open: `pnpm simulate --games 10000 --classes all --bots normal,normal`.
- Visual check: the class screen and the Ninja board were checked on desktop. Trap tokens, the Duel drop, the hit effects and the compact phone layout were not.
- 6b.15 owner recordings and 6b.18 play-test.
- Owner review (2026-11-29): Trap token is a shuriken, Challenge forces an enemy to attack its challenger instead of fighting, Divine Shield is now Omamori. The balance numbers in `13-classes.md` §12 predate the new Challenge.
- Rule details to confirm: `01-game-rules.md` §14, Q-11 to Q-15.

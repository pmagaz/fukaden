# 01 — Game rules (source of truth)

The rules engine must implement exactly these rules. If a situation is not covered here, **do not invent a rule**: add it to "Open questions" at the end and ask.

Values marked *(tunable)* may change after play-testing; keep them in one constants module.

## 1. Constants

| Name | Value |
| --- | --- |
| Players | 2 |
| Hero starting and max health | 30 |
| Deck size | 30 cards |
| Max copies of one card per deck | 2 |
| Starting hand, first player | 3 cards |
| Starting hand, second player | 4 cards (+ The Coin after mulligan) |
| Max spirit | 10 |
| Max hand size | 10 |
| Max minions per side | 7 |
| Hero power cost | 2 (Vanish: 1) *(tunable)* |
| Hero power uses per turn | 1 |
| Max active Traps per player | 3 *(tunable)* |
| Max Traps per character | 1 |
| Time per turn | 60 seconds; then the turn ends by itself. The clock stands still during animations *(tunable)* |
| Draw game | At the start of turn 90 |

## 2. Entities

- Every card in the game is an **entity** with a unique, increasing id (`uid`) assigned at game creation, in a fixed order (player 1's deck, then player 2's deck, then generated cards in creation order).
- Heroes are entities too (health, max health, attack 0 in iteration 1).
- Each entity has an owner, a zone and **tags** (keywords and status flags).
- Zones: `deck`, `hand`, `board`, `trap` (attached Traps), `graveyard`. A card is in exactly one zone.
- "Play order" means the order in which entities entered the board (track an increasing `playOrder` counter). Ties never happen.

## 3. Game setup

1. Create both heroes with 30 health.
2. Create the 30 card entities for each player from their deck list; shuffle each deck with the game's seeded random generator.
3. Pick the first player with the seeded random generator.
4. First player draws 3 cards; second player draws 4.
5. **Mulligan.** Each player chooses any subset of their starting cards to replace. For each player: set the chosen cards aside, draw the same number of new cards, then shuffle the set-aside cards back into the deck. (Replaced cards can never come straight back.)
6. Both mulligans are submitted independently; the game starts when both are in. The computer player uses the rule in `06-ai-opponent.md`.
7. Add **The Coin** to the second player's hand.
8. Start turn 1 for the first player.

## 4. Turn structure

### 4.1 Start of turn (active player)

In this order:
0. Effects that last "until your next turn" expire for this player (temporary keywords).
1. Turn number += 1. If the new turn number is 90, the game ends in a **draw**.
2. Max spirit += 1 (cap 10). Current spirit = max spirit.
3. Every friendly minion on the board: `attacksThisTurn = 0`, `summoningSick = false`.
4. Hero power becomes available again.
5. Resolve "start of your turn" triggers (friendly minions, in play order). Run the death check.
6. **Draw 1 card** (see 4.4). Run the death check.
7. Remember which friendly characters are paralyzed right now (`frozenAtTurnStart`), for recovery in 4.3, and which friendly minions are reloading (`reloadingAtTurnStart`).

### 4.2 Main phase

The active player may take any of these actions, in any order, any number of times while legal:
- Play a card from hand (section 5).
- Attack with a character (section 6).
- Use the hero power (section 7).
- End the turn.
- Concede (the opponent wins immediately).

After every action: run the death check (section 9), then check for game over.

### 4.3 End of turn

1. Resolve "end of your turn" triggers (friendly minions, in play order). Run the death check.
2. Recovery: friendly characters that are paralyzed **and** were paralyzed at the start of this turn recover. Friendly minions that were already reloading when this turn started finish reloading.
3. "This turn" effects (Reversal) expire. Unused temporary spirit is lost.
4. The other player becomes active; go to 4.1.

### 4.4 Drawing a card

- Deck empty → **fatigue**: the player's fatigue counter += 1, their hero takes damage equal to the counter (1, then 2, then 3 …). No card is drawn.
- Hand has 10 cards → the drawn card is **burned**: revealed to both players and moved to the graveyard. Its effects do not trigger.
- Otherwise the card moves to the hand.
- Card effects that draw several cards draw them one at a time, applying these rules to each.

## 5. Playing a card

### 5.1 Legality

A card can be played when all are true:
- It is the player's turn and the card is in their hand.
- Its cost ≤ current spirit.
- Minion: the player has fewer than 7 minions on the board.
- Spell that **requires** a target: at least one valid target exists, and a valid target is chosen.
- Minion with a targeted Kiai: if at least one valid target exists, a target must be chosen; if none exists, the minion can be played without a target and the Kiai does nothing.
- Minion with **Duel**: an enemy minion *may* be chosen; playing it without a Duel is always legal.
- Spell with two targets (Challenge): both must be chosen and valid.
- **Trap**: a friendly character without a Trap is chosen, and the player has fewer than 3 active Traps.

### 5.2 Resolution — minion

1. Pay spirit. Remove the card from hand.
2. Put it on the board at the chosen position (0 = leftmost; positions of minions to its right shift by one). Set `summoningSick = true` unless it has Charge or Rush.
3. Resolve its Kiai or Duel (section 15.3), if any, with the chosen target.
4. Death check.

### 5.3 Resolution — spell

1. Pay spirit. Remove the card from hand.
2. Resolve the spell's effects in the order written, with the chosen target.
3. Move the spell to the graveyard.
4. Death check.

### 5.4 Resolution — Trap

Pay spirit, remove the card from hand, attach it face-down to the chosen character (section 15.2). It is not a spell.

### 5.5 The Coin

0-cost spell: "Gain 1 Spirit this turn only." Current spirit += 1, capped at 10. It does not change max spirit.

## 6. Attacking

### 6.1 Legal attacker

A friendly character with attack > 0 that:
- is not paralyzed;
- is not reloading (section 15.4);
- has `attacksThisTurn < allowedAttacks` (1, or 2 with Twin Strike);
- is not summoning sick, **unless** it has Charge (may attack anything) or Rush (may attack minions only on the turn it was played).

Heroes have 0 attack, so heroes do not attack, except through Katana Strike (section 7).

### 6.2 Legal defender

- Any enemy minion or the enemy hero, except:
  - If the enemy has at least one minion with **Guard** that is not stealthed, the defender must be one of those Guard minions.
  - Stealthed enemy characters cannot be attacked.
  - Rush (on its first turn, without Charge) cannot attack heroes.

### 6.3 Resolution

1. `attacksThisTurn += 1`. The attacker loses Stealth. A Ranged attacker starts reloading.
2. If the defender has an enemy Trap whose condition is met, it triggers (section 15.2). It may cancel the attack or change the defender.
3. Damage is dealt at the same time: attacker deals its attack to the defender; defender deals its attack to the attacker (heroes deal 0; nothing strikes back against Ranged). A Volley attacker that attacks a minion also damages the minions next to it.
4. Apply damage rules (section 8) to all, including Omamori, Poisonous and Lifesteal.
5. Death check, then game over check.

## 7. Hero power

- Cost 2 spirit (Vanish: 1) *(tunable)*, once per turn.
- Classless power, **Jab**: "Deal 1 damage to any character." Requires a target. It is not a spell (Spell Damage does not apply).
- Hero powers are data (id, cost, targeting, effects). Each class has its own:
  - **Vanish** (Ninja): give a friendly minion or your hero Stealth until your next turn. Your hero can't be chosen on two of your turns in a row.
  - **Katana Strike** (Ronin): the hero attacks an enemy for 1 damage (minion) or 2 (hero). It is an attack: Guard and Stealth apply, Traps trigger, a struck minion that survives deals its attack to the Ronin hero (one that dies does not), and a frozen hero can't use it.
  - **Long Shot** (Archer): 2 damage to the enemy hero. Not an attack. Can't be used while the enemy hero has Stealth.

## 8. Damage and healing

- **Damage instance:** a source deals N damage to a target.
  - If N ≤ 0, nothing happens.
  - Target has **Omamori** → the Omamori breaks, the target takes 0 damage, and the instance counts as no damage (no Poisonous, no Lifesteal).
  - Otherwise health −= N.
  - Source has **Poisonous** and the target is a minion that took > 0 damage → the target is destroyed (marked to die).
  - Source has **Lifesteal** → the source's hero is healed by the damage actually dealt.
- **Area damage** (e.g. "all enemy minions"): build the target list first (left to right), deal all damage, then run one death check.
- **Healing:** health += N, never above max health. Healing a full-health character does nothing.
- **Destroy:** marks the minion to die; Omamori does not stop it.
- A minion is dead when health ≤ 0 or it is marked to die. A hero is dead when health ≤ 0.

## 9. Death check (resolution order)

Repeat until nothing new dies:
1. Collect all dead minions, sorted by play order.
2. Remove them all from the board at once (to the graveyard). Remember each one's last board position.
3. Resolve their Last Breaths in the same play order. A Last Breath that summons puts the minion where the dead minion stood (or as far right as possible if positions shifted). If the board is full, the summon fails silently.
4. Go back to 1.

Then the **game over check**:
- Both heroes at 0 or less → draw.
- One hero at 0 or less → that player loses.

## 10. Keywords

| Keyword | Rule |
| --- | --- |
| Guard | Enemies must attack a non-stealthed Guard minion if one exists (section 6.2). |
| Charge | Can attack the turn it is played, any target. |
| Rush | Can attack the turn it is played, minions only. From the next turn it attacks normally. |
| Trap *(Ninja)* | Card type; see section 15.2. |
| Duel, Victory *(Ronin)* | See section 15.3. |
| Ranged, Volley *(Archer)* | See section 15.4. |
| Omamori | Absorbs the next damage instance completely, then breaks (section 8). A charm from a shrine; called Divine Shield before. |
| Kiai | Effect resolves when the card is **played from hand** only. Summoned by other effects → no Kiai. |
| Last Breath | Effect resolves when the minion dies (section 9). Removed by Silence. |
| Twin Strike *(wave 2)* | Can attack twice per turn. |
| Stealth *(wave 2)* | Cannot be attacked or targeted by enemy spells, Kiai or hero powers. Lost when it attacks. Area effects still hit it. |
| Lifesteal *(wave 2)* | Damage this deals heals its hero by the same amount. |
| Poisonous *(wave 2)* | Destroys any minion it damages (not through Omamori). |
| Paralyze *(wave 2; `freeze` and `frozen` in the code)* | A paralyzed character cannot attack. It recovers at the end of its controller's turn if it was already paralyzed when that turn started (section 4.3). |
| Silence *(wave 2)* | Removes all keywords, triggered effects and stat changes from a minion. Max health returns to the card's base value; current health = min(current, new max). Does not undo damage. |
| Spell Damage +N *(wave 2)* | Your spells deal N extra damage per damage instance while this minion is on your board. Several sources add up. Hero power is not a spell. |

## 11. Targeting

- "Any character" = any minion or hero on either side.
- Enemy characters with Stealth (minions or the hero) are never valid targets for the opponent's spells, Kiai or hero power.
- A target chosen for a card must still be valid at resolution; if it died earlier in the same resolution, that effect fizzles.

## 12. Randomness

- All randomness (shuffles, first player, "random enemy" effects) uses the game's **seeded** random generator stored in the game state.
- The same seed + the same action list must always produce the same game.

## 13. Hidden information

| Information | Owner sees | Opponent sees |
| --- | --- | --- |
| Cards in hand | Yes | Only the count |
| Deck order and contents | No (only the count) | Only the count |
| Card drawn | Which card | "A card was drawn" |
| Burned card | Yes | Yes |
| Mulligan choices | Yes | Only how many were replaced |
| Attached Trap | Which Trap, on whom | Only that the character has a Trap, until it triggers. A Trap destroyed without triggering stays hidden, also in the graveyard |
| Trap added to the hand by Trap Master | Which card | "A card was added" |
| Board, health, spirit, graveyard | Yes | Yes |

The computer opponent sees only its own player view (see `06-ai-opponent.md`).

## 14. Open questions

Add new questions here instead of guessing. Format: `- [ ] Q-n: question — raised by, date`.

- [ ] Q-1: Should The Coin be able to raise current spirit above 10? (Current rule: capped at 10.)
- [x] Q-2: Turn timer length for iteration 2. — 60 seconds (30 until 2026-11-30), also in iteration 1 (owner, 2026-11-30).
- [ ] Q-3: Uid order for heroes is not specified. Implemented: heroes are uids 0 and 1, then seat 0's deck, then seat 1's deck. Each deck list is shuffled *before* uids are assigned, otherwise a uid would reveal which card it is (§13). Confirm. — phase 2, 2026-11-28
- [ ] Q-4: Martyr says "Summon a 1/1 Recruit", but Recruit is 1/2 in `04-cards.md`. Implemented: summons the existing `recruit` card (1/2). Should the text change, the summon be a separate 1/1 token, or Recruit become 1/1? — phase 2, 2026-11-28
- [ ] Q-5: Who may concede and when? Implemented: either player, at any time before the game is over (including the mulligan). — phase 2, 2026-11-28
- [ ] Q-6: Does Silence remove Paralyze? Implemented: no (Paralyze is a status, not a keyword). — phase 2, 2026-11-28
- [ ] Q-7: If the game ends during an action (e.g. an end-of-turn trigger kills a hero), does resolution stop? Implemented: yes, nothing more resolves after the game over check fails. At turn 90 the game ends before `TurnStarted` is sent. — phase 2, 2026-11-28
- [ ] Q-8: Where do mulligan replacements go in the hand? Implemented: each takes the slot of the card it replaced. — phase 2, 2026-11-28
- [ ] Q-9: Can a targeted Kiai target the minion itself? Implemented: no, the target is chosen while the minion is still in hand. — phase 2, 2026-11-28
- [x] Q-10: Trap costs revealed which Trap was played. Resolved: all Traps cost 2 (2026-11-28).
- [ ] Q-11: A card added to a full hand (Ninja Star, Trap Master): implemented as lost, without a reveal. — phase 6b, 2026-11-28
- [ ] Q-12: Silence on a reloading minion: implemented as ending Reload. — phase 6b, 2026-11-28
- [ ] Q-13: Reversal also stops Caltrops damage (the minion is attacking). — phase 6b, 2026-11-28
- [ ] Q-14: A minion returned to a full hand is destroyed: implemented with its Last Breath. — phase 6b, 2026-11-28
- [ ] Q-15: An effect on a chosen minion that is already dying: implemented as fizzling (§11). — phase 6b, 2026-11-28

## 15. Classes

Overview, cards and decks: `13-classes.md`.

### 15.1 Class basics

- Each player has a class (Ninja, Ronin, Archer) or none. **Classless mode** uses Jab and the neutral starter deck.
- A class deck may hold cards of its own class and neutral minions. Neutral spells are only legal in classless decks; every other spell belongs to exactly one class.
- **Fight:** two minions deal their attack to each other at the same time. It is not an attack: it ignores Guard, uses no attacks, does not remove Stealth and does not trigger Traps. Stealthed enemy minions can't be chosen.

### 15.2 Traps

- Triggers only on the opponent's turn, when an enemy attacks the host (Shoulder Throw: only minion attacks). Katana Strike counts; fights, spells and Long Shot do not.
- The Trap is revealed and resolves before combat damage, then goes to the graveyard. Spell Damage does not apply.
- If the host dies, leaves the board or is Silenced, the Trap is destroyed unrevealed.
- **Caltrops:** 4 damage to the attacker; if it dies the attack is cancelled.
- **Feint:** the attack goes to another random character on the attacker's side (never the attacker, never a Stealth character). With no valid target it does not trigger and stays attached. A redirected Katana Strike deals 1 to a minion.
- **Shoulder Throw:** the attack is cancelled and the attacker returns to its owner's hand at base values; with a full hand it is destroyed.

### 15.3 Duel and Victory

- When a Duel minion is played from hand, the player may choose an enemy minion; they fight.
- **Challenge:** a friendly minion gets +1/+2 and challenges an enemy minion. Until the challenging player's next turn, that minion can only attack its challenger, even past Guard. It may also not attack at all; it can't attack while the challenger has Stealth. The challenge ends early if either minion leaves the board or the challenged minion is Silenced. It deals no damage by itself and is not a fight.
- **Victory** resolves right after the fight if the chosen minion died and this minion survived.

### 15.4 Ranged, Reload, Volley

- **Ranged:** the defender does not strike back. After attacking, the minion reloads: it can't attack during its owner's next turn.
- **Volley:** when it attacks a minion, the minions next to the defender take the same damage (targets collected first, one death check).
- **Arrow Rain:** each arrow picks a random living enemy minion; Spell Damage adds arrows.
- **Piercing Shot:** damage beyond the minion's health hits the enemy hero; Omamori stops it all.
- **Reversal:** +2 attack this turn and no damage while attacking (so no Poisonous either).

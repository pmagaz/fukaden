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
| Max mana crystals | 10 |
| Max hand size | 10 |
| Max minions per side | 7 |
| Hero power cost | 2 *(tunable)* |
| Hero power uses per turn | 1 |
| Draw game | At the start of turn 90 |

## 2. Entities

- Every card in the game is an **entity** with a unique, increasing id (`uid`) assigned at game creation, in a fixed order (player 1's deck, then player 2's deck, then generated cards in creation order).
- Heroes are entities too (health, max health, attack 0 in iteration 1).
- Each entity has an owner, a zone and **tags** (keywords and status flags).
- Zones: `deck`, `hand`, `board`, `graveyard`. A card is in exactly one zone.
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
1. Turn number += 1. If the new turn number is 90, the game ends in a **draw**.
2. Max mana += 1 (cap 10). Current mana = max mana.
3. Every friendly minion on the board: `attacksThisTurn = 0`, `summoningSick = false`.
4. Hero power becomes available again.
5. Resolve "start of your turn" triggers (friendly minions, in play order). Run the death check.
6. **Draw 1 card** (see 4.4). Run the death check.
7. Remember which friendly characters are frozen right now (`frozenAtTurnStart`), for thawing in 4.3.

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
2. Thaw: friendly characters that are frozen **and** were frozen at the start of this turn become unfrozen.
3. Unused temporary mana is lost.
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
- Its cost ≤ current mana.
- Minion: the player has fewer than 7 minions on the board.
- Spell that **requires** a target: at least one valid target exists, and a valid target is chosen.
- Minion with a targeted Battlecry: if at least one valid target exists, a target must be chosen; if none exists, the minion can be played without a target and the Battlecry does nothing.

### 5.2 Resolution — minion

1. Pay mana. Remove the card from hand.
2. Put it on the board at the chosen position (0 = leftmost; positions of minions to its right shift by one). Set `summoningSick = true` unless it has Charge or Rush.
3. Resolve its Battlecry, if any, with the chosen target.
4. Death check.

### 5.3 Resolution — spell

1. Pay mana. Remove the card from hand.
2. Resolve the spell's effects in the order written, with the chosen target.
3. Move the spell to the graveyard.
4. Death check.

### 5.4 The Coin

0-cost spell: "Gain 1 Mana Crystal this turn only." Current mana += 1, capped at 10. It does not change max mana.

## 6. Attacking

### 6.1 Legal attacker

A friendly character with attack > 0 that:
- is not frozen;
- has `attacksThisTurn < allowedAttacks` (1, or 2 with Windfury);
- is not summoning sick, **unless** it has Charge (may attack anything) or Rush (may attack minions only on the turn it was played).

Heroes have 0 attack in iteration 1, so heroes do not attack.

### 6.2 Legal defender

- Any enemy minion or the enemy hero, except:
  - If the enemy has at least one minion with **Taunt** that is not stealthed, the defender must be one of those Taunt minions.
  - Stealthed enemy minions cannot be attacked.
  - Rush (on its first turn, without Charge) cannot attack heroes.

### 6.3 Resolution

1. `attacksThisTurn += 1`. The attacker loses Stealth.
2. Damage is dealt at the same time: attacker deals its attack to the defender; defender deals its attack to the attacker (heroes deal 0).
3. Apply damage rules (section 8) to both, including Divine Shield, Poisonous and Lifesteal.
4. Death check, then game over check.

## 7. Hero power

- Cost 2 mana *(tunable)*, once per turn.
- Iteration 1 power, **Jab**: "Deal 1 damage to any character." Requires a target. It is not a spell (Spell Damage does not apply).
- **Classes (phase 6b):** each class has its own hero power (Vanish, Katana Strike, Long Shot) and Jab stays for classless mode. Spec: `13-classes.md`; its rules are merged into this file in phase 6b step 6b.2.

## 8. Damage and healing

- **Damage instance:** a source deals N damage to a target.
  - If N ≤ 0, nothing happens.
  - Target has **Divine Shield** → the shield is removed, the target takes 0 damage, and the instance counts as no damage (no Poisonous, no Lifesteal).
  - Otherwise health −= N.
  - Source has **Poisonous** and the target is a minion that took > 0 damage → the target is destroyed (marked to die).
  - Source has **Lifesteal** → the source's hero is healed by the damage actually dealt.
- **Area damage** (e.g. "all enemy minions"): build the target list first (left to right), deal all damage, then run one death check.
- **Healing:** health += N, never above max health. Healing a full-health character does nothing.
- **Destroy:** marks the minion to die; Divine Shield does not stop it.
- A minion is dead when health ≤ 0 or it is marked to die. A hero is dead when health ≤ 0.

## 9. Death check (resolution order)

Repeat until nothing new dies:
1. Collect all dead minions, sorted by play order.
2. Remove them all from the board at once (to the graveyard). Remember each one's last board position.
3. Resolve their Deathrattles in the same play order. A Deathrattle that summons puts the minion where the dead minion stood (or as far right as possible if positions shifted). If the board is full, the summon fails silently.
4. Go back to 1.

Then the **game over check**:
- Both heroes at 0 or less → draw.
- One hero at 0 or less → that player loses.

## 10. Keywords

| Keyword | Rule |
| --- | --- |
| Taunt | Enemies must attack a non-stealthed Taunt minion if one exists (section 6.2). |
| Charge | Can attack the turn it is played, any target. |
| Rush | Can attack the turn it is played, minions only. From the next turn it attacks normally. |
| Divine Shield | Absorbs the next damage instance completely, then is removed (section 8). |
| Battlecry | Effect resolves when the card is **played from hand** only. Summoned by other effects → no Battlecry. |
| Deathrattle | Effect resolves when the minion dies (section 9). Removed by Silence. |
| Windfury *(wave 2)* | Can attack twice per turn. |
| Stealth *(wave 2)* | Cannot be attacked or targeted by enemy spells, Battlecries or hero powers. Lost when it attacks. Area effects still hit it. |
| Lifesteal *(wave 2)* | Damage this deals heals its hero by the same amount. |
| Poisonous *(wave 2)* | Destroys any minion it damages (not through Divine Shield). |
| Freeze *(wave 2)* | A frozen character cannot attack. It thaws at the end of its controller's turn if it was already frozen when that turn started (section 4.3). |
| Silence *(wave 2)* | Removes all keywords, triggered effects and stat changes from a minion. Max health returns to the card's base value; current health = min(current, new max). Does not undo damage. |
| Spell Damage +N *(wave 2)* | Your spells deal N extra damage per damage instance while this minion is on your board. Several sources add up. Hero power is not a spell. |

## 11. Targeting

- "Any character" = any minion or hero on either side.
- Enemy Stealth minions are never valid targets for the opponent's spells, Battlecries or hero power.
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
| Board, health, mana, graveyard | Yes | Yes |

The computer opponent sees only its own player view (see `06-ai-opponent.md`).

## 14. Open questions

Add new questions here instead of guessing. Format: `- [ ] Q-n: question — raised by, date`.

- [ ] Q-1: Should The Coin be able to raise current mana above 10? (Current rule: capped at 10.)
- [ ] Q-2: Turn timer length for iteration 2 (not needed in iteration 1).
- [ ] Q-3: Uid order for heroes is not specified. Implemented: heroes are uids 0 and 1, then seat 0's deck, then seat 1's deck. Each deck list is shuffled *before* uids are assigned, otherwise a uid would reveal which card it is (§13). Confirm. — phase 2, 2026-11-28
- [ ] Q-4: Martyr says "Summon a 1/1 Recruit", but Recruit is 1/2 in `04-cards.md`. Implemented: summons the existing `recruit` card (1/2). Should the text change, the summon be a separate 1/1 token, or Recruit become 1/1? — phase 2, 2026-11-28
- [ ] Q-5: Who may concede and when? Implemented: either player, at any time before the game is over (including the mulligan). — phase 2, 2026-11-28
- [ ] Q-6: Does Silence remove Freeze? Implemented: no (Freeze is a status, not a keyword). — phase 2, 2026-11-28
- [ ] Q-7: If the game ends during an action (e.g. an end-of-turn trigger kills a hero), does resolution stop? Implemented: yes, nothing more resolves after the game over check fails. At turn 90 the game ends before `TurnStarted` is sent. — phase 2, 2026-11-28
- [ ] Q-8: Where do mulligan replacements go in the hand? Implemented: each takes the slot of the card it replaced. — phase 2, 2026-11-28
- [ ] Q-9: Can a targeted Battlecry target the minion itself? Implemented: no, the target is chosen while the minion is still in hand. — phase 2, 2026-11-28

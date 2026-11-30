# 13 — Classes

**Status:** Implemented in phase 6b, pending owner approval · Spec v1 (2026-11-28) — requested by the owner. Names approved (§13 C-1). Build guide: `phases/phase-06b-classes.md`.

Three classes — **Ninja**, **Ronin**, **Archer** — each with its own hero power, class mechanics and class cards. Neutral (generic) cards from `04-cards.md` stay available to every class.

## 1. At a glance

| | Ninja | Ronin | Archer |
| --- | --- | --- | --- |
| Play style | Stealth, fast attacks, traps | Strong katana attacks, duels | Long-distance attacks, hits several minions |
| Minion stats | Low attack, low health, cheap | High attack, medium health | Low–medium attack, medium health, slow |
| Hero power | **Vanish** (1 spirit): Stealth to a friendly minion or your hero | **Katana Strike** (2): 1 damage to a minion or 2 to the hero; a minion that survives strikes back | **Long Shot** (2): 2 damage to the enemy hero only |
| Class-only mechanics | **Traps** | **Duel** (+ Victory) | **Ranged** (+ Reload), **Volley** |
| Keywords with more presence | Stealth, Rush, Guard, Poisonous | Rush, Guard | — (no Rush, no Guard in class cards) |
| Strong against | Ronin (traps punish big attacks) | Archer (kills fragile archers fast) | Ninja (Spotter removes Stealth; steady face damage) |

Summary: Ninja hides and punishes, Ronin hits hard and duels, Archer shoots from a distance and hits many targets.

## 2. How classes work

- Before a game, each player picks a class. The computer's class is random (or chosen in the menu; see §13).
- The hero is named after the class (Ninja, Ronin, Archer), has 30 health like today, and uses its class hero power.
- A deck holds 30 cards: cards of its own class plus neutral minions. Max 2 copies of a card. A class card can never be in another class's deck.
- **Spells are class-only** (owner decision, 2026-11-28): every spell in a class deck belongs to that class, and no spell is shared by two classes. Neutral spells (Bolt, Barrage …) exist only in classless mode. The Coin is not part of a deck.
- Every class has a starter deck (§9). Both players use their class starter deck in iteration 1.
- All other rules in `01-game-rules.md` are unchanged.
- A **classless mode** (neutral hero with Jab, the current starter deck) stays available for tests, replay fixtures and practice.

## 3. Keyword presence by class

| Keyword | Ninja | Ronin | Archer | Neutral |
| --- | --- | --- | --- | --- |
| Rush | Some | Many | None | Some |
| Guard (was Taunt) | Some | Many | None | Some |
| Stealth | Many | None | None | Rare |
| Poisonous | Some | None | None | Rare |
| Trap | **Only Ninja** | — | — | — |
| Duel | — | **Only Ronin** | — | — |
| Ranged, Volley | — | — | **Only Archer** | — |
| Charge | None | Rare | None | Some |

## 4. New and changed rules (all classes)

### 4.1 Guard — new name for Taunt

Same rule as Taunt today: enemies must attack a non-stealthed Guard minion if one exists. Only the name changes (keyword id `guard`). Alternatives if the owner prefers: *Bodyguard*, *Vanguard*. The rename is step 1 of the phase guide and covers docs, card data, engine, client and AI together.

### 4.2 "Until your next turn"

Some effects last until the start of their owner's next turn. They expire at step 1 of that player's start of turn (`01-game-rules.md` §4.1), before spirit and draw.

### 4.3 Hero Stealth

A hero can now have Stealth (from Vanish or Smoke Bomb). While it does:
- enemy minions can't attack it, and Katana Strike can't target it;
- enemy spells, Kiai and hero powers can't target it (Long Shot can't be used);
- area effects and random effects can still hit it.

### 4.4 Fight

Used by Duel. Two minions **fight**: each deals damage equal to its Attack to the other at the same time. Normal damage rules apply (Omamori, Poisonous, Lifesteal). A fight is **not an attack**: it ignores Guard, does not use attacks this turn, does not remove Stealth, and does not trigger Traps. Stealthed enemy minions can't be chosen.

## 5. Ninja

Hides, strikes first, and turns enemy attacks against them.

### 5.1 Hero power — Vanish (1 spirit)

"Give a friendly minion or your hero Stealth until your next turn."
- Your hero can't be chosen two turns in a row *(tunable; anti-stall rule)*. A minion can be chosen every turn.
- A minion that attacks loses this Stealth as normal.

### 5.2 Traps (Ninja only)

A **Trap** is a new card type, played on one of your characters (your hero or a friendly minion).

| Rule | Detail |
| --- | --- |
| Playing | Pay its cost, choose a friendly character that has no Trap. The Trap is attached face-down. |
| Hidden | You see which Trap it is. The opponent only sees that the character has a Trap. |
| Limits | 1 Trap per character; max **3** active Traps per player *(tunable)*. |
| When it triggers | Only during the opponent's turn, when its condition happens (e.g. an enemy attacks the trapped character). |
| Resolution | The Trap is revealed to both players, its effect resolves **before** combat damage, then it goes to the graveyard. |
| Removal | If the host leaves the board or is Silenced, the Trap is destroyed without being revealed. |
| Not a spell | Spell Damage does not apply to Trap damage. |
| What counts as an attack | Minion attacks and Katana Strike. Fights (Duel), spells and Long Shot do **not** trigger Traps. |

### 5.3 Ninja cards

| id | Name | Cost | Type | Atk/HP | Keywords | Text |
| --- | --- | --- | --- | --- | --- | --- |
| shadow_initiate | Shadow Initiate | 1 | Minion | 2/1 | Stealth | Stealth |
| kunai_runner | Kunai Runner | 2 | Minion | 3/2 | Rush | Rush. Last Breath: Add a Ninja Star to your hand. |
| smoke_sentinel | Smoke Sentinel | 2 | Minion | 2/3 | Guard | Guard. Last Breath: Give a random friendly minion Stealth until your next turn. |
| venomblade | Venomblade | 3 | Minion | 2/3 | Stealth, Poisonous | Stealth. Poisonous |
| trap_master | Trap Master | 3 | Minion | 3/4 | — | Kiai: Add a random Ninja Trap to your hand. |
| shinobi_elite | Shinobi Elite | 5 | Minion | 5/5 | Rush | Rush. Kiai: Give your other minions Stealth until your next turn. |
| ninja_star | Ninja Star | 1 | Spell | — | — | Deal 1 damage to two different random enemy characters. |
| smoke_bomb | Smoke Bomb | 2 | Spell | — | — | Give your hero and your minions Stealth until your next turn. |
| venom_coat | Venom Coat | 1 | Spell | — | — | Give a friendly minion +1 Attack and Poisonous. |
| caltrops | Caltrops | 2 | Trap | — | — | When an enemy attacks this character, deal 4 damage to the attacker first. If it dies, the attack is cancelled. |
| feint | Feint | 2 | Trap | — | — | When an enemy attacks this character, the attack hits another random enemy character instead. |
| shoulder_throw | Shoulder Throw | 2 | Trap | — | — | When an enemy minion attacks this character, cancel the attack and return the attacker to its owner's hand. |

Card rules:
- **Feint:** the new target is chosen at random among the attacker's side (minions and hero), never the attacker itself and never a Stealth character. The attacker and the new target fight as in a normal attack (the attacker still uses its attack). If there is no valid new target, Feint does not trigger and stays attached. A redirected Katana Strike deals 1 damage if the new target is a minion.
- **Shoulder Throw:** the returned minion loses all damage, buffs and status. If its owner's hand is full, it is destroyed instead. The attack counts as used.
- **Caltrops:** if the attacker survives, the attack continues normally. Omamori on the attacker absorbs the 4 damage.

## 6. Ronin

Hits hard, fights face to face, and wins duels.

### 6.1 Hero power — Katana Strike (2 spirit)

"Your hero strikes: deal 1 damage to an enemy minion, or 2 damage to the enemy hero. A minion that survives strikes back."

Katana Strike is an **attack by the hero**.
- A struck minion that survives deals damage equal to its Attack to the Ronin hero. One that dies does not: killing a 3/1 is free (owner, 2026-11-29; before, it cost 3 health).
- Guard applies: if the enemy has a Guard minion, the strike must target a Guard minion. It can't target Stealth characters.
- It triggers enemy Traps, and a Paralyzed hero can't use it.
- Damage rules apply (Omamori absorbs it). Spell Damage does not apply.

Alternatives considered and not chosen: "can't reduce a minion below 1 health" (makes the power weak and confusing), "only damaged minions", "2-turn cooldown".

### 6.2 Duel (Ronin only) and Victory

- **Duel:** "When you play this minion from your hand, you may choose an enemy minion. They fight (§4.4)." It works like a targeted Kiai: if no valid enemy minion exists, the minion is played and nothing happens.
- **Victory: <effect>:** resolves right after the fight if the chosen enemy minion died and this minion survived.
- Duel ignores Guard and does not trigger Traps. This is the Ronin's answer to Ninja defences.

### 6.3 Ronin cards

| id | Name | Cost | Type | Atk/HP | Keywords | Text |
| --- | --- | --- | --- | --- | --- | --- |
| sword_pupil | Sword Pupil | 1 | Minion | 1/2 | Duel | Duel |
| ronin_duelist | Ronin Duelist | 2 | Minion | 2/2 | Duel | Duel |
| iron_retainer | Iron Retainer | 3 | Minion | 2/4 | Guard | Guard |
| blade_challenger | Blade Rival | 3 | Minion | 3/2 | Duel | Duel. Victory: Gain +1/+1. |
| masterless_samurai | Masterless Samurai | 4 | Minion | 4/3 | Rush | Rush |
| honor_guard | Honor Guard | 5 | Minion | 4/6 | Guard | Guard |
| kensei | Kensei | 6 | Minion | 5/5 | Duel | Duel. Victory: Draw a card. |
| slash | Slash | 2 | Spell | — | — | Deal 3 damage to a minion and 1 damage to the minions next to it. |
| swallow_cut | Swallow Cut | 3 | Spell | — | — | Deal 2 damage to an enemy minion, then 2 damage to it again. |
| reversal | Reversal | 2 | Spell | — | — | Give a friendly minion +2 Attack this turn. It takes no damage while attacking this turn. |
| challenge | Challenge | 2 | Spell | — | — | Give a friendly minion +1/+2. Until your next turn, an enemy minion you choose can only attack it. |

Card rules:
- **Swallow Cut:** two separate damage instances (the first can pop Omamori, the second hits). If the minion dies after the first, the second fizzles. Spell Damage adds to each instance.
- **Reversal:** "takes no damage while attacking" also stops Poisonous from the defender (no damage taken, so no poison).
- **Challenge:** a friendly minion gets +1/+2 and challenges an enemy minion. Until the challenging player's next turn, that minion can only attack its challenger, even past Guard. It may also not attack at all; it can't attack while the challenger has Stealth. The challenge ends early if either minion leaves the board or the challenged minion is Silenced. It deals no damage by itself and is not a fight. Traps on the challenger trigger as normal. Duel strikes now, Challenge forces the enemy's next attack.

## 7. Archer

Shoots from a distance, slowly, and hits several targets at once.

### 7.1 Hero power — Long Shot (2 spirit)

"Deal 2 damage to the enemy hero."
- No target choice, and it can only hit the enemy hero.
- It is not an attack: it ignores Guard and does not trigger Traps.
- It can't be used while the enemy hero has Stealth. Spell Damage does not apply.

### 7.2 Ranged and Reload (Archer only)

- **Ranged:** when this minion attacks, the defender does not strike back.
- **Reload:** after a Ranged minion attacks, it can't attack during its owner's next turn (it attacks at most every other turn). A "reloading" indicator shows on the board.
- Ranged minions never have Rush or Charge. They still obey Guard and summoning sickness.
- Paralyze and Reload are independent: a minion can be both.

### 7.3 Volley (Archer only)

- **Volley:** when this minion attacks a minion, it also deals damage equal to its Attack to the minions next to the defender. Those neighbours do not strike back.
- Area damage rules apply (`01-game-rules.md` §8): targets are collected first, then one death check.

### 7.4 Archer cards

| id | Name | Cost | Type | Atk/HP | Keywords | Text |
| --- | --- | --- | --- | --- | --- | --- |
| apprentice_archer | Apprentice Archer | 1 | Minion | 1/2 | Ranged | Ranged |
| bowman | Bowman | 2 | Minion | 2/3 | Ranged | Ranged |
| spotter | Spotter | 2 | Minion | 1/4 | — | Kiai: Enemy characters lose Stealth. |
| longbowman | Longbowman | 3 | Minion | 3/3 | Ranged | Ranged |
| volley_archer | Volley Archer | 4 | Minion | 2/5 | Ranged, Volley | Ranged. Volley |
| master_bowman | Master Bowman | 6 | Minion | 4/7 | Ranged, Volley | Ranged. Volley |
| arrow_rain | Arrow Rain | 4 | Spell | — | — | Fire 6 arrows at random enemy minions. Each deals 1 damage. |
| piercing_shot | Piercing Shot | 2 | Spell | — | — | Deal 4 damage to an enemy minion. Excess damage hits the enemy hero. |
| pinning_arrow | Pinning Arrow | 1 | Spell | — | — | Deal 1 damage to an enemy minion and Paralyze it. |
| quick_draw | Quick Draw | 1 | Spell | — | — | Your Ranged minions finish reloading. |

Card rules:
- **Arrow Rain:** each arrow picks a random living enemy minion at the moment it fires. If none are left, the remaining arrows are lost. **Spell Damage +N adds N arrows** (not +N per arrow). One death check after all arrows.
- **Piercing Shot:** excess = damage beyond the minion's remaining health. If Omamori absorbs the hit, there is no excess. Spell Damage adds to the 4.
- **Spotter:** removes Stealth from all enemy minions and the enemy hero, including Vanish and Smoke Bomb Stealth.

## 8. Neutral cards

All cards in `04-cards.md` (initial set + wave 2) are **neutral**: any class can use the minions; the spells are only for classless mode (§2). Card text "Taunt" becomes "Guard" with the rename (§4.1); card ids stay the same (`wall_guard` keeps its id).

## 9. Starter decks (first draft, balanced by simulation)

Each deck has 15 different cards × 2 = 30. Neutral cards are minions only.

| Class | Class cards (×2) | Neutral cards (×2) |
| --- | --- | --- |
| Ninja | shadow_initiate, kunai_runner, smoke_sentinel, venomblade, trap_master, ninja_star, caltrops, feint, shoulder_throw, shinobi_elite | shieldling, raider, shade, champion, brute |
| Ronin | sword_pupil, ronin_duelist, iron_retainer, blade_challenger, masterless_samurai, kensei, slash, swallow_cut, challenge | scout, sentry, quickblade, charger, bulwark, champion |
| Archer | apprentice_archer, bowman, spotter, longbowman, volley_archer, arrow_rain, piercing_shot, pinning_arrow | recruit, wall_guard, sentry, field_medic, scholar, bulwark, brute |

Class cards not in a starter deck (smoke_bomb, venom_coat, honor_guard, reversal, master_bowman, quick_draw) are still implemented and tested, and are used by the deck builder in iteration 2.

## 10. Matchup intent

| Matchup | Intended dynamic |
| --- | --- |
| Ninja vs Ronin | Ronin attacks into Traps (Caltrops, Shoulder Throw punish big attackers); Ronin answers with Duel, which ignores Traps and Guard. |
| Ronin vs Archer | Rush and Duel kill fragile archers before they fire; Archer trades without taking damage (Ranged) and Paralyzes big Ronin minions. |
| Archer vs Ninja | Long Shot pressures the Ninja hero every turn; Vanish blocks it every other turn; Spotter strips Stealth. |

## 11. Engine, data, client and AI changes (for the agent)

### 11.1 Data model

| Change | Where |
| --- | --- |
| `classes.json`: id, name, hero power id, description | `packages/cards` |
| Card field `class`: `neutral`, `ninja`, `ronin`, `archer` (default `neutral`) | `04-cards.md` §1, card schema |
| Card `type` adds `trap` | `04-cards.md` §1 |
| Keyword ids: `guard` (renamed from `taunt`), `duel` (+ optional `victory` effect), `ranged`, `volley` | `04-cards.md` §1 |
| Deck field `class` + validation (class cards only in their class) | deck schema |
| Hero powers become data (id, cost, targeting, effect or script) instead of constants; Jab stays as the classless power | engine |
| Card and hero power field `fx`: hit-effect style (`slash_horizontal`, `slash_vertical`, `slash_diagonal`, `double_cut`, `clash`, `thrown_star`, `arrow`, `arrow_volley`, `arrow_pierce`, `arrow_pin`, `poison`, `trap_*`, `smoke`, `blunt`, `magic`) | `04-cards.md` §1, card schema |

### 11.2 Effect language additions

| Part | New values |
| --- | --- |
| Trigger | `on_enemy_attack` (Traps), `victory` (after a won Duel) |
| Action | `challenge`, `return_to_hand`, `remove_keyword(k)`, `give_keyword_until_next_turn(k)`, `multi_hit(arrows, damage)`, `cancel_attack`, `redirect_attack`, `ready` (finish reloading), `add_random_card(filter)` |
| Target selector | `attacker`, `friendly_ranged_minions`, `two_random_enemy_characters` |
| Scripts (exceptions) | Piercing Shot (excess damage), Reversal (no damage while attacking) |

### 11.3 State additions

Player: `class`, `heroPowerId`, `heroVanishedLastTurn`, active Trap count. Character: attached Trap uid, `reloading`, temporary keywords with expiry (`untilTurnStartOf`), `challengedBy`, `noDamageWhileAttacking` (this turn).

### 11.4 Events (add to `03-architecture.md` §4.4)

| Event | Fields | Hidden from opponent |
| --- | --- | --- |
| `TrapAttached` | player, trap uid, host uid, card id | card id |
| `TrapTriggered` | trap uid, card id, host uid, attacker uid | — |
| `TrapDestroyed` | trap uid, host uid | card id |
| `AttackRedirected` | attacker uid, old defender uid, new defender uid | — |
| `AttackCancelled` | attacker uid, reason | — |
| `MinionReturnedToHand` | uid, owner | — |
| `FightStarted` | uid A, uid B | — |
| `ChallengeChanged` | uid, challenger uid or none | — |
| `VictoryTriggered` | uid | — |
| `ReloadChanged` | uid, reloading | — |

`HeroPowerUsed` gains the hero power id. Stealth gains and losses use `KeywordChanged`. `GameStarted` includes both classes.

### 11.5 Hidden information (add to `01-game-rules.md` §13)

The identity of an attached Trap is hidden from the opponent until it triggers. Destroyed Traps that never triggered stay hidden.

### 11.6 Animations (add to `05-animations.md` §2)

**Principle: every hit looks like the weapon that made it.** A sword leaves a cut, a thrown star leaves a sharp impact, an arrow flies and sticks, poison drips. The player should tell what hit a target just from the effect.

#### Hit effects by attack type

| Attack type | How it travels | Impact on the target | Used by |
| --- | --- | --- | --- |
| Sword cut — horizontal | No projectile; fast swing from the attacker | Bright **horizontal** slash line across the target; target recoils sideways | Ronin minion attacks |
| Sword cut — vertical | Same, overhead swing | **Vertical** slash line top to bottom; short hit-stop; target is pushed down | Heavy/finishing blows: Kensei, Masterless Samurai, Victory finishers |
| Sword cut — diagonal (hero) | The hero stays in place: a glint on the portrait, the board darkens | One long curved cut from the **upper left to the lower right** (\\), a moment of stillness, then it turns red: blood, number and recoil. See *Kills* below | Katana Strike |
| Sword cut — diagonal + spread | One big diagonal cut | Diagonal slash on the target, smaller cuts flick to its neighbours | Slash |
| Double cut | Two swings, down then up | A vertical cut down, then a reversed cut up, each with its own damage number | Swallow Cut |
| Sword clash | Both minions stay in place | Crossing **X** of sparks where the blades meet, then each side's damage | Duel |
| Thrown star | Spinning star on a fast straight line | Small star-shaped **impact burst** with sparks; the star sticks for a moment, then fades; slight knock-back | Ninja Star (two stars, two targets) |
| Arrow | Arcing flight (straight for Long Shot) | Thud with a small dust/feather burst; the arrow sticks, then fades | Long Shot, Ranged attacks, Arrow Rain (arrows falling from above) |
| Volley arrow | Single arrow | Splits on impact into smaller arrows that hit the neighbours | Volley minions |
| Piercing arrow | Straight, fast | Passes **through** the minion and continues to the enemy hero if there is excess damage | Piercing Shot |
| Pinning arrow | Arrow | Arrow pins the target; a ring spreads from the impact point | Pinning Arrow |
| Poison | Rides on the hit that carries it | Green drips/bubbles at the impact point; a poison kill dissolves in green | Venomblade, Venom Coat, Poisonous minions |
| Trap | From under or around the host | Caltrops: spikes burst up from the floor; Feint: shadow after-image swaps to the new target; Shoulder Throw: grab, then an arc throw back to the hand | Ninja Traps |
| Smoke | Puff expanding from the character | Character fades into the Stealth look | Vanish, Smoke Bomb, Smoke Sentinel |

**Kills**

A minion killed by a weapon shows what killed it (`wounds.ts`). Spells without a weapon are not part of this yet.

| Weapon | The killed minion |
| --- | --- |
| Blades (katana, sword minions, Slash, Swallow Cut, Kunai Runner) | Falls apart in two along the line of the cut |
| Arrows | A torn round hole; the arrow flies on through and the card falls |
| Thrown stars | A hole in the shape of the star; the star flies on through |
| Caltrops | Three small holes |
| Spears (Recruit, Sentry, Martyr, Charger) | A torn round hole |
| Clubs and fists (Wall Guard, Bulwark, Bomber, Brute, Colossus) | Shatters into shards |
| Poison | Dissolves in green, whatever the weapon |

**Alignment rules**
- The effect follows the direction of the attack: a cut's angle follows the swing, a projectile hits from the side it came from, and knock-back pushes away from the source.
- The damage number and health change appear on the **impact frame**, not before the hit lands.
- Heavy hits (≥ 5 damage or a kill) get a short hit-stop *(start: 60 ms)* and a small screen shake; light hits do not.
- Strike-back uses the defender's own style (a Ronin minion striking back shows a cut, an archer a quick arrow, a neutral minion a round shockwave).
- Each card and hero power names its hit style in data (`fx` field, §11.1), so the client never guesses from the card name.

#### Event animations

| Event / action | Animation |
| --- | --- |
| Vanish / Smoke Bomb | Smoke puff; character fades to the Stealth look |
| `TrapAttached` | Face-down trap token drops onto the host; a shuriken token stays visible |
| `TrapTriggered` | Token flips face up, card shown large, then its effect |
| Caltrops | Spikes burst from the floor under the attacker |
| Feint (`AttackRedirected`) | The attacker is wrapped in smoke and its blow goes to the new target |
| Shoulder Throw | Attacker is grabbed and thrown back into its owner's hand |
| Katana Strike | Diagonal cut from the upper left to the lower right (like a \\); the hero does not move; then the minion strikes back from its place with its own hit style |
| Duel (`FightStarted`) | Both stay in place; their blades clash between them |
| Challenge (`ChallengeChanged`) | Red spark from challenger to the enemy, "Challenged!", war banner badge |
| `VictoryTriggered` | Short banner/glow on the winner |
| Long Shot | Arrow arcs from hero to hero |
| Ranged attack | Arrow flies from attacker to defender; no strike-back |
| Volley | Arrow splits to the neighbours on impact |
| Arrow Rain | Arrows fall across the enemy board one by one |
| `ReloadChanged` | Bow/reload indicator greys out and returns |
| Spotter | Light sweep across the enemy board; Stealth fades |

### 11.7 Client

- Class selection screen before each game: three class panels with hero power and style line. The computer's class, the board and the card back are chosen below the panels and remembered.
- Hero shows the class name; hero power button shows the class power with its own targeting (Vanish: friendly character; Katana Strike: enemy character with Guard rules; Long Shot: no target).
- Trap token on trapped characters (face-down for the opponent), reload indicator, Duel targeting after dropping a Duel minion.

### 11.8 AI (`06-ai-opponent.md`)

- Picks its class at random unless set.
- Knows that a Trap exists, never which one. Attacking a trapped character gets an expected penalty *(start: −3 score)*.
- Hero power use: Vanish on the hero when enemy board attack ≥ own health ÷ 3, otherwise on the most valuable minion; Katana Strike only when the trade is worth the strike-back; Long Shot whenever 2 spirit are spare.
- Duel targets: pick the fight with the best score, preferring Victory.
- Ranged minions: prefer attacking minions they can kill without dying (no strike-back).
- Score terms for Stealth hero, Traps, Reload state.

## 12. Balance targets

- Simulate all 9 class pairings (including mirrors), 10,000 games each, Normal vs Normal.
- Targets *(owner to confirm)*: each class wins 45–55% overall; no pairing worse than 40/60; first-player win rate close to 50%.
- **Result (2026-11-29, with the new Challenge, 300 Normal-vs-Normal games per pairing, seed 5001):** Ninja 47.8%, Ronin 53.4%, Archer 48.8% of non-mirror games. Pairings (both seats): Ninja beats Ronin 55.7%, Archer beats Ninja 60.2%, Ronin beats Archer 62.5%. 0 crashes; mean first-player win rate 53.3%. Ronin vs Archer is outside the 60/40 limit. Before the new Challenge: 50.2 / 46.8 / 53.0%; before any tuning: 14.5 / 77.0 / 58.5%.
- Tuning knobs: card stats and costs, Vanish hero limit, max Traps per player, Reload length, Long Shot damage.

## 13. Open questions for the owner

Built with the proposed answers (names, 30 health, every other turn, 3 Traps, random or chosen computer class, visible "Practice without a class") until the owner decides. Rule details: `01-game-rules.md` §14, Q-11 to Q-15.

- [x] C-1: Names — **Guard**, **Feint** and **Swallow Cut** approved by the owner (2026-11-28).
- [ ] C-2: Timing — build classes before Release 1 (recommended; phase 6b) or as Release 1.1?
- [ ] C-3: Hero health — same 30 for all classes (recommended) or different per class?
- [ ] C-4: Vanish on the hero — every other turn (current) or a longer cooldown?
- [ ] C-5: Max active Traps per player — 3?
- [ ] C-6: Computer's class — random, or the player picks it?
- [ ] C-7: Keep the classless mode (Jab) visible as "Practice", or only for tests?
- [ ] C-8: Balance targets in §12.

# 17 — Bosses

**Status:** Spec v1 (2026-12-01), approved by the owner: names, health, all bosses open, no rewards yet. Built; card numbers were balanced by simulation (§7, §9). Pictures: `assets/images/bosses/{hakuro,oyama,akane}/{minions,spells}` (Hakuro also `traps`, for Playing Dead), named after the card in kebab case; `pnpm images bosses` converts them. Art prompts: `18-boss-prompts.md`.

A **Boss fight** is a single-player mode: you play your class (with your hero build from `14-hero-builds.md`) against one of three bosses controlled by the computer. Each boss has its own portrait, more health, a boss-only super power and a boss-only deck.

## 1. At a glance

| | Hakuro, the Old Fox | Oyama, the Living Mountain | Akane, Witch of the Red Moon |
| --- | --- | --- | --- |
| Who | Old martial-arts master who fights dirty | Giant, very fat wrestler-glutton | Witch who fights with spells and spirits |
| Play style | Control: paralyze, silence, steal, cheap tricks | Tank: huge health, Guard walls, eats your minions | Spells: direct damage, curses, spirit minions |
| Difficulty | ★ Hard | ★★ Harder | ★★★ Hardest |
| Player win target | 42–48% | 35–41% | 28–34% |
| Health | 40 | 50 | 35 |
| Super power | **Sand in the Eyes** (2): an enemy minion gets −2 Attack until his next turn | **Devour** (3): eat a small enemy minion, heal 1 | **Fox Fire** (2): 1 damage; a kill gives a spell |
| Hard for | Big single minions (Ronin) | Fast aggressive decks | Wide boards of small minions (Ninja) |
| Easier for | Wide boards | Poisonous, Silence, Traps | Fast face damage (Archer) |

Summary: the Old Fox cheats, the Mountain refuses to fall, the Witch burns your board with magic. Difficulty goes up with every boss: Old Fox → Mountain → Witch.

## 2. How boss fights work

- Pick any boss from the **Boss** menu. All three are open from the start; there is no unlock order.
- The menu shows the bosses in difficulty order with 1–3 stars: Old Fox ★, Mountain ★★, Witch ★★★.
- Every boss is **harder than a normal game, but beatable**, and each boss is harder than the one before (§7).
- No rewards for now: winning or losing a boss fight gives nothing and nothing is saved, except the stats in §8 (Save).
- You use your class starter deck and your hero build. The boss uses its own deck (§6) and no hero build.
- The boss has the health shown in §1 instead of 30, and its own super power (a hero power, used once per turn like any hero power).
- The boss always plays **second** and gets The Coin, like any second player.
- All other rules in `01-game-rules.md` are unchanged.
- The boss is played by the Normal AI (`06-ai-opponent.md`) with the boss priorities in §6.4.
- Boss cards are **boss-only**: they never appear in player decks, collections or random card effects ("add a random spell" never gives a boss card unless the effect says "Witch spell").
- When a boss fight starts, the boss says one short line (shown as a speech bubble for 2 s). When the boss falls below half health it says a second line.

## 3. Hakuro, the Old Fox

An old martial-arts master in a faded robe, thin white beard, a walking stick he never needs. He smiles, bows, and throws sand in your eyes.

- **Health:** 40
- **Opening line:** "An old man like me? Go easy, young one."
- **Half-health line:** "Ah… so you have some talent. Then no more manners."

### 3.1 Super power — Sand in the Eyes (2 spirit)

"Give an enemy minion −2 Attack until your next turn."
- The minion can still attack; it just hits for less. Attack can't go below 0.
- The −2 ends at the start of the Old Fox's next turn (`13-classes.md` §4.2), so the player always has their full turn with the weakened minion.
- It does not stack on the same minion: using it again on a minion that already has it does nothing new and can't be chosen.
- Hit effect: a handful of sand thrown at the target's eyes, the minion's Attack number flashes and drops (`fx: sand`).
- Why: it replaced **Dirty Trick** (1 damage + Paralyze), which blocked one of the player's minions almost every turn and felt frustrating. Paralyze now only comes from the Thrown Sand spell and the Playing Dead trap (2 copies each).

### 3.2 Spells (5)

| id | Name | Cost | Text | fx |
| --- | --- | --- | --- | --- |
| thrown_sand | Thrown Sand | 1 | Paralyze two random enemy minions. | `sand` |
| pressure_point | Pressure Point | 2 | Silence an enemy minion, then deal 2 damage to it. | `blunt` |
| stolen_technique | Stolen Technique | 2 | Copy a random card from your opponent's hand into your hand. | `magic` |
| playing_dead | Playing Dead | 2 | **Trap** (on your hero): When an enemy minion attacks your hero, cancel the attack and Paralyze the attacker. | `trap_paralyze` |
| iron_palm | Iron Palm | 4 | Deal 5 damage to a minion. If it dies, draw a card. | `blunt` |

### 3.3 Minions (5)

| id | Name | Cost | Atk/HP | Keywords | Text |
| --- | --- | --- | --- | --- | --- |
| street_urchin | Street Urchin | 1 | 2/1 | Stealth | Stealth. Last Breath: Add a Thrown Sand to your hand. |
| drunken_disciple | Drunken Disciple | 2 | 3/3 | — | Staggers: when it attacks, the target is chosen at random among legal targets. |
| temple_bully | Temple Bully | 3 | 3/5 | Guard | Guard. Kiai: Deal 1 damage to an enemy minion. |
| bone_setter | Bone-Setter Monk | 3 | 2/4 | — | At the end of your turn, restore 2 health to your hero. |
| last_disciple | Last Disciple | 5 | 5/5 | Rush | Rush. Kiai: Your super power costs 0 this turn. |

## 4. Oyama, the Living Mountain

A giant, enormously fat wrestler-warlord, bigger than a door, belly wrapped in a rope belt, always eating. He doesn't dodge; he simply doesn't fall.

- **Health:** 50
- **Opening line:** "You came all this way… to be my lunch?"
- **Half-health line:** "Now I'm angry. And hungry."

### 4.1 Super power — Devour (3 spirit)

"Destroy an enemy minion with 2 or less Health. Restore 1 health to your hero."
- Hit effect: a huge shadow closes over the target, then a heavy thud (`fx: devour`).

### 4.2 Spells (5)

| id | Name | Cost | Text | fx |
| --- | --- | --- | --- | --- |
| sumo_shove | Sumo Shove | 2 | Return an enemy minion to its owner's hand. | `blunt` |
| second_helping | Second Helping | 3 | Restore 3 health to your hero. Draw a card. | `heal` |
| earthquake_stomp | Earthquake Stomp | 4 | Deal 2 damage to ALL minions (yours too). | `quake` |
| crushing_hug | Crushing Hug | 8 | Destroy an enemy minion. | `blunt` |
| great_feast | Great Feast | 7 | Give your minions +1/+2. | `heal` |

### 4.3 Minions (5)

| id | Name | Cost | Atk/HP | Keywords | Text |
| --- | --- | --- | --- | --- | --- |
| rice_carrier | Rice Carrier | 1 | 0/2 | Guard | Guard. Last Breath: Restore 1 health to your hero. |
| belly_drummer | Belly Drummer | 2 | 1/3 | — | Kiai: Give a friendly minion +2 Health and Guard. |
| teahouse_bouncer | Teahouse Bouncer | 3 | 1/4 | Guard | Guard |
| sumo_apprentice | Sumo Apprentice | 5 | 3/4 | Rush | Rush |
| mountain_wrestler | Mountain Wrestler | 7 | 5/6 | Guard | Guard. Kiai: Deal 1 damage to all other minions. |

## 5. Akane, Witch of the Red Moon

A pale woman in a black and red kimono, long black hair, paper charms floating around her, fox-fire burning in her hand. She never touches a weapon.

- **Health:** 35
- **Opening line:** "The moon is red tonight. That means someone dies."
- **Half-health line:** "You've made the spirits angry."

### 5.1 Super power — Fox Fire (2 spirit)

"Deal 1 damage to an enemy character. If it dies, add a random Witch spell to your hand."
- Hit effect: a small blue-white flame that flies in a curve and bursts (`fx: fox_fire`).

### 5.2 Spells (5)

| id | Name | Cost | Text | fx |
| --- | --- | --- | --- | --- |
| spirit_bolt | Spirit Bolt | 2 | Deal 2 damage to a character. | `magic` |
| withering_curse | Withering Curse | 2 | Give all enemy minions −1/−1. | `curse` |
| hex | Hex | 6 | Transform an enemy minion into a 1/1 Paper Doll with no abilities. | `curse` |
| blue_flame_storm | Blue Flame Storm | 8 | Deal 3 damage to all enemy minions. | `fox_fire` |
| mirror_of_souls | Mirror of Souls | 10 | Take control of an enemy minion. | `magic` |

### 5.3 Minions (5)

| id | Name | Cost | Atk/HP | Keywords | Text |
| --- | --- | --- | --- | --- | --- |
| paper_familiar | Paper Familiar | 1 | 1/2 | Spell Damage +1 | Spell Damage +1 |
| black_cat | Black Cat | 2 | 2/1 | Stealth | Stealth. Last Breath: Add a random Witch spell to your hand. |
| lantern_spirit | Lantern Spirit | 3 | 1/3 | — | At the end of your turn, deal 1 damage to a random enemy character. |
| snake_familiar | Snake Familiar | 3 | 1/3 | Poisonous | Poisonous |
| nine_tailed_fox | Nine-Tailed Fox | 6 | 4/4 | Spell Damage +1 | Spell Damage +1. Kiai: Deal 1 damage to all enemy minions. |

Token: **Paper Doll** (`paper_doll`), 1/1, no text, created only by Hex.

## 6. Boss decks and AI

### 6.1 Deck rule

Each boss deck has 30 cards: its 10 boss cards × 2 copies (20 cards) + 10 neutral minions from `13-classes.md` §8 chosen to fit the boss (5 cards × 2). First draft:

| Boss | Neutral minions (× 2 each) |
| --- | --- |
| Old Fox | recruit, sentry, field_medic, scholar, brute |
| Mountain | recruit, wall_guard, bulwark, field_medic, brute |
| Witch | recruit, sentry, scholar, field_medic, wall_guard |

If a listed neutral card does not exist, replace it with one of the same cost and tell the owner.

### 6.2 Mulligan

Same rule as the Normal AI (`06-ai-opponent.md` §2).

### 6.3 Difficulty

One difficulty setting per boss for now: boss health as in §1, Normal AI with the boss weights below. The boss's extra health, super power and stronger cards make it harder than a normal game, and the three bosses get harder in order (Old Fox → Mountain → Witch, targets in §7).

Later (not now): Hard (+10 health) and Nightmare (+10 health, 1 extra spirit crystal, Hard AI).

### 6.4 AI priorities (added to the board score)

| Boss | Extra weights |
| --- | --- |
| Old Fox | +2 for each paralyzed enemy minion; uses Sand in the Eyes on the enemy minion that can deal the most damage next turn (highest Attack, ties → the one that can attack his hero) |
| Mountain | Own hero health counts ×1.5; uses Devour whenever a target exists |
| Witch | +1 per card in hand; holds Blue Flame Storm until it kills 3+ minions or lethal |

## 7. Balance targets

- Measure by simulation: each class starter deck (Normal AI, build preset "Balanced") against each boss on Normal, 1,000 games per pair, matched seeds.
- Target: **harder than normal, not impossible, and harder with every boss.** Player win rate (all classes together):

| Boss | Difficulty | Player wins |
| --- | --- | --- |
| Hakuro, the Old Fox | ★ | 42–48% |
| Oyama, the Living Mountain | ★★ | 35–41% |
| Akane, Witch of the Red Moon | ★★★ | 28–34% |

- The order must always hold: player win rate Old Fox > Mountain > Witch, with at least 4 points between neighbours.
- No class is more than 10 points from the others against the same boss.
- Below 25% against any boss is too hard (not "impossible" is a hard rule); 50% or more is too easy.
- Average game length against a boss: 10–16 turns.
- Health is approved by the owner (§10): tune single cards first, then super power cost. Change health only with owner approval. Record every change in §9.

## 8. Engine, data, client and AI changes (for the agent)

| Area | Change |
| --- | --- |
| Data | Card field `boss: "old_fox" \| "mountain" \| "witch"` marks boss-only cards. New file `packages/cards/bosses.json` with id, name, health, super power, deck, lines. |
| Effect language | New actions: `transform(cardId)` (Hex), `take_control` (Mirror of Souls), `copy_random_enemy_hand_card` (Stolen Technique), `hero_power_cost_this_turn(n)` (Last Disciple), `buff_until_next_turn(attack)` (Sand in the Eyes: `buff_until_next_turn(-2)` on `chosen`; Attack never below 0). Negative `buff` values (Withering Curse) must work: health 0 or less → dies in the death check. |
| Named scripts | `drunken_disciple` (random attack target), `devour` (condition on Health + heal). Keep everything else in data. |
| Traps | Playing Dead is a Trap used by a non-Ninja: allow Traps in boss decks only. |
| Hidden information | Stolen Technique reveals the copied card to both players (event `CardCopied`). |
| Random effects | "Random Witch spell" picks only from Akane's 5 spells. |
| Client | Boss menu with 3 portraits (all open), speech bubble for boss lines, boss health bar shows the real max (35–50). Boss and boss card art from `18-boss-prompts.md`. |
| Animations | New hit effects: `sand`, `devour`, `quake` (screen shake), `fox_fire`, `curse`, `heal`, `trap_paralyze`. Follow `05-animations.md` and the attack-type rule in `13-classes.md` §11.6. |
| AI | Boss weights from §6.4; boss AI uses only its own player view, like every bot. |
| Tests | One test per new card and super power, plus: Hex on a minion with a Trap, Mirror of Souls with a full board (fails), Devour on a minion with Omamori, Playing Dead vs Rush, Withering Curse killing several minions in one death check. |
| Save | Store only wins/losses per boss and class in local storage (shown on the Boss menu). No rewards. |

## 9. Change log

| Date | Change |
| --- | --- |
| 2026-12-01 | v1 proposal: three bosses, super powers, 5 spells and 5 minions each, deck rule, balance targets. |
| 2026-12-01 | Owner approval: names and health OK; all bosses open; no rewards for now; one difficulty setting; difficulty goes up with every boss (player wins 42–48% / 35–41% / 28–34%); art prompts in `18-boss-prompts.md`. |
| 2026-12-01 | Balance by simulation (1,000 games per pair, Normal AI, seed 7; hero builds are not built yet, so no preset). Draft player wins (150 games): Old Fox 27.6%, Mountain 0%, Witch 4.7%. Health, deck lists and super power costs unchanged. **Old Fox:** Thrown Sand 1→2, Iron Palm 4→5, Temple Bully 3/4→2/4, Bone-Setter Monk 2/4→2/3, Last Disciple 5/5→4/4. **Mountain:** Devour Health limit 3→2 and heal 3→1; Sumo Shove 1→2; Second Helping 2→3, heal 6→3; Earthquake Stomp 3→4; Crushing Hug 4→8; Great Feast 5→7, +1/+3→+1/+2; Rice Carrier 1/3→0/2, heal 3→1; Belly Drummer 2/3→1/3; Teahouse Bouncer 2/6→1/4; Sumo Apprentice cost 4→5, 4/6→3/4; Mountain Wrestler 7/9→5/6, damage 2→1. **Witch:** Spirit Bolt 1→2, Withering Curse 3→2, Hex 4→6, Blue Flame Storm 6→8, Mirror of Souls 7→10, Lantern Spirit 2/3→1/3, Snake Familiar 2/4→1/3, Nine-Tailed Fox 5/5→4/4, Spell Damage 2→1, damage 2→1. |
| 2026-12-01 | Result, player wins (Ninja / Ronin / Archer / all): Old Fox 36.2 / 36.8 / 55.3 / **42.8%**; Mountain 39.8 / 33.6 / 31.5 / **35.0%**; Witch 40.0 / 26.2 / 20.1 / **28.8%**. Length 26–31 turns of both players together (13–15.5 each). Win rates and order met. **Not met:** at most 10 points between classes (Old Fox 19, Witch 20; Mountain 8 is fine), and Archer vs Witch is below 25%. |
| 2026-12-01 | Owner request: super power **Dirty Trick** (1 damage + Paralyze) → **Sand in the Eyes** (2 spirit): an enemy minion gets −2 Attack until the Old Fox's next turn. Reason: Dirty Trick blocked a minion almost every turn. **Re-run the Old Fox simulation** — the boss gets weaker, so the 42–48% target may need a card change. |
| 2026-12-01 | Old Fox re-balanced for Sand in the Eyes: unchanged cards gave 70.7% player wins. Back to the draft numbers: Thrown Sand 2→1, Iron Palm 5→4, Bone-Setter Monk 2/3→2/4, Last Disciple 4/4→5/5; Temple Bully 2/4→3/5 (draft 3/4). Result, 1,000 games per pair, seed 7 (Ninja / Ronin / Archer / all): 41.2 / 51.6 / 41.6 / **44.8%**, 27.5 turns of both players. Class spread 10.4 points (was 19; limit 10). |

## 10. Owner answers (2026-12-01)

- [x] **BOSS-1** Names: Hakuro the Old Fox, Oyama the Living Mountain, Akane Witch of the Red Moon — **OK**.
- [x] **BOSS-2** Health 40 / 50 / 35 — **OK**.
- [x] **BOSS-3** Rewards — **not for now**.
- [x] **BOSS-4** All bosses open from the start; harder than a normal game but not impossible; **difficulty goes up with every boss** (Old Fox → Mountain → Witch).
- [x] **BOSS-5** Art prompts — **yes**, in `18-boss-prompts.md`.

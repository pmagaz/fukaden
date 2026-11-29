# 14 — Hero builds (stat points)

**Status:** Spec v1 (2026-11-29). Prices below are **measured** on the current game (commit `91d9235`), except Focus, which is provisional until it is built and measured (§7). Build guide: `phases/phase-06c-hero-builds.md`.

Before each match, every player spends **3 build points** on their hero's stats, like creating a character in an RPG. Every point buys about the same advantage — **≈ +7 win-rate points** against an unbuilt hero — for every class and every stat. So any legal build is about as strong as any other, and the three classes stay balanced.

## 1. At a glance

| Stat | Ninja | Ronin | Archer |
| --- | --- | --- | --- |
| **Vitality** (health) · 1 pt | +6 hero health | +6 hero health | +4 hero health |
| **Strength** (power) · 1 pt | Your Stealth minions get +1 Attack | Katana Strike deals +1 damage (2 to minions, 3 to the hero) | Your Volley minions get +1 Attack |
| **Spirit** (energy) | Vanish costs 0 · **2 pts** | Katana Strike costs 1 · 1 pt | Your Ranged minions that cost 3+ cost 1 less · **2 pts** |
| **Focus** (critical) · 1 pt *(provisional)* | Attacks from Stealth deal double damage | In a Duel, your minion deals double damage | Every 3rd attack by your Ranged minions deals double damage |
| **Frailty** (optional flaw) · gives +1 pt | −4 hero health | −5 hero health | −3 hero health |

Summary: 4 stats + 1 optional flaw per class; prices come from simulations, not guesses.

## 2. Rules

1. **When:** after both players have chosen their class and can see the opponent's class, and before the mulligan.
2. **Secret, then revealed:** both players build at the same time (time limit 45 s *(tunable)*; on timeout the default preset is used). Both builds are revealed together and stay visible on the heroes for the whole game.
3. **Budget:** 3 points. Taking **Frailty** gives 1 extra point (max 1 flaw).
4. **One level per stat** in v1 (each stat is taken or not). Level 2 is a later option and needs its own measurements (§8).
5. **Unspent points are lost.** The UI warns before confirming.
6. **Presets:** each class has 3 ready-made builds (§5). New players and the computer use them; experienced players build their own.
7. **What a stat changes:**
   - Minion bonuses change the **printed** stats of your own copies of those cards for the whole game (deck, hand, board). Silence resets a minion to these build-adjusted stats.
   - Hero power changes apply to your hero power for the whole game.
   - Health changes apply to starting and maximum hero health.
8. **Classless mode** has no builds.

## 3. How prices are set (the formula)

**Price of a stat level = round(Δwin ÷ 7)**, minimum 1 point.

- **Δwin** = how many win-rate points the level adds for that class. It is measured with matched simulations: the same seeds and seats, played once without and once with the change, Normal vs Normal, against the two other classes.
- **7** = the value of one point (one "level" of advantage).
- **Level size per class** is tuned so that a level lands near 7. This is why Archer's Vitality is +4 health while the others get +6: health is worth more to the Archer.
- **Frailty** is sized so that it costs about 7 points of win rate, the same as one point is worth.
- A stat whose effect can't be tuned near 7 costs 2 points (Ninja and Archer Spirit).

**Balance targets**
- Every legal build of a class is within **±3 points** of that class's average build.
- The three classes' average builds are within **1.5 points** of each other.
- No class pairing goes beyond **60/40** with presets on both sides.

## 4. Measured values (2026-11-29)

**Method:**
- Normal bot vs Normal bot, each class's starter deck.
- Baseline: 3,000 games.
- Each change: 1,000 matched games (500 against each other class, seats alternating).
- Margin: about ±2–3 points (95%).

**Baseline:**
- Ninja 49.5%, Ronin 51.1%, Archer 49.4%.
- Ninja beats Ronin 56.7%, Archer beats Ninja 57.7%, Ronin beats Archer 58.9%.

**How often each class does things (per game):**

| Per game | Ninja | Ronin | Archer |
| --- | --- | --- | --- |
| Turns (both players) | 23.1 | 21.6 | 21.3 |
| Hero power uses | 6.2 | 2.1 | 3.0 |
| Minions played | 10.9 | 12.1 | 12.1 |
| Attacks from Stealth | 2.9 | — | — |
| Ranged minions played | — | — | 4.0 |
| Duel Victories | — | 1.1 | — |
| Traps triggered | 2.1 | — | — |
| Unspent energy per turn | 1.8 | 1.5 | 1.5 |

**Effect of each change (Δ win-rate points for that class; ★ = chosen for §1):**

| Change | Ninja | Ronin | Archer |
| --- | --- | --- | --- |
| +6 hero health | ★ +7.4 | ★ +6.8 | +10.9 |
| +4 hero health | — | — | ★ +7.9 |
| −6 hero health | −10.6 | −8.5 | −13.4 |
| Hero power costs 1 less | ★ +11.3 (Vanish 0) | ★ +7.0 | +1.0 |
| Hero power +1 damage | — | ★ +7.8 | +3.1 |
| Long Shot +2 damage | — | — | +4.7 |
| Stealth minions +1 Attack | ★ +7.6 | — | — |
| Stealth minions double Attack (upper bound for Focus) | +12.5 | — | — |
| Ninja Traps cost 1 less | +2.4 | — | — |
| Duel minions +1 Attack | — | +13.8 | — |
| Ranged minions +1 Attack | — | — | +24.1 |
| Ranged minions (cost ≤ 2) +1 Attack | — | — | +15.7 |
| Ranged minions (cost ≥ 3) +1 Attack | — | — | +10.8 |
| Volley minions +1 Attack | — | — | ★ +6.4 |
| Ranged minions +1 Health | — | — | +9.1 |
| Ranged minions cost 1 less | — | — | +21.6 |
| Ranged minions (cost ≥ 3) cost 1 less | — | — | ★ +13.4 |

Frailty sizes come from the −6 health row, scaled to about −7: Ninja −4, Ronin −5, Archer −3.

**What the numbers say**
- The computer uses Katana Strike and Long Shot only 2–3 times a game, so cheaper or stronger versions of them are worth little for the Archer. That's why Archer's Strength and Spirit work through minions instead.
- Anything that touches every Ranged minion is far too strong for one point (+21 to +24).
- Losing health hurts more than gaining the same health helps, so Frailty is smaller than Vitality.

## 5. Builds and expected values

Value = sum of measured effects (Focus counted at its target of 7). Effects may not add up exactly; the final simulation checks every build (§7).

| Class | Build (points) | Expected Δwin |
| --- | --- | --- |
| Ninja | Vitality + Strength + Focus (3) | +22.0 |
| Ninja | Spirit + Vitality (3) | +18.7 |
| Ninja | Spirit + Strength (3) | +18.9 |
| Ninja | Spirit + Focus (3) | +18.3 |
| Ninja | Spirit + Strength + Focus + Frailty (4) | +18.8 |
| Ronin | any 3 of Vitality, Strength, Spirit, Focus (3) | +20.8 to +21.8 |
| Ronin | all four + Frailty (4) | +21.5 |
| Archer | Vitality + Strength + Focus (3) | +21.3 |
| Archer | Spirit + Vitality (3) | +21.3 |
| Archer | Spirit + Strength (3) | +19.8 |
| Archer | Spirit + Focus (3) | +20.4 |
| Archer | Spirit + Vitality + Strength + Frailty (4) | +21.0 |

**Class averages:**
- Ninja ≈ +19.3, Ronin ≈ +21.5, Archer ≈ +20.8.
- Ronin's average is about 2 points above Ninja's, just outside the 1.5-point target. If the full simulation confirms this, re-size Ninja's Spirit to "Vanish costs 0 and your first Trap each game costs 1 less", or shrink Ronin's Strength to "+1 damage to the hero only".

**Presets**

| Class | Preset | Stats |
| --- | --- | --- |
| Ninja | Assassin | Strength, Focus, Vitality |
| Ninja | Shadow | Spirit, Vitality |
| Ninja | Glass Blade | Spirit, Strength, Focus, Frailty |
| Ronin | Kenshi | Strength, Focus, Spirit |
| Ronin | Bushido | Vitality, Strength, Spirit |
| Ronin | Berserker | Strength, Focus, Spirit, Vitality, Frailty |
| Archer | Marksman | Strength, Focus, Vitality |
| Archer | Quartermaster | Spirit, Vitality |
| Archer | Glass Bow | Spirit, Strength, Focus, Frailty |

Default preset (used on timeout): the first one listed for each class.

## 6. Engine, data, client and AI changes (for the agent)

| Area | Change |
| --- | --- |
| Data | `builds.json`: per class, each stat's effect, price and level; Frailty; presets |
| Engine | `createGame` takes a build per player; validates budget, one level per stat, max 1 flaw. Build effects: hero health, hero power cost/damage, printed-stat changes for your own copies of matching cards, Focus criticals |
| Criticals | Focus doubles the damage of the qualifying hit. Track the Archer's Ranged attack count per player. New event `CriticalHit` (uid, target, amount) |
| Events | `GameStarted` includes both builds; builds are public after the reveal |
| Client | Build screen (stat cards with on/off, points left, Frailty toggle, presets tab, timer); build icons on each hero; "CRITICAL" hit effect: a bigger, brighter version of the attack's normal hit effect (`13-classes.md` §11.6) |
| AI | Normal: the preset with the best measured result against the opponent's class (table from the final simulation). Easy: a random preset |
| Simulator | Accepts builds; reports win rate per build and per preset pairing |

## 7. Balance gate (must pass before release)

1. **Measure Focus first.** For each class, play 1,000 matched games with and without Focus. If Δwin is outside 5–9.5, resize Focus (Ninja: double → +50%; Ronin: double → +2 damage; Archer: every 3rd → every 4th) and measure again.
2. **Every legal build** of each class vs the other two classes (unbuilt), 1,000 matched games each: each build within ±3 points of its class average; class averages within 1.5 points.
3. **Presets vs presets**, all 9 class pairings, 2,000 games each: no pairing beyond 60/40; each class 45–55% overall.
4. **Human check.** The computer uses hero powers only 2–3 times a game for Ronin and Archer; people may use them more. Watch Katana Strike builds in play-tests and re-price if they win clearly more for humans.
5. **Re-measure** whenever cards, classes or the bot change. The values in §4 depend on them.

## 8. Later (not in v1)

- Level 2 per stat (2nd level costs 2 points), after measuring level-2 effects.
- More stats (e.g. card draw, Omamori on the hero).
- Unlockable or purchasable stats are **not allowed**: they would break PvP balance.

## 9. Open questions for the owner

- [ ] B-1: Budget of 3 points and one level per stat for v1 — OK?
- [ ] B-2: Build time limit 45 s?
- [ ] B-3: Stat names: English (Vitality, Strength, Spirit, Focus, Frailty) or Japanese-themed (e.g. Inochi, Chikara, Ki, Kime)?
- [ ] B-4: Show the opponent's build before the mulligan (current) or only when the game starts?

# 15 — Card list and illustration prompts

**Status:** v1 (2026-11-29) · generated from `packages/cards/cards.json`, `hero-powers.json`, `classes.json` (64 cards, 3 class hero powers, 4 heroes).

**Just want to copy prompts?** Use `16-card-prompts.md`: one complete prompt per card, nothing to assemble.

Every illustration uses **one locked base prompt**. Each card only fills in two slots: its **subject** and its **accent colour**. Camera, framing, position, perspective, light, background, palette and motion direction are fixed in the base prompt and never change. That way a sword, a character and a spell all look like they belong to the same set.

## 1. Style direction

Inspired by the look of dark **1990s hand-drawn Japanese anime films** set in feudal Japan. Think lone wandering swordsmen, ninja and demons; bold ink lines, hard cel shadows, painted dusk skies, quiet tension before sudden violence.

- **Lines and shading:** bold ink outlines of slightly varying weight; two-tone cel shading with deep but readable shadows; painterly finish; painted watercolour backgrounds; subtle film grain.
- **Faces:** realistic proportions, natural-sized eyes; faces match the character's age; young characters look young but serious, never cute.
- **Light:** medium-low key: about half the image in shadow; a hard warm key light from the upper left on the face and upper body.
- **Palette:** muted deep indigo, slate grey, warm ochre and rust, natural skin tones, plus **one accent colour per card** (§3).
- **Tuning history:** v1 (clean anime) looked too manga; v2 (dark and gritty) looked too dark and old; v3 (current) sits between them, closer to v1.
- **Mood:** tense, quiet, dangerous. Violence is implied, never gory.

**Originality rules:**
- Never put the names of existing films, studios, directors or characters in a prompt.
- Never recreate an existing character's look. Every hero and minion is an original design.
- The prompts describe the style in general terms only.

## 2. Locked parameters (same for every card)

| Parameter | Value |
| --- | --- |
| Size | **Width 1536 px × height 2048 px** (portrait, 3:4). Written in the base prompt **and** set in the image tool's size or aspect-ratio setting. The card frame crops to the central area |
| Safe area | The whole focal subject sits inside the central 70% of the frame; nothing important at the edges |
| Focal subject | Exactly **one** focal subject (one character, one weapon, one effect, or one tight group for a throw) |
| Position | Subject centred; its bounding box spans about **65% of the frame height** and about 55% of the width |
| Characters | Framed from mid-thigh up; head in the upper third; body turned three-quarters to the **right**. **Heroes:** head-and-shoulders portrait (§4.1) |
| Objects, weapons, spells | Same bounding box as a character's upper body, centred; shown at the peak moment (impact, release, burst) |
| Camera | Eye level with a slight low angle (≈ 10°), 50 mm lens look, no tilt, no fisheye, no top-down |
| Light | About half the image in shadow; one hard warm key light from the **upper left** on the face and upper body; thin cool rim light from the right; moderate vignette |
| Motion | All motion, wind, cuts and projectiles flow **from left to right** (cuts from upper left to lower right) |
| Background | Misty ink-wash feudal Japan landscape at dusk, some warm light near the horizon, fog darkening toward the edges, soft and out of focus, horizon in the lower third, no other figures |
| Text | None: no letters, no readable characters, no logos, borders, frames or watermarks |

## 3. Accent colour by group

| Group | `{ACCENT}` |
| --- | --- |
| Neutral minions and spells, The Coin, classless hero | muted gold |
| Ninja cards, Vanish, Ninja hero | violet smoke purple |
| Ronin cards, Katana Strike, Ronin hero | crimson red |
| Archer cards, Long Shot, Archer hero | deep forest green |

The accent appears on **one** element only: a scarf, a glow, a slash trail, a feather, an aura.

## 4. Prompt template (written once)

The exact prompt text lives in **`doc/art/card-prompts.json`**, and the common part is written there only once:

| Field | What it holds |
| --- | --- |
| `template` | The common prompt for every card, with four slots: `{{ACCENT}}`, `{{FRAMING}}`, `{{SUBJECT}}`, `{{AVOID}}` |
| `framing.card` / `framing.hero` / `framing.power` | Framing sentence: cards (mid-thigh up, objects centred), heroes (head-and-shoulders portrait), hero powers (one object or effect only, no people or hands: the hero portrait already shows the character) |
| `avoid` / `avoidExtra.hero` / `avoidExtra.power` | The "avoid" list for every card, plus extra items for hero portraits and for hero powers (no people, hands, second weapon or duel) |
| `groups[].cards[]` | One entry per card: name, image file, accent colour, subject |
| `board` | Game board background: its own template (seen from above at a steep angle, 3840 × 2160 px, 16:9) with the layout zones below, and one entry per board |
| `cardBack` | Card back: its own template (flat, symmetrical, 1500 × 2100 px, 5:7 like the in-game card) and 4 design options |
| `endTurnButton` | End Turn button background: its own template (flat, symmetrical, same indigo, gold and crimson as the card back, plain centre for the label drawn in code, 1024 × 384 px, 8:3) with 2 states: active and waiting |

**To change prompts:**
1. Edit `doc/art/card-prompts.json`. Change the style for all cards in `template`; change one card in its entry.
2. Run `node doc/tools/render-card-prompts.mjs`.
3. It rewrites `16-card-prompts.md` with the full, ready-to-copy prompt for every card. Commit both files.

**Rules for subjects:**
- A subject describes only **who or what**, the pose, the props and the effect.
- It never mentions camera, style, light, background or colours, apart from the accent element.
- Glowing seals and talismans are "abstract glyph-like symbols, no readable characters".

### 4.1 Board background layout

The board prompt reserves the areas the game uses (positions measured on the 1920 × 1080 board in `packages/client/src/board/board-layout.ts`):

| Area | Where (share of width / height) | Rule for the art |
| --- | --- | --- |
| Playing surface (both minion rows and heroes) | 15–85% wide, 18–82% high | Flat, calm, evenly lit, very little detail |
| Divider | A straight line at 50% of the height | Subtle (e.g. a row of stepping stones) |
| Hero spots | Centred at 50% wide; 25% and 75% high; about 12% of the height across | Round, flat platforms |
| Counters, deck, End Turn | 80–96% wide | Uncluttered |
| Hands | Top 15% and bottom 15% | Darker, low contrast |
| Decoration | Corners, left and right edges, far top edge | All props go here |


## 5. Workflow for consistent results

1. **Same everything.** Same image model and version, same base prompt word for word, same negative prompt. Set the output size in the tool to **width 1536, height 2048** (or the closest 3:4 portrait option, then resize to 1536 × 2048): many tools ignore sizes written in the prompt text. Fix the seed if the tool allows it.
2. **Make anchor images first:** one minion (Ronin Duelist), one spell (Slash), one trap (Caltrops), one hero (Ronin hero). Iterate on the base prompt (never on the subject lines) until all four look like one set.
3. **Use the anchors as style references** (image or style reference feature) for every other card.
4. **Contact-sheet review.** Put all thumbnails side by side. Reject any image that breaks §2: wrong camera, light from the right, motion right to left, subject off-centre or too small, extra figures, text.
5. **Save** each image as `art/cards/<card_id>.webp` (heroes: `art/heroes/<class>.webp`; hero powers: `art/hero-powers/<id>.webp`). Keep a manifest with prompt, seed and model per file.

## 6. Card list and subjects

Columns: **Type** (Minion, Spell, Trap, Special), **Cost** in Spirit, **Atk/HP** for minions, and the card text. Each card's illustration subject and full prompt: `doc/art/card-prompts.json` and `16-card-prompts.md`.

### 6.1 Neutral cards (`{ACCENT}` = muted gold)

**Neutral minions** — usable by every class.

| Card | Type | Cost | Atk/HP | Text |
| --- | --- | --- | --- | --- |
| Recruit | Minion | 1 | 1/2 | — |
| Scout | Minion | 1 | 2/1 | — |
| Shrine Novice | Minion | 1 | 1/1 | Omamori |
| Wall Guard | Minion | 1 | 0/4 | Guard |
| Raider | Minion | 2 | 3/2 | — |
| Sentry | Minion | 2 | 2/3 | Guard |
| Spark Caller | Minion | 2 | 2/2 | Kiai: Deal 1 damage. |
| Quickblade | Minion | 2 | 2/1 | Rush |
| Martyr | Minion | 3 | 2/2 | Last Breath: Summon a 1/1 Recruit. |
| Field Medic | Minion | 3 | 3/2 | Kiai: Restore 3 Health. |
| Charger | Minion | 3 | 3/1 | Charge |
| Scholar | Minion | 3 | 2/3 | Kiai: Draw a card. |
| Bulwark | Minion | 4 | 3/5 | Guard |
| Champion | Minion | 5 | 4/4 | Guard. Omamori |
| Bomber | Minion | 5 | 4/4 | Last Breath: Deal 2 damage to all enemy minions. |
| Brute | Minion | 6 | 6/7 | — |
| Colossus | Minion | 8 | 8/8 | Guard |
| Twin Striker | Minion | 4 | 2/4 | Twin Strike |
| Shade | Minion | 4 | 4/3 | Stealth |
| Leech | Minion | 3 | 2/4 | Lifesteal |
| Viper | Minion | 2 | 1/2 | Poisonous |
| Adept | Minion | 3 | 2/3 | Spell Damage +1 |

**Neutral spells** — classless mode only; class decks use class spells.

| Card | Type | Cost | Text |
| --- | --- | --- | --- |
| Spark | Spell | 1 | Deal 2 damage to a minion. |
| Bolt | Spell | 2 | Deal 3 damage. |
| Empower | Spell | 1 | Give a minion +2/+2. |
| Insight | Spell | 3 | Draw 2 cards. |
| Barrage | Spell | 4 | Deal 2 damage to all enemy minions. |
| Purge | Spell | 5 | Destroy a minion. |
| Frost Shard | Spell | 2 | Deal 1 damage to a character and Freeze it. |
| Hush | Spell | 0 | Silence a minion. |

**Special**

| Card | Type | Cost | Text |
| --- | --- | --- | --- |
| The Coin | Special (not in decks; given to the second player) | 0 | Gain 1 Spirit this turn only. |

### 6.2 Ninja cards (`{ACCENT}` = violet smoke purple)

| Card | Type | Cost | Atk/HP | Text |
| --- | --- | --- | --- | --- |
| Shadow Initiate | Minion | 1 | 2/1 | Stealth |
| Kunai Runner | Minion | 2 | 3/2 | Rush. Last Breath: Add a Ninja Star to your hand. |
| Smoke Sentinel | Minion | 2 | 2/3 | Guard. Last Breath: Give a random friendly minion Stealth until your next turn. |
| Venomblade | Minion | 3 | 2/3 | Stealth. Poisonous |
| Trap Master | Minion | 3 | 3/4 | Kiai: Add a random Ninja Trap to your hand. |
| Shinobi Elite | Minion | 5 | 5/5 | Rush. Kiai: Give your other minions Stealth until your next turn. |
| Ninja Star | Spell | 1 | Deal 1 damage to two different random enemy characters. |
| Smoke Bomb | Spell | 2 | Give your hero and your minions Stealth until your next turn. |
| Venom Coat | Spell | 1 | Give a friendly minion +1 Attack and Poisonous. |
| Caltrops | Trap | 2 | When an enemy attacks this character, deal 4 damage to the attacker first. If it dies, the attack is cancelled. |
| Feint | Trap | 2 | When an enemy attacks this character, the attack hits another random enemy character instead. |
| Shoulder Throw | Trap | 2 | When an enemy minion attacks this character, cancel the attack and return the attacker to its owner's hand. |

### 6.3 Ronin cards (`{ACCENT}` = crimson red)

| Card | Type | Cost | Atk/HP | Text |
| --- | --- | --- | --- | --- |
| Sword Pupil | Minion | 1 | 1/2 | Duel |
| Ronin Duelist | Minion | 2 | 2/2 | Duel |
| Iron Retainer | Minion | 3 | 2/4 | Guard |
| Blade Rival | Minion | 3 | 3/2 | Duel. Victory: Gain +1/+1. |
| Masterless Samurai | Minion | 4 | 4/3 | Rush |
| Honor Guard | Minion | 5 | 4/6 | Guard |
| Kensei | Minion | 6 | 5/5 | Duel. Victory: Draw a card. |
| Slash | Spell | 2 | Deal 3 damage to a minion and 1 damage to the minions next to it. |
| Swallow Cut | Spell | 3 | Deal 2 damage to an enemy minion, then 2 damage to it again. |
| Reversal | Spell | 2 | Give a friendly minion +2 Attack this turn. It takes no damage while attacking this turn. |
| Challenge | Spell | 2 | Give a friendly minion +1/+2. Until your next turn, an enemy minion you choose can only attack it. |

### 6.4 Archer cards (`{ACCENT}` = deep forest green)

| Card | Type | Cost | Atk/HP | Text |
| --- | --- | --- | --- | --- |
| Apprentice Archer | Minion | 1 | 1/2 | Ranged |
| Bowman | Minion | 2 | 2/3 | Ranged |
| Spotter | Minion | 2 | 1/4 | Kiai: Enemy characters lose Stealth. |
| Longbowman | Minion | 3 | 3/3 | Ranged |
| Volley Archer | Minion | 4 | 2/5 | Ranged. Volley |
| Master Bowman | Minion | 6 | 4/7 | Ranged. Volley |
| Arrow Rain | Spell | 4 | Fire 6 arrows at random enemy minions. Each deals 1 damage. |
| Piercing Shot | Spell | 2 | Deal 4 damage to an enemy minion. Excess damage hits the enemy hero. |
| Pinning Arrow | Spell | 1 | Deal 1 damage to an enemy minion and Freeze it. |
| Quick Draw | Spell | 1 | Your Ranged minions finish reloading. |

### 6.5 Hero powers

| Hero power | Class | Cost | Text | `{ACCENT}` |
| --- | --- | --- | --- | --- |
| Vanish | Ninja | 1 | Give a friendly minion or your hero Stealth until your next turn. Your hero can't be chosen two turns in a row. | violet smoke purple |
| Katana Strike | Ronin | 2 | Your hero strikes: deal 1 damage to an enemy minion, or 2 damage to the enemy hero. A struck minion strikes back. | crimson red |
| Long Shot | Archer | 2 | Deal 2 damage to the enemy hero. | deep forest green |

### 6.6 Heroes (original designs, head-and-shoulders portraits)

| Hero | `{ACCENT}` |
| --- | --- |
| Ninja | violet smoke purple |
| Ronin | crimson red |
| Archer | deep forest green |
| Classless (Wanderer) | muted gold |

## 7. Counts

| Group | Minions | Spells | Traps | Special | Total |
| --- | --- | --- | --- | --- | --- |
| Neutral | 22 | 8 (classless mode only) | — | 1 (The Coin) | 31 |
| Ninja | 6 | 3 | 3 | — | 12 |
| Ronin | 7 | 4 | — | — | 11 |
| Archer | 6 | 4 | — | — | 10 |
| **Cards total** | 41 | 19 | 3 | 1 | **64** |
| Hero powers | | | | | 3 |
| Heroes | | | | | 4 |

When a card is added or renamed in `cards.json`, add its row and subject here in the same change.

# 15 — Card list and illustration prompts

**Status:** v1 (2026-11-29) · generated from `packages/cards/cards.json`, `hero-powers.json`, `classes.json` (64 cards, 3 class hero powers, 4 heroes).

Every illustration uses **one locked base prompt**. Each card only fills in two slots: its **subject** and its **accent colour**. Camera, framing, position, perspective, light, background, palette and motion direction are fixed in the base prompt and never change. That way a sword, a character and a spell all look like they belong to the same set.

## 1. Style direction

Inspired by the look of dark **1990s hand-drawn Japanese anime films** set in feudal Japan. Think lone wandering swordsmen, ninja and demons; bold ink lines, hard cel shadows, painted dusk skies, quiet tension before sudden violence.

- **Lines and shading:** bold, clean ink outlines; hard two-tone cel shading with deep black shadows; painted watercolour backgrounds; subtle film grain.
- **Palette:** muted indigo, slate grey, ochre and rust, plus **one accent colour per card** (§3).
- **Mood:** tense, quiet, dangerous. Violence is implied, never gory.

**Originality rules:**
- Never put the names of existing films, studios, directors or characters in a prompt.
- Never recreate an existing character's look. Every hero and minion is an original design.
- The prompts describe the style in general terms only.

## 2. Locked parameters (same for every card)

| Parameter | Value |
| --- | --- |
| Aspect ratio / size | Portrait 3:4, master 1536 × 2048 px; the card frame crops to the central area |
| Safe area | The whole focal subject sits inside the central 70% of the frame; nothing important at the edges |
| Focal subject | Exactly **one** focal subject (one character, one weapon, one effect, or one tight group for a throw) |
| Position | Subject centred; its bounding box spans about **65% of the frame height** and about 55% of the width |
| Characters | Framed from mid-thigh up; head in the upper third; body turned three-quarters to the **right** |
| Objects, weapons, spells | Same bounding box as a character's upper body, centred; shown at the peak moment (impact, release, burst) |
| Camera | Eye level with a slight low angle (≈ 10°), 50 mm lens look, no tilt, no fisheye, no top-down |
| Light | One hard key light from the **upper left**, a thin cool rim light from the right, dark vignette |
| Motion | All motion, wind, cuts and projectiles flow **from left to right** (cuts from upper left to lower right) |
| Background | Misty ink-wash feudal Japan landscape at dusk, soft and out of focus, horizon in the lower third, no other figures |
| Text | None: no letters, no readable characters, no logos, borders, frames or watermarks |

## 3. Accent colour by group

| Group | `{ACCENT}` |
| --- | --- |
| Neutral minions and spells, The Coin, classless hero | muted gold |
| Ninja cards, Vanish, Ninja hero | violet smoke purple |
| Ronin cards, Katana Strike, Ronin hero | crimson red |
| Archer cards, Long Shot, Archer hero | deep forest green |

The accent appears on **one** element only: a scarf, a glow, a slash trail, a feather, an aura.

## 4. Base prompt (use verbatim)

```
Card illustration for a dark feudal Japan card game. 1990s hand-drawn Japanese anime film style: bold clean ink outlines, hard two-tone cel shading with deep black shadows, painted watercolor background, subtle film grain. Muted palette of indigo, slate grey, ochre and rust, with a single {ACCENT} accent on one element only. Exactly one focal subject, centered, filling about 65% of the frame height, fully inside the central safe area, nothing cropped at the edges. Characters are framed from mid-thigh up, head in the upper third, body turned three-quarters to the right; objects and effects occupy the same centered area at the peak moment of action. Camera at eye level with a slight low angle, 50mm lens, no tilt. One hard key light from the upper left, thin cool rim light from the right, dark vignette. Background: misty ink-wash landscape of feudal Japan at dusk, soft and out of focus, horizon in the lower third, no other figures. All motion, wind, cuts and projectiles flow from left to right. Tense, quiet, dangerous mood; violence implied, no gore. Portrait 3:4. No text, no letters, no logos, no border, no frame, no watermark. Subject: {SUBJECT}
```

**Negative prompt** (if the tool supports one):

```
photorealistic, 3D render, CGI, modern clothing, chibi, cute, bright saturated colors, multiple focal subjects, crowd, cropped head, cut-off limbs, text, letters, readable characters, signature, watermark, frame, border, logo, extra fingers, deformed hands, gore, top-down view, fisheye, dutch angle, motion from right to left
```

**Rules for subject lines:**
- A subject line describes only **who or what**, the pose, the props and the effect.
- It never mentions camera, style, light, background or colours, apart from the accent element.
- Glowing seals and talismans are "abstract glyph-like symbols, no readable characters".

**Example, fully assembled (Kensei):** the base prompt with `{ACCENT}` = `crimson red` and `{SUBJECT}` = *A grey-haired sword saint in simple robes, eyes closed, calmly sheathing his katana as a single crimson petal drifts past.*

## 5. Workflow for consistent results

1. **Same everything.** Same image model and version, same base prompt word for word, same size, same negative prompt. Fix the seed if the tool allows it.
2. **Make anchor images first:** one minion (Ronin Duelist), one spell (Slash), one trap (Caltrops), one hero (Ronin hero). Iterate on the base prompt (never on the subject lines) until all four look like one set.
3. **Use the anchors as style references** (image or style reference feature) for every other card.
4. **Contact-sheet review.** Put all thumbnails side by side. Reject any image that breaks §2: wrong camera, light from the right, motion right to left, subject off-centre or too small, extra figures, text.
5. **Save** each image as `art/cards/<card_id>.webp` (heroes: `art/heroes/<class>.webp`; hero powers: `art/hero-powers/<id>.webp`). Keep a manifest with prompt, seed and model per file.

## 6. Card list and subjects

Columns: **Type** (Minion, Spell, Trap, Special), **Cost** in Spirit, **Atk/HP** for minions, the card text, and the **subject** that goes into `{SUBJECT}`.

### 6.1 Neutral cards (`{ACCENT}` = muted gold)

**Neutral minions** — usable by every class.

| Card | Type | Cost | Atk/HP | Text | Subject |
| --- | --- | --- | --- | --- | --- |
| Recruit | Minion | 1 | 1/2 | — | A young ashigaru foot soldier in a simple jingasa hat and padded armor, gripping a yari spear with both hands, nervous but determined. |
| Scout | Minion | 1 | 2/1 | — | A lean scout in dark travel clothes and straw sandals, crouched mid-step with a short blade, scanning ahead, scarf blowing. |
| Shrine Novice | Minion | 1 | 1/1 | Omamori | A young shrine maiden in white and red robes holding a small omamori charm before her, surrounded by a faint golden protective glow. |
| Wall Guard | Minion | 1 | 0/4 | Guard | A stocky foot soldier braced behind a tall iron-studded wooden mantlet shield, feet planted, immovable. |
| Raider | Minion | 2 | 3/2 | — | A scarred mountain bandit swinging a notched naginata, torn clothes, wild grin. |
| Sentry | Minion | 2 | 2/3 | Guard | A gate sentry in lamellar armor holding a long spear upright beside a wooden gate post with a paper lantern. |
| Spark Caller | Minion | 2 | 2/2 | Kiai: Deal 1 damage. | A wandering priest flicking a paper talisman that bursts into crackling golden sparks, abstract glyph-like symbols, no readable characters. |
| Quickblade | Minion | 2 | 2/1 | Rush | A young swordsman in mid-dash, katana drawn low, a blur of speed trailing behind him. |
| Martyr | Minion | 3 | 2/2 | Last Breath: Summon a 1/1 Recruit. | A wounded old soldier kneeling, gripping a torn war banner with a golden tassel, calm and ready to give his life. |
| Field Medic | Minion | 3 | 3/2 | Kiai: Restore 3 Health. | A traveling herbalist with a medicine box on her back, pressing a softly glowing golden poultice onto a bandage. |
| Charger | Minion | 3 | 3/1 | Charge | A mounted samurai on a charging warhorse, spear lowered, mane and golden pennant streaming. |
| Scholar | Minion | 3 | 2/3 | Kiai: Draw a card. | An elderly scholar with round spectacles reading an unrolled scroll by golden lamplight, ink brush in hand. |
| Bulwark | Minion | 4 | 3/5 | Guard | A massive warrior in heavy iron-plated armor behind a huge rectangular iron shield, a tetsubo club in his other hand. |
| Champion | Minion | 5 | 4/4 | Guard. Omamori | An armored general in an ornate crested helmet, katana held upright before his face, a golden charm-light shielding him. |
| Bomber | Minion | 5 | 4/4 | Last Breath: Deal 2 damage to all enemy minions. | A grinning demolition warrior with round black hand-bombs on a bandolier, one golden fuse sparking. |
| Brute | Minion | 6 | 6/7 | — | A hulking oni-masked brute carrying a spiked iron kanabo over his shoulder, heavy chains around his arms. |
| Colossus | Minion | 8 | 8/8 | Guard | A towering living temple guardian statue of weathered stone, fierce face, moss in its cracks, fists clenched, faint golden light in its eyes. |
| Twin Striker | Minion | 4 | 2/4 | Twin Strike | A swordswoman mid-spin with two short swords crossed in front of her. |
| Shade | Minion | 4 | 4/3 | Stealth | A faceless specter of black smoke in the shape of a samurai, pale golden eyes glowing in the dark. |
| Leech | Minion | 3 | 2/4 | Lifesteal | A pale gaunt yokai monk with long fingers drawing a thin golden mist of life energy from the air toward his open palm. |
| Viper | Minion | 2 | 1/2 | Poisonous | A huge coiled pit viper with dark scales rearing to strike, fangs glistening with venom, golden eyes. |
| Adept | Minion | 3 | 2/3 | Spell Damage +1 | A mystic in a tall black court hat surrounded by floating paper talismans with glowing golden abstract glyph-like symbols, no readable characters. |

**Neutral spells** — classless mode only; class decks use class spells.

| Card | Type | Cost | Text | Subject |
| --- | --- | --- | --- | --- |
| Spark | Spell | 1 | Deal 2 damage to a minion. | A single paper talisman exploding into a burst of golden sparks, abstract glyph-like symbols, no readable characters. |
| Bolt | Spell | 2 | Deal 3 damage. | A jagged golden lightning bolt cracking diagonally through a floating paper talisman. |
| Empower | Spell | 1 | Give a minion +2/+2. | A clenched armored fist wrapped in a swirling golden aura of abstract glyph-like symbols, no readable characters. |
| Insight | Spell | 3 | Draw 2 cards. | An unrolled scroll floating in the air, ink lifting off the paper and forming a glowing golden eye shape. |
| Barrage | Spell | 4 | Deal 2 damage to all enemy minions. | A volley of flaming arrows with golden fire arcing across the sky in a wide sweep. |
| Purge | Spell | 5 | Destroy a minion. | A black ink seal circle with a thin golden rim spreading across the ground, dissolving everything inside into drifting ash. |
| Frost Shard | Spell | 2 | Deal 1 damage to a character and Freeze it. | A long jagged shard of pale ice flying through the air, frost crystals and a golden glint trailing behind it. |
| Hush | Spell | 0 | Silence a minion. | A paper seal pressed onto a bronze temple bell, the bell's ripples of sound frozen still in the air, a golden thread binding it. |

**Special**

| Card | Type | Cost | Text | Subject |
| --- | --- | --- | --- | --- |
| The Coin | Special (not in decks; given to the second player) | 0 | Gain 1 Spirit this turn only. | An old bronze coin with a square hole spinning in the air, catching a single golden glint. |

### 6.2 Ninja cards (`{ACCENT}` = violet smoke purple)

| Card | Type | Cost | Atk/HP | Text | Subject |
| --- | --- | --- | --- | --- | --- |
| Shadow Initiate | Minion | 1 | 2/1 | Stealth | A young shinobi in dark indigo garb half-hidden in shadow, only the eyes visible, a short tanto drawn, a wisp of violet smoke at the shoulder. |
| Kunai Runner | Minion | 2 | 3/2 | Rush. Last Breath: Add a Ninja Star to your hand. | A masked ninja sprinting low across a tiled rooftop, a kunai in one hand, throwing stars at the belt, violet scarf streaming. |
| Smoke Sentinel | Minion | 2 | 2/3 | Guard. Last Breath: Give a random friendly minion Stealth until your next turn. | A broad-shouldered ninja standing guard inside a ring of swirling violet smoke, arms crossed, a ninjato on his back. |
| Venomblade | Minion | 3 | 2/3 | Stealth. Poisonous | A kunoichi stepping out of shadow with a slim blade dripping poison, violet smoke curling from the blade. |
| Trap Master | Minion | 3 | 3/4 | Kiai: Add a random Ninja Trap to your hand. | A grizzled ninja craftsman with a tool belt kneeling to set a hidden tripwire and spike trap, a violet-glowing wire in his hands. |
| Shinobi Elite | Minion | 5 | 5/5 | Rush. Kiai: Give your other minions Stealth until your next turn. | An elite shinobi commander in dark lacquered armor with a violet-lined cloak, ninjato drawn, smoke curling around his feet. |
| Ninja Star | Spell | 1 | Deal 1 damage to two different random enemy characters. | Two spinning steel throwing stars in flight, sharp violet motion trails behind them, sparks at the edges. |
| Smoke Bomb | Spell | 2 | Give your hero and your minions Stealth until your next turn. | A small black smoke bomb bursting into a large billowing cloud of grey and violet smoke. |
| Venom Coat | Spell | 1 | Give a friendly minion +1 Attack and Poisonous. | A ninjato blade being coated in glistening poison that drips from its edge, a violet sheen on the steel. |
| Caltrops | Trap | 2 | When an enemy attacks this character, deal 4 damage to the attacker first. If it dies, the attack is cancelled. | Iron caltrop spikes bursting up out of wooden floorboards in a sudden spray of splinters, a violet glint on the points. |
| Feint | Trap | 2 | When an enemy attacks this character, the attack hits another random enemy character instead. | A ninja dissolving into a violet smoky afterimage as a blade passes through it, the real ninja reappearing a step to the right. |
| Shoulder Throw | Trap | 2 | When an enemy minion attacks this character, cancel the attack and return the attacker to its owner's hand. | A ninja catching an armored attacker mid-lunge and flipping him over the shoulder from left to right, a violet sash whipping through the air. |

### 6.3 Ronin cards (`{ACCENT}` = crimson red)

| Card | Type | Cost | Atk/HP | Text | Subject |
| --- | --- | --- | --- | --- | --- |
| Sword Pupil | Minion | 1 | 1/2 | Duel | A teenage sword student in a plain training gi holding a wooden practice sword in a careful guard stance, a crimson headband. |
| Ronin Duelist | Minion | 2 | 2/2 | Duel | A lone ronin in a worn haori, hand on the katana hilt in a quick-draw stance, eyes narrowed, a crimson cord on the scabbard. |
| Iron Retainer | Minion | 3 | 2/4 | Guard | A loyal retainer in heavy dark iron armor with crimson lacing, katana planted point-down before him, standing firm. |
| Blade Rival | Minion | 3 | 3/2 | Duel. Victory: Gain +1/+1. | A cocky young swordsman pointing his katana forward in open challenge, crimson headband streaming. |
| Masterless Samurai | Minion | 4 | 4/3 | Rush | A rugged masterless samurai mid-charge, katana raised overhead for a downward cut, a frayed straw hat flying off, crimson sash. |
| Honor Guard | Minion | 5 | 4/6 | Guard | A veteran guard in crimson-laced armor holding a long nodachi across his chest, unwavering. |
| Kensei | Minion | 6 | 5/5 | Duel. Victory: Draw a card. | A grey-haired sword saint in simple robes, eyes closed, calmly sheathing his katana as a single crimson petal drifts past. |
| Slash | Spell | 2 | Deal 3 damage to a minion and 1 damage to the minions next to it. | A katana cutting through the air in a wide diagonal arc from upper left to lower right, a bright crimson slash trail behind the blade. |
| Swallow Cut | Spell | 3 | Deal 2 damage to an enemy minion, then 2 damage to it again. | A single katana frozen mid-motion with two curved crimson slash trails, one cutting down and one rising back up, like a swallow's flight. |
| Reversal | Spell | 2 | Give a friendly minion +2 Attack this turn. It takes no damage while attacking this turn. | Two katana blades meeting at the centre, sparks bursting at the contact point, the right-hand blade turning the strike aside, a crimson flash. |
| Challenge | Spell | 2 | Give a friendly minion +1/+2. Until your next turn, an enemy minion you choose can only attack it. | A katana planted upright in the ground before a tall crimson challenge banner snapping in the wind, autumn leaves swirling. |

### 6.4 Archer cards (`{ACCENT}` = deep forest green)

| Card | Type | Cost | Atk/HP | Text | Subject |
| --- | --- | --- | --- | --- | --- |
| Apprentice Archer | Minion | 1 | 1/2 | Ranged | A young apprentice archer drawing a short practice bow, focused, a green feather on the arrow. |
| Bowman | Minion | 2 | 2/3 | Ranged | A foot-soldier bowman drawing a tall asymmetric longbow, arrow nocked, steady breath, green-fletched arrows in the quiver. |
| Spotter | Minion | 2 | 1/4 | Kiai: Enemy characters lose Stealth. | A lookout on a wooden watchtower platform shading his eyes with one hand, a signal horn with a green cord at his hip. |
| Longbowman | Minion | 3 | 3/3 | Ranged | A seasoned archer at full draw with a very tall longbow, aiming far to the right, green-laced armor. |
| Volley Archer | Minion | 4 | 2/5 | Ranged. Volley | An archer releasing three arrows at once from a wide bow, the arrows fanning apart to the right with green trails. |
| Master Bowman | Minion | 6 | 4/7 | Ranged. Volley | A master archer in green-laced armor at full draw on a cliff edge, a quiver full of feathered arrows on his back. |
| Arrow Rain | Spell | 4 | Fire 6 arrows at random enemy minions. Each deals 1 damage. | Dozens of arrows falling from a dark sky in dense diagonal lines from upper left to lower right, faint green trails. |
| Piercing Shot | Spell | 2 | Deal 4 damage to an enemy minion. Excess damage hits the enemy hero. | A single arrow punching straight through a wooden shield from left to right, splinters bursting outward, a green streak behind it. |
| Pinning Arrow | Spell | 1 | Deal 1 damage to an enemy minion and Freeze it. | An arrow driven into frozen ground, ice crystals spreading in a star pattern around it, green fletching. |
| Quick Draw | Spell | 1 | Your Ranged minions finish reloading. | A gloved hand pulling three green-fletched arrows from a quiver in one fast blur of motion. |

### 6.5 Hero powers

| Hero power | Class | Cost | Text | `{ACCENT}` | Subject |
| --- | --- | --- | --- | --- | --- |
| Vanish | Ninja | 1 | Give a friendly minion or your hero Stealth until your next turn. Your hero can't be chosen two turns in a row. | violet smoke purple | A ninja dissolving into swirling violet smoke, only the outline of the figure remaining. |
| Katana Strike | Ronin | 2 | Your hero strikes: deal 1 damage to an enemy minion, or 2 damage to the enemy hero. A struck minion strikes back. | crimson red | A katana slashing diagonally from upper left to lower right, a bright crimson cut line hanging in the air. |
| Long Shot | Archer | 2 | Deal 2 damage to the enemy hero. | deep forest green | A long arrow in flight high over a misty valley, flying left to right, a thin green trail behind it. |

### 6.6 Heroes (original designs)

| Hero | `{ACCENT}` | Subject |
| --- | --- | --- |
| Ninja | violet smoke purple | A legendary ninja master in dark grey garb with a half-face mask, a violet scarf trailing in the wind, holding a ninjato in a reverse grip, calm and lethal. |
| Ronin | crimson red | A battle-worn ronin in his forties with a short neat beard and a scar across the chin, grey-streaked hair tied in a topknot, a faded crimson haori over plain armor, katana resting on his shoulder. |
| Archer | deep forest green | A sharp-eyed huntress in brown hunter's armor with green lacing, a feathered quiver on her back, holding a tall longbow at rest. |
| Classless (Wanderer) | muted gold | A nameless traveler in a wide straw hat and plain grey cloak, face in shadow, a walking staff with a small golden bell. |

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

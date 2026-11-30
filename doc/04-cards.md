# 04 — Cards

Cards are data. A **card definition** is what is printed; a **card instance** is the live copy in a game. New cards should need new data, not new engine code, whenever the effect language can express them.

## 1. Card definition (stored in `packages/cards/cards.json`)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | string, snake_case | yes | Stable forever; used in decks, logs, saves |
| `name` | string | yes | Original name, never a Hearthstone name |
| `class` | `neutral`, `ninja`, `ronin`, `archer` | no (default `neutral`) | A class card is only legal in decks of its class; neutral spells are only legal in classless decks |
| `type` | `minion`, `spell` or `trap` | yes | Weapons/heroes are out of scope |
| `cost` | integer 0–10 | yes | |
| `attack` | integer ≥ 0 | minions | |
| `health` | integer ≥ 1 | minions | |
| `keywords` | list of keyword ids | yes (may be empty) | `guard`, `charge`, `rush`, `omamori`, `twin_strike`, `stealth`, `lifesteal`, `poisonous`, `spell_damage` (with amount), `duel`, `ranged`, `volley` |
| `text` | string | yes | Exactly what the card shows |
| `effects` | list of effects | yes (may be empty) | See section 3 |
| `collectible` | boolean | yes | `false` for The Coin and summoned tokens |
| `targeting` | `none`, `required`, `optional_if_any`, `optional` | yes | `required` for targeted spells and Traps; `optional_if_any` for targeted Kiai; `optional` for Duel |
| `validTargets` | target filter | when targeting ≠ none | e.g. `any_character`, `any_minion`, `enemy_minion`, `friendly_minion`, `enemy_character`, `friendly_character` |
| `secondTargets` | target filter | no | Spells with two targets (Challenge) |
| `trapTrigger` | `any_attack` or `minion_attack` | Traps | Which attacks trigger it |
| `fx` | hit-effect style | class cards | `13-classes.md` §11.6; neutral default is `blunt` (minions) or `magic` (spells) |

Hero powers (`hero-powers.json`), classes (`classes.json`) and class decks (`decks/<class>.json`, with a `class` field) are data too.

Validate the whole file at load time with a schema (e.g. Zod); invalid data must fail the build.

## 2. Card instance (inside game state)

| Field | Notes |
| --- | --- |
| `uid` | Unique per game |
| `cardId` | Points to the definition |
| `owner` | 0 or 1 |
| `zone` | `deck`, `hand`, `board`, `trap`, `graveyard` |
| `attack`, `health`, `maxHealth` | Current values after buffs and damage |
| `keywords` | Current set (after buffs and Silence) |
| `enchantments` | List of applied changes (e.g. +2/+2 from Empower), so Silence can remove them |
| `attacksThisTurn` | |
| `summoningSick` | |
| `frozen`, `frozenAtTurnStart` | |
| `silenced` | |
| `tempKeywords` | Keywords that expire at the start of a player's turn |
| `trapUid`, `faceDown` | Attached Trap; whether a Trap is still hidden |
| `reloading`, `reloadingAtTurnStart`, `noDamageWhileAttacking` | Ranged and Reversal state |
| `playOrder` | Set when entering the board |

## 3. Effect language

An effect = **trigger** + **action** + **target selector** (+ optional amount / card id).

| Part | Allowed values |
| --- | --- |
| Trigger | `kiai`, `last_breath`, `on_cast` (spells), `start_of_turn`, `end_of_turn`, `on_enemy_attack` (Traps), `victory`, `hero_power` |
| Action | `damage(n)`, `heal(n)`, `draw(n)`, `summon(cardId)`, `buff(attack, health)`, `give_keyword(k)`, `destroy`, `gain_spirit_this_turn(n)`, `freeze`, `silence`, `challenge`, `return_to_hand`, `remove_keyword(k)`, `give_keyword_until_next_turn(k)`, `multi_hit(hits, damage)`, `redirect_attack`, `ready`, `add_card(cardId)`, `add_random_card(type, class)` |
| Target selector | `chosen`, `self`, `friendly_hero`, `enemy_hero`, `all_enemy_minions`, `all_friendly_minions`, `all_minions`, `all_enemies`, `random_enemy_minion`, `random_enemy_character`, `adjacent_minions`, `adjacent_to_chosen`, `other_friendly_minions`, `random_friendly_minion`, `friendly_ranged_minions`, `two_random_enemy_characters`, `attacker` (Traps) |

Rules:
- Effects on one card resolve in the order listed.
- `chosen` uses the target picked when the card was played.
- Spell `damage` adds Spell Damage (rules §10).
- Anything the language cannot express gets a **named script** in the engine, registered by card id, with its own tests. Keep scripts rare (today: Piercing Shot, Reversal).

## 4. Initial card set (25 + The Coin)

| # | id | Name | Cost | Type | Atk/HP | Keywords | Text | Wave | Tests mechanic |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | recruit | Recruit | 1 | Minion | 1/2 | — | — | MVP | Vanilla stats |
| 2 | scout | Scout | 1 | Minion | 2/1 | — | — | MVP | Trades |
| 3 | shieldling | Shrine Novice | 1 | Minion | 1/1 | Omamori | Omamori | MVP | Shield pop |
| 4 | wall_guard | Wall Guard | 1 | Minion | 0/4 | Guard | Guard | MVP | Guard, 0-attack minion |
| 5 | raider | Raider | 2 | Minion | 3/2 | — | — | MVP | Vanilla stats |
| 6 | sentry | Sentry | 2 | Minion | 2/3 | Guard | Guard | MVP | Guard |
| 7 | spark_caller | Spark Caller | 2 | Minion | 2/2 | — | Kiai: Deal 1 damage. | MVP | Targeted Kiai (`optional_if_any`, any character) |
| 8 | quickblade | Quickblade | 2 | Minion | 2/1 | Rush | Rush | MVP | Rush rules |
| 9 | martyr | Martyr | 3 | Minion | 2/2 | — | Last Breath: Summon a 1/1 Recruit. | MVP | Last Breath summon, board position |
| 10 | field_medic | Field Medic | 3 | Minion | 3/2 | — | Kiai: Restore 3 Health. | MVP | Healing cap |
| 11 | charger | Charger | 3 | Minion | 3/1 | Charge | Charge | MVP | Charge to hero |
| 12 | scholar | Scholar | 3 | Minion | 2/3 | — | Kiai: Draw a card. | MVP | Draw, burn, fatigue |
| 13 | bulwark | Bulwark | 4 | Minion | 3/5 | Guard | Guard | MVP | Big Guard |
| 14 | twin_striker | Twin Striker | 4 | Minion | 2/4 | Twin Strike | Twin Strike | Wave 2 | Two attacks |
| 15 | shade | Shade | 4 | Minion | 4/3 | Stealth | Stealth | Wave 2 | Stealth targeting |
| 16 | champion | Champion | 5 | Minion | 4/4 | Guard, Omamori | Guard. Omamori | MVP | Keyword stacking |
| 17 | bomber | Bomber | 5 | Minion | 4/4 | — | Last Breath: Deal 2 damage to all enemy minions. | MVP | Death chains |
| 18 | brute | Brute | 6 | Minion | 6/7 | — | — | MVP | Late game |
| 19 | colossus | Colossus | 8 | Minion | 8/8 | Guard | Guard | MVP | Top of curve |
| 20 | spark | Spark | 1 | Spell | — | — | Deal 2 damage to a minion. | MVP | Required target, minions only |
| 21 | bolt | Bolt | 2 | Spell | — | — | Deal 3 damage. | MVP | Required target, any character |
| 22 | empower | Empower | 1 | Spell | — | — | Give a minion +2/+2. | MVP | Buffs, Silence later |
| 23 | insight | Insight | 3 | Spell | — | — | Draw 2 cards. | MVP | Multi-draw, burn |
| 24 | barrage | Barrage | 4 | Spell | — | — | Deal 2 damage to all enemy minions. | MVP | Area damage, multi-death |
| 25 | purge | Purge | 5 | Spell | — | — | Destroy a minion. | MVP | Destroy ignores Omamori |
| — | the_coin | The Coin | 0 | Spell | — | — | Gain 1 Spirit this turn only. | MVP | Given to second player; `collectible: false` |

Wave-2 cards to add in phase 6 (to cover the remaining wave-2 keywords):

| id | Name | Cost | Type | Atk/HP | Text | Tests |
| --- | --- | --- | --- | --- | --- | --- |
| frost_shard | Numbing Dart | 2 | Spell | — | Deal 1 damage to a character and Paralyze it. | Paralyze timing |
| hush | Hush | 0 | Spell | — | Silence a minion. | Silence rules |
| leech | Leech | 3 | Minion | 2/4 | Lifesteal | Lifesteal |
| viper | Viper | 2 | Minion | 1/2 | Poisonous | Poisonous vs Omamori |
| adept | Adept | 3 | Minion | 2/3 | Spell Damage +1 | Spell Damage stacking |

## 5. Starter deck (`packages/cards/decks/starter.json`)

2 copies each of cards 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 16, 20, 21, 24 (30 cards).

Spirit curve: 8 cards at cost 1, 10 at cost 2, 6 at cost 3, 4 at cost 4, 2 at cost 5.

Both the player and the computer use this deck in iteration 1. Mirror matches make balance problems easy to spot.

## 6. Card view

The card face shows, and nothing else:
- A background colour per class (neutral blue, Ninja purple, Ronin red, Archer green), with a shade per card type
- Cost (top-left, in a circle)
- Name (centre band)
- Type line (`Minion` / `Spell`, with the class: `Ninja Trap`)
- Rules text (centre, wraps, keywords in bold)
- Attack (bottom-left) and health (bottom-right) for minions
- A band on top in the class colour. Its pattern is unique to each class and type, and its lower edge shows the type: straight = minion, scalloped = spell, saw-toothed = Trap
- With a picture (`card-art.ts`): the picture instead of the pattern, with the name on it and a rim in the class colour; its lower edge shows the type in the same way. On the board the picture fills the whole minion. Cards without a picture keep the patterned band
- Icon badges on the top edge for keywords, Kiai, Last Breath and turn triggers (owner request)

On the board, a minion shows attack, health, and keyword indicators (Guard = thick border, Omamori = gold glow ring and a charm pouch badge, Stealth = faded, Paralyzed = blue tint), plus an icon badge on its top edge for every keyword, Last Breath, turn trigger, Paralyzed, Challenged and Silenced. Damaged health shows in red, buffed stats in green.

Colours: raw values only in `packages/client/src/board/palette.ts`, each once; everything else uses the names in `theme.ts` or the CSS variables made from it. Card backs are pictures (`assets/images/card-backs`, made into `assets/webp/card-backs` by `pnpm images card-backs`; listed in `card-backs.ts`); the player chooses one on the class screen, the computer gets a random other one, and a back never depends on the card.

Pictures are grouped by owner: `assets/images/heroes/<class>/` holds `portrait`, `power` and the folders `minions`, `spells` and `traps`; `assets/images/neutral/` holds the neutral cards' `minions` and `spells`; `boards` and `card-backs` stand beside them. A card's file has the card's name (`Kunai Runner` = `kunai-runner.jpeg`; test enforced). `pnpm images` makes the WebP copies of new and changed pictures (`pnpm images heroes/ninja`: only of that folder; `--force`: of all). Add an entry to `FOCUS` in `card-art.ts` if the default crop does not suit a picture.

The table is a painted board (`assets/images/boards`, made into `assets/webp/boards` by `pnpm images boards`; listed in `boards.ts`), chosen on the class screen and placed so its row of stones lies on the divider (`table-layout.ts`); mirrored copies fill screens that are not 16:9 (`table.ts`). If it cannot be loaded, the tatami tile is drawn instead (`tatami.ts`). Petals fall behind the main menu and the class screen (`petals.ts`, CSS only, off with reduced motion). Menu buttons and class panels reuse the card tops.

## 7. Balance process

- Run at least 10,000 bot-vs-bot games after each card change (`tools/simulate`).
- Report: win rate by first/second player, average game length, how often each card is played and its win rate when played.
- First-player win rate should stay close to 50%; adjust The Coin or card costs if not.

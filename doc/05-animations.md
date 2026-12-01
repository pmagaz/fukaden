# 05 — Animations

Every engine event maps to one GSAP timeline. An **animation queue** plays them in order. The rules never wait for animations; animations only show what already happened.

## 1. Animation queue

- Input: the ordered event list returned by the engine (already filtered for the local player).
- For each event, build a GSAP timeline with the builder registered for that event type and wait for it to finish.
- While the queue is playing in the player's own turn, the player can only attack: the attack counts at once and its animation joins the queue, so attacks can be given one after the other without waiting (`usable-actions.ts`). Everything else is locked until the queue is empty.
- Consecutive events that belong together play **in parallel** (e.g. area damage on 5 minions = 5 damage splashes at once; deaths from one death check = one group). Exception: a minion's strike-back against a hero strike (Katana Strike) plays after the strike.
- Global speed setting: 0.5×, 1×, 1.5×, 2× (applied as GSAP time scale). "Skip" jumps to the end of the queue and renders the final view.
- Reduced motion (OS setting or in-game toggle): no shakes, no particles, shorter fades.
- After the queue finishes, re-render the board from the latest player view to correct any drift.
- Every event type must have a builder. A missing builder is a test failure.

## 2. Event → animation map

Durations are **starting values** at 1× speed; tune by feel.

| Event | Animation | Start duration |
| --- | --- | --- |
| `GameStarted` | Nothing: the board has been there since the mulligan | 0 ms |
| Mulligan screen | Starting cards fan out large in the centre; selected cards marked; replaced cards fly to the deck, and only then the new ones fly to their places | 800 ms |
| `TurnStarted` | "Your turn" / "Opponent's turn" banner scales in and out; End Turn button changes state. The player's own turn starts with the `endTurn` sound; the End Turn button itself plays `select` | 900 ms |
| `SpiritChanged` | Spirit gems fill (or empty) one by one with a small stagger | 300 ms |
| `CardDrawn` (own) | Card back leaves the deck pile, travels to the hand, flips face up mid-way; hand re-fans | 450 ms |
| `CardDrawn` (opponent) | Card back travels from their deck to their hand | 350 ms |
| `CardGenerated` | Card appears with a shimmer above the hand, then slides in | 500 ms |
| `CardBurned` | Card shown large near the deck, then burns away (dissolve + particles) | 900 ms |
| `FatigueDamage` | Empty deck shakes; fatigue number appears; hero takes damage | 700 ms |
| `CardPlayed` (opponent) | Card flies from their hand to the centre and is shown face up briefly | 600 ms |
| `MinionSummoned` | Card shrinks into a minion token, drops onto its slot with overshoot, small board shake, dust particles; neighbours slide apart before it lands | 450 ms |
| `SpellCast` | Card grows in the centre, then dissolves; a projectile flies along a curved path to the target | 600 ms |
| `KiaiTriggered` / `LastBreathTriggered` | Source pulses; icon flash | 250 ms |
| `HeroPowerUsed` | Hero power button flips; the hit uses the power's `fx` style | 400 ms |
| `AttackDeclared` | No card ever flies into its target. The attacker lifts a little in place with a glint of steel; its weapon does the hit (`DamageDealt`). Ranged minions stay in place and loose an arrow. A hero (Katana Strike) stays in place and draws its blade | 550 ms |
| `DamageDealt` | Hit effect of the source's `fx` style, then on impact: damage splash with the number pops and fades; health text flashes red | 500 ms |
| `Healed` | Green splash with the number; health text flashes green | 450 ms |
| `OmamoriBroken` | The charm breaks: gold ring and fragments. An attack that it absorbs is still heard, as a light hit | 300 ms |
| `StatsChanged` | Stat numbers pop; buffed values turn green | 300 ms |
| `KeywordChanged` | Keyword indicator appears or fades | 250 ms |
| `Frozen` / `Thawed` | Paralyzed: blue tint in / out | 300 ms |
| `Silenced` | Card text greys out; indicators fade | 400 ms |
| `MinionDied` | Desaturate, crack/dissolve, shrink; neighbours close the gap | 500 ms |
| `TrapAttached` | Face-down card shrinks into a shuriken token on the host | 300 ms |
| `TrapTriggered` | Token flips face up and is shown large beside the board | 1200 ms |
| `TrapDestroyed` | Token bursts, still face-down | 300 ms |
| `AttackRedirected` | Smoke after-image; the attacker veers to the new target | 350 ms |
| `AttackCancelled` | "Cancelled"; the attacker goes home | 400 ms |
| `MinionReturnedToHand` | Thrown in an arc to its owner's hand | 650 ms |
| `FightStarted` | Both minions stay in place and lift; their blades clash between them, and are heard | 600 ms |
| `ChallengeChanged` | A red spark flies from the challenger, "Challenged!"; a war banner badge stays on the minion | 900 ms |
| `VictoryTriggered` | "Victory!" and a glow on the winner | 600 ms |
| `ReloadChanged` | Reload icon appears, or "Ready" | 300 ms |
| `TurnEnded` | End Turn button press feedback | 150 ms |
| `GameOver` | Losing hero cracks and explodes; victory/defeat screen | 1500 ms |

## 3. Interaction animations (not engine events)

| Interaction | Behaviour |
| --- | --- |
| Hand layout | Cards on an arc; overlap grows as the hand fills |
| Hover a hand card | Card scales up and rises fully into view; neighbours spread apart |
| Keep and start | The button is pressed in, the starting hand closes at once, and the board plays the replaced cards going back to the deck and the first turn |
| Hover an icon, rules text or Trap | A tooltip beside the card explains it (texts in `board/card-terms.ts`). An icon explains itself, the rules text explains every keyword in it; your own Trap shows its card, the rival's stays hidden. Also in the mulligan, for the hero powers and on keyboard focus (mulligan). Hidden while dragging |
| Cards played | List of miniatures at the left of the board, newest first, five visible and the older ones by scrolling, exactly as high as the two decks together; blue edge = yours, red edge = the rival's. A card enters it when its animation has played. Hover or keyboard focus shows it large. The × on its corner hides the list, an arrow brings it back (remembered). The rival's Trap shows its back until it triggers |
| Playable cards | Glow outline (from `getLegalActions`) |
| Nothing left to do | No card, attack or hero power can be used: the End Turn button glows and pulses |
| Turn clock | Bar and seconds under the End Turn button; red for the last 10 seconds. On the player's own turn the End Turn sound plays on each of the last 5 seconds. Nothing stops while the page is hidden (another tab or desktop): music, clock, animations and sounds go on |
| Drag a card | Card follows the pointer and bends softly like a sheet of paper, lagging behind the hand and swinging flat when it stops (`paper.ts`, `bent-card.ts`; with reduced motion it only tilts). The rival's card bends the same way from its hand to the table; board shows an insertion gap for minions |
| Invalid drop | Card springs back to the hand (elastic ease) |
| Targeting | Arrow from source to pointer, straight ahead and curving gradually towards the sides, redrawn each frame; valid targets highlight; invalid targets dim |
| Lethal aim | Targets that the chosen attack, spell or power would kill tremble, glow red and show a skull; the arrow turns red. Anything else that would die with the target under the pointer (the attacker, neighbours) is marked too |
| Hero power | Chosen on the press: drag to the target and release, or release and click the target. Released over nothing, it stays chosen; another press on it puts it back |
| Attack drag | Same arrow from attacker; Guard minions pulse if they must be attacked |
| Opponent hover | Opponent's hand cards wiggle slightly while the computer "thinks" |

## 4. Look and feel rules

- **Hit effects match the attack.** A sword leaves a slash line in the direction of the swing (horizontal, vertical or diagonal), a thrown star leaves a sharp impact burst, an arrow arcs and sticks, poison drips, magic bursts. Plain neutral minion attacks use a round shockwave. Full table: `13-classes.md` §11.6.
- The damage number appears on the impact frame, never before the hit lands.
- **Hits draw blood** from half-way through the stroke of a cut (a blow: half-way through the knock; an arrow or thrown star: right after it lands, also from spells, as the blades of Slash and Swallow Cut). *Heroes* (hero powers) spray it sideways in smooth drops, left to right or right to left, following the hit (a katana's always to the left, the side to which its curved cut bulges): light for 1 damage, medium for 2, heavy for 3 or more or a kill; a minion that survives bleeds only half as much as the light spray, with the light blood sound of minions. *Minions* (attacking, striking back, fighting) only fling a few small drops: along the line of a cut as the blade passes, or away from a blow; always less than a hero's light spray. A minion killed by an attack (or by anything else that draws blood like a minion) also lets go a soft spray as it comes apart: smaller than the hero's and the other way. Every one is made anew. Under the cut and the number. Own drawing in `board/blood.ts`; none from other spells, Traps and magic, none with reduced motion.

- Use one easing family consistently (e.g. power curves for travel, back/elastic only for landings and springs).
- Anticipation before big moves (attack wind-up, card lift).
- Screen shake only for big hits (≥ 5 damage) and deaths of big minions; keep it short.
- Particles capped per effect; pool them.
- Text must stay sharp: set Pixi resolution to the device pixel ratio with auto density; use bitmap text for numbers.
- The computer waits ~0.5–1 s between its actions so the player can follow.

## 5. Test approach

- Unit test: every event type has a registered timeline builder.
- Snapshot test: a fixed event list produces timelines with the expected total durations.
- End-to-end: a scripted game runs to the end at 2× speed with no errors and no stuck input lock.

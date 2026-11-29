# 11 — Glossary

| Term | Meaning |
| --- | --- |
| Action | A player's request to the engine: Mulligan, PlayCard, Attack, HeroPower, EndTurn, Concede |
| Animation queue | Client module that plays engine events one timeline at a time and locks input meanwhile |
| Authoritative server | Server that runs the rules and decides what is legal; clients only send intents |
| Kiai | Effect that runs when a minion is played from hand |
| Board | The 7 minion slots per player |
| Burn (overdraw) | Drawing with a full hand: the card is shown and destroyed |
| Card definition | Printed card data (`cards.json`) |
| Card instance / entity | A live copy of a card in a game, with a `uid` |
| Character | A minion or a hero |
| D1 / D2 | Decisions: engine language (decided: TypeScript) / iteration-2 server stack (pending) |
| Last Breath | Effect that runs when a minion dies |
| Death check | The step that removes dead minions and resolves Last Breaths (`01-game-rules.md` §9) |
| Determinism | Same seed + same actions → same game, always |
| Determinization | AI technique: guess hidden cards, then search as if they were known |
| Event | What the engine reports happened (e.g. DamageDealt); drives animations |
| Fatigue | Damage taken when drawing from an empty deck (1, 2, 3 …) |
| Gate | Checklist that must pass before the next phase starts |
| GameConnection | Client interface to the engine: local (iteration 1) or server (iteration 2) |
| Hero power | Once-per-turn ability; iteration 1: Jab (2 spirit, deal 1 damage) |
| Intent | An action sent by the client, not yet validated |
| Keyword | Bold rule word on a card (Guard, Rush, …) |
| MCTS | Monte Carlo Tree Search, a search algorithm used for the Hard bot |
| Mulligan | Replacing starting cards before turn 1 |
| Player view | The game state as one player is allowed to see it |
| Play order | Order in which minions entered the board; used to order deaths and triggers |
| Seed | Number that fixes all randomness in a game |
| Summoning sick | A minion that entered the board this turn and cannot attack (unless Charge/Rush) |
| The Coin | 0-cost spell given to the second player: +1 spirit this turn |
| Wave (MVP / 2) | Groups of keywords added in phase 2 (MVP) and phase 6 (wave 2) |
| WebAssembly (WASM) | Format that lets Rust code run in the browser and in Node |
| Class | Ninja, Ronin or Archer: sets the hero power, class mechanics and which class cards a deck may use (`13-classes.md`) |
| Challenge | Ronin spell: an enemy minion can only attack the minion that challenged it until the Ronin's next turn |
| Duel | Ronin keyword: when played, may fight an enemy minion; ignores Guard and Traps |
| Fight | Two minions deal their Attack to each other at once; not an attack |
| Guard | Enemies must attack a Guard minion first (called Taunt before phase 6b) |
| Katana Strike | Ronin hero power: 1 damage to a minion or 2 to the hero; a minion that survives strikes back |
| Long Shot | Archer hero power: 2 damage to the enemy hero only |
| Omamori | Shrine charm on a minion: absorbs one hit completely, then breaks (called Divine Shield before) |
| Ranged | Archer keyword: the defender doesn't strike back; the minion then Reloads |
| Reload | After a Ranged minion attacks, it skips its owner's next turn of attacking |
| Trap | Ninja card type attached face-down to a friendly character; triggers on enemy attacks |
| Vanish | Ninja hero power: Stealth to a friendly minion or the hero until your next turn |
| Victory | Ronin effect that resolves when this minion wins its Duel |
| Volley | Archer keyword: an attack on a minion also hits the minions next to it |

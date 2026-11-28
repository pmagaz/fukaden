# 11 — Glossary

| Term | Meaning |
| --- | --- |
| Action | A player's request to the engine: Mulligan, PlayCard, Attack, HeroPower, EndTurn, Concede |
| Animation queue | Client module that plays engine events one timeline at a time and locks input meanwhile |
| Authoritative server | Server that runs the rules and decides what is legal; clients only send intents |
| Battlecry | Effect that runs when a minion is played from hand |
| Board | The 7 minion slots per player |
| Burn (overdraw) | Drawing with a full hand: the card is shown and destroyed |
| Card definition | Printed card data (`cards.json`) |
| Card instance / entity | A live copy of a card in a game, with a `uid` |
| Character | A minion or a hero |
| D1 / D2 | Decisions: engine language (decided: TypeScript) / iteration-2 server stack (pending) |
| Deathrattle | Effect that runs when a minion dies |
| Death check | The step that removes dead minions and resolves Deathrattles (`01-game-rules.md` §9) |
| Determinism | Same seed + same actions → same game, always |
| Determinization | AI technique: guess hidden cards, then search as if they were known |
| Event | What the engine reports happened (e.g. DamageDealt); drives animations |
| Fatigue | Damage taken when drawing from an empty deck (1, 2, 3 …) |
| Gate | Checklist that must pass before the next phase starts |
| GameConnection | Client interface to the engine: local (iteration 1) or server (iteration 2) |
| Hero power | Once-per-turn ability; iteration 1: Jab (2 mana, deal 1 damage) |
| Intent | An action sent by the client, not yet validated |
| Keyword | Bold rule word on a card (Taunt, Rush, …) |
| MCTS | Monte Carlo Tree Search, a search algorithm used for the Hard bot |
| Mulligan | Replacing starting cards before turn 1 |
| Player view | The game state as one player is allowed to see it |
| Play order | Order in which minions entered the board; used to order deaths and triggers |
| Seed | Number that fixes all randomness in a game |
| Summoning sick | A minion that entered the board this turn and cannot attack (unless Charge/Rush) |
| The Coin | 0-cost spell given to the second player: +1 mana this turn |
| Wave (MVP / 2) | Groups of keywords added in phase 2 (MVP) and phase 6 (wave 2) |
| WebAssembly (WASM) | Format that lets Rust code run in the browser and in Node |

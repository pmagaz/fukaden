# 03 — Architecture

The rules engine is the single judge of the game. Everything else either sends it **actions** or plays back the **events** it returns. Moving to player vs player only changes where the engine runs.

## 1. Big picture

```
 Player input ──intent──▶ GameConnection ──action──▶ Rules engine
                                                        │
                                   new state + events ◀─┘
                                        │
             Animation queue ◀──events──┘
                   │
                   ▼
              Board (PixiJS) ── shows the player view

 AI worker ──intent──▶ (same GameConnection path)
```

- **Iteration 1:** `LocalConnection` runs the engine in the browser. The AI runs in a Web Worker.
- **Iteration 2:** `ServerConnection` sends intents over a WebSocket; the server runs the same engine and sends back per-player events. The board, animation queue and AI code do not change.

## 2. Packages (monorepo)

| Package | Responsibility | May depend on | Must never depend on |
| --- | --- | --- | --- |
| `engine` | Rules, state, actions, events, seeded random generator, card data | nothing (pure) | DOM, network, UI, time, `Math.random` |
| `cards` (data) | Card definitions (JSON) + starter deck | — | — |
| `ai` | Bots: random, greedy, later MCTS | `engine` | UI, network |
| `client` | React screens, Pixi board, animation queue, connections | `engine` (types + local mode), `ai` (via worker) | — |
| `protocol` | Shared message types for client ↔ server (iteration 2) | `engine` types | — |
| `server` | Iteration 2 only; stack **pending** (D2) | `engine`, `protocol` | `client` |
| `tools` | Bot-vs-bot simulator, balance reports | `engine`, `ai` | — |

D1 is decided: `engine` is a TypeScript package. (A Rust engine compiled to WebAssembly was considered and rejected; see `07-backend-decision.md`.)

### Folder layout (target)

```
card-game/
  doc/                    this documentation
  packages/
    engine/               rules engine (TypeScript)
    cards/                cards.json, decks/starter.json
    ai/
    client/
    protocol/             iteration 2
    server/               iteration 2
  tools/
    simulate/             bot-vs-bot runner
  .github/workflows/
```

## 3. Data flow rules

1. The client never changes game state. It only sends intents and renders what it receives.
2. The engine resolves an action **instantly** and returns all events it produced, in order.
3. The animation queue plays those events; input is locked while it plays, except for attacks.
4. The board renders from the **player view** (never from the full state), so hidden information never reaches the screen.
5. Every game is fully described by: seed + deck lists + ordered action list. Store this as the game log.

## 4. Engine contract

The contract is language-neutral: all inputs and outputs are plain JSON-compatible data.

### 4.1 Functions

| Function | Input | Output | Notes |
| --- | --- | --- | --- |
| `createGame` | seed, two deck lists (card ids), card definitions, optional first player, optional classes + class and hero power definitions (none = classless) | `{ ok: true, state }` or `{ ok: false, errors }` | Runs setup up to the mulligan (rules §3). The card definitions used are stored in the state, so a state is self-contained |
| `getLegalActions` | state, player | list of actions | Every action in this list must succeed in `applyAction` |
| `applyAction` | state, action | `{ ok: true, state, events }` or `{ ok: false, error }` | Never throws for bad input; never mutates the input state |
| `getPlayerView` | state, player | player view | Hides opponent hand and both deck orders (rules §13) |
| `filterEventsFor` | events, player | events | Replaces hidden details (e.g. opponent's drawn card id) |
| `getResult` | state | `ongoing`, `win` (+ winner), `draw` | |
| `serialize` / `deserialize` | state / string | string / `{ ok, state }` or `{ ok: false, error }` | For saves, logs and the network |
| `hashState` | state | string | Stable hash for replays and desync checks (card definitions excluded) |
| `checkInvariants` | state | list of problems | Used by tests and the simulator |
| `checkTransition` | state before, action, events | list of problems | Rules about one action (no attack while reloading, hero Vanish limit) |

### 4.2 Actions

| Action | Fields |
| --- | --- |
| `Mulligan` | player, uids of cards to replace |
| `PlayCard` | player, card uid, board position (minions), target uid and second target uid (if needed) |
| `Attack` | player, attacker uid, defender uid |
| `HeroPower` | player, target uid (if the power needs one) |
| `EndTurn` | player |
| `Concede` | player |

### 4.3 Errors (returned, never thrown)

`INVALID_ACTION` (malformed input, e.g. from the network), `NOT_YOUR_TURN`, `GAME_OVER`, `WRONG_PHASE`, `CARD_NOT_IN_HAND`, `NOT_ENOUGH_SPIRIT`, `BOARD_FULL`, `INVALID_POSITION`, `TARGET_REQUIRED`, `INVALID_TARGET`, `CANNOT_ATTACK`, `MUST_ATTACK_GUARD`, `HERO_POWER_USED`, `UNKNOWN_ENTITY`, `TRAP_LIMIT`.

### 4.4 Events

Every event has: sequence number, type, and the fields below. The client animates them; tests assert on them.

| Event | Fields | Hidden from opponent |
| --- | --- | --- |
| `GameStarted` | first player, seed, both classes | seed (from **both** players: with the public deck lists it reveals both deck orders) |
| `MulliganDone` | player, count replaced | which cards |
| `TurnStarted` | player, turn number | — |
| `SpiritChanged` | player, current, max | — |
| `CardDrawn` | player, uid, card id | card id |
| `CardBurned` | player, uid, card id | — |
| `CardGenerated` | player, uid, card id | card id, for a Trap added by Trap Master (`hidden`) |
| `FatigueDamage` | player, amount | — |
| `CardPlayed` | player, uid, card id, position, target, second target, face-down | card id, for Traps |
| `MinionSummoned` | player, uid, card id, position, source (played / effect) | — |
| `SpellCast` | player, uid, card id, target | — |
| `KiaiTriggered` | uid, target | — |
| `LastBreathTriggered` | uid | — |
| `HeroPowerUsed` | player, hero power id, target (or none) | — |
| `AttackDeclared` | attacker uid, defender uid | — |
| `DamageDealt` | source uid, target uid, amount, target health after | — |
| `OmamoriBroken` | uid | — |
| `Healed` | source uid, target uid, amount, health after | — |
| `StatsChanged` | uid, attack, health, max health | — |
| `KeywordChanged` | uid, keyword, gained or lost | — |
| `Frozen` / `Thawed` | uid | — |
| `Silenced` | uid | — |
| `MinionDied` | uid, last position | — |
| `TrapAttached` | player, trap uid, host uid, card id | card id |
| `TrapTriggered` | player, trap uid, card id, host uid, attacker uid | — |
| `TrapDestroyed` | player, trap uid, host uid, card id | card id |
| `AttackRedirected` | attacker uid, old defender uid, new defender uid | — |
| `AttackCancelled` | attacker uid, reason (`attacker_died`, `returned`, `destroyed`) | — |
| `MinionReturnedToHand` | uid, owner | — |
| `FightStarted` | uid A, uid B | — |
| `ChallengeChanged` | uid, challenger uid (or none when it ends) | — |
| `VictoryTriggered` | uid | — |
| `ReloadChanged` | uid, reloading | — |
| `TurnEnded` | player | — |
| `GameOver` | result, winner | — |

New event types require: a row here, an animation in `05-animations.md`, and a test.

## 5. Determinism

- The random generator is a small seeded algorithm (e.g. a 32-bit or xoshiro-family generator) whose state lives **inside** the game state.
- No `Math.random`, no `Date`, no iteration over unordered collections where order affects results.
- A CI job replays stored game logs and checks the final state hash matches.

## 6. Client structure

| Module | Responsibility |
| --- | --- |
| `connection/` | `GameConnection` interface; `LocalConnection` (iteration 1); `ServerConnection` (iteration 2) |
| `store/` | Current player view, UI state, settings |
| `board/` | Pixi scene: hands, boards, heroes, spirit, deck piles, buttons, targeting arrow |
| `cards/` | Card view built from card data (frame, cost, name, text, attack, health) |
| `animation/` | Animation queue + one timeline builder per event type |
| `input/` | Drag, click, hover → intents, using `getLegalActions` to show valid moves |
| `screens/` | React: main menu, game screen, mulligan, game over, settings |
| `ai-worker/` | Web Worker that hosts the `ai` package |

### GameConnection interface (behaviour)

| Member | Meaning |
| --- | --- |
| `start(options)` | Begin a game (local: create engine state; server: join a room) |
| `send(intent)` | Submit an action for the local player |
| `onEvents(callback)` | Receive filtered events, in order |
| `onView(callback)` | Receive the latest player view |
| `legalActions()` | Current legal actions for the local player |
| `dispose()` | End the session |

## 7. Iteration 2 server (shape, independent of D2)

- One room per match holds the engine state.
- Players send intents; the server validates them with `applyAction` and rejects anything illegal.
- The server sends each player only `filterEventsFor(events, player)` and `getPlayerView(state, player)`.
- The server stores seed, decks and action list for every match (replays, disputes).
- Reconnection: a player can rejoin within a grace period and receives the current view.

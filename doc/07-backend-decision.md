# 07 — Backend decision (D1 and D2 decided)

> **Status: DECIDED.** D1 = TypeScript (2026-11-28). D2 = Node + Colyseus 0.18, self-hosted; Redis holds all match data (nothing kept after a match), MongoDB keeps only users and decks (2026-12-03). Every piece must be free.

| Decision | Question | Status | Blocks |
| --- | --- | --- | --- |
| D1 | Is the rules engine written in TypeScript or in Rust compiled to WebAssembly? | **Decided: TypeScript** (2026-11-28) | — |
| D2 | Which **server stack** runs player-vs-player matches in iteration 2? | **Decided: Node + Colyseus**, Redis + MongoDB (2026-12-03) | — |

Iteration 1 needs no server. Phases 1–6 can proceed now.

## 1. The one rule that constrains both decisions

There must be **one** rules engine. The browser (local games, AI) and the server must run the same engine code.
- If the server is Rust, the engine must be Rust (compiled to WebAssembly for the browser).
- A TypeScript engine in the browser plus a Rust engine on the server would mean writing every card twice and chasing desync bugs. This combination is not allowed.
- **Consequence of D1 = TypeScript:** the server must run JavaScript/TypeScript (Node, or SpacetimeDB with a TypeScript module). A custom Rust server is ruled out unless the rules are rewritten in Rust.

## 2. Options at a glance

| Path | Engine (D1) | Server (D2) | Extra effort vs path A (est.) | Best when |
| --- | --- | --- | --- | --- |
| **A. TypeScript + Colyseus** | TypeScript | Node.js + Colyseus | 0 | Fastest route to PvP; small team |
| **B. Hybrid** | Rust → WebAssembly (runs in browser and inside Node) | Node.js + Colyseus | +1–2 weeks | Rust speed for the engine and AI, without building networking |
| **C. Full Rust** | Rust (native + WebAssembly) | Custom Rust server (axum + tokio) | +5–8 weeks | Team knows Rust and wants to own the whole backend |
| **D. SpacetimeDB** | Rust module | SpacetimeDB (hosted Maincloud or self-hosted) | Unclear; new programming model | Willing to adopt a platform and its license |

Add 2–4 weeks to B, C or D if the team is new to Rust. Estimates assume one full-time developer.

**After D1 = TypeScript:** paths B and C are no longer available, and D only with a TypeScript module. D2 is now a choice between Node + Colyseus (path A), SpacetimeDB with a TypeScript module, or another Node option.

**Current recommendation for D2:** Node + Colyseus.

## 3. D2 — server options in detail

| Option | Pros | Cons |
| --- | --- | --- |
| **Colyseus 0.18 (Node.js)** | Authoritative rooms, matchmaking, state sync; automatic reconnection (since 0.17); per-player state views (StateView, since 0.16); PostgreSQL package via Drizzle (0.18); official turn-based card demo; TypeScript client SDK | Fewer built-in social features (friends, guilds, leaderboards) |
| Nakama | Full game services: accounts, leaderboards, friends, matchmaking; logic in Go, TypeScript or Lua | Server JS runs in Nakama's own runtime, not Node, so sharing the engine needs extra bundling; heavier to operate |
| Custom Node (ws or Socket.IO) | Total control | You build rooms, reconnection, matchmaking, scaling |
| boardgame.io | Turn-based engine with multiplayer and bots | Not actively developed — avoid |
| **Custom Rust (axum + tokio)** | Standard Rust WebSocket stack; full control; low memory; proven pattern (the Rust card engine "phase" runs sessions, 120 s reconnect grace and per-player state filtering this way) | You build rooms, reconnection, matchmaking, client protocol, admin tools |
| **SpacetimeDB** | Database + server + live sync in one; Rust/TS/C#/C++ modules; TypeScript client; hosted Maincloud with free tier and paid Pro | Business Source License (not open source); different model (tables + reducers); platform lock-in |
| Young Rust frameworks (Elura, tapaculo) | Rooms and auth out of the box | Pre-1.0, tiny communities; Elura has no matchmaking and no web SDK |
| Bevy + lightyear | Server-authoritative networking with prediction | Built for real-time Bevy games, not a turn-based web game with a PixiJS client |

## 4. What Colyseus gives that a Rust server must build (path C)

| Piece | Node + Colyseus | Custom Rust | Extra work (est.) |
| --- | --- | --- | --- |
| Rules engine | TypeScript package | Rust crate + WebAssembly bridge (wasm-bindgen, tsify for TypeScript types) | 1–2 weeks |
| Rooms and WebSockets | Built in | One async task per match + message routing | ~1 week |
| Reconnection | Built in | Session tokens + grace timer | 0.5–1 week |
| Matchmaking queue | Built in | Own queue | 0.5–1 week |
| Browser client | `@colyseus/sdk` | Own TypeScript client + message types | 0.5–1 week |
| Auth | `@colyseus/auth` | JWT library or hosted auth | ~0.5 week |
| Database | `@colyseus/database` | sqlx + PostgreSQL | ~0.5 week |
| Monitoring, admin, load tests | Packages exist | tracing + metrics + own load script | ~1 week |
| **Total** | — | — | **~5–8 weeks** |

## 5. What Rust really buys

- **Stronger AI:** MCTS runs many more simulations per second, in the browser (WebAssembly) and on the server.
- **Safer rules code:** enums for actions and events with exhaustive matching catch missing cases at compile time.
- **Small single binary** to deploy, low memory.
- **Not much hosting saving** at indie scale: a turn-based match costs the server almost nothing between moves in either language.

## 6. Costs of Rust

- Learning curve and slower iteration (compile times, borrow checker).
- WebAssembly boundary: keep it coarse (one call per action, events returned as one object); never call into WebAssembly per card or per frame.
- Two toolchains in CI (Cargo + pnpm).
- Smaller ecosystem for game servers.

## 7. Decision criteria for D2 (owner to answer before phase 7)

D1 was decided with these answers: TypeScript is simpler, fast enough for Easy/Normal bots, and the fastest route to PvP.

For D2:
1. Do you want the most ready-made parts (rooms, reconnection, matchmaking, auth, database)? (Yes → Colyseus.)
2. Do you need friends, leaderboards or guilds at launch? (Yes → consider Nakama, or Colyseus plus extra services.)
3. Is an open-source license required? (Yes → not SpacetimeDB.)
4. Do you want managed hosting with no server operations? (Colyseus Cloud or SpacetimeDB Maincloud.)
5. Are you willing to adopt a platform's data model (tables + reducers)? (No → not SpacetimeDB.)

## 8. What agents do while D2 is pending

- Phases 1–6 may run normally.
- Keep the engine contract JSON-based and pure (`03-architecture.md` §4) so any D2 option can host it.
- Do **not** start phase 7 while D2 is pending.
- Do not add Colyseus, SpacetimeDB or any server dependency before D2 is recorded.

## 9. How to record a decision

1. Owner states the choice (e.g. "D1 = TypeScript").
2. Add a row in `12-decision-log.md` with date, choice and reason.
3. Update the status table in `README.md` and the "Pending" table in `02-tech-stack.md`.
4. Change the status line at the top of this file to "DECIDED".
5. Follow the branch for that choice in the affected phase files (`phases/phase-02…`, `phases/phase-07…`).

## 10. Sources

See `sources.md` (Colyseus releases, Nakama comparison, boardgame.io status, Rust WebSocket guide, phase server, SpacetimeDB launch, pricing and license, Elura, tapaculo, lightyear, wasm-bindgen vs tsify).

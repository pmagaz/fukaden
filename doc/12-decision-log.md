# 12 — Decision log

Every decision about scope, rules, stack or architecture gets a row. Newest first. Status: `Decided`, `Pending`, `Superseded`.

| ID | Date | Decision | Status | Reason | Details |
| --- | --- | --- | --- | --- | --- |
| DEC-13 | 2026-11-29 | Rename Battlecry → Kiai, Deathrattle → Last Breath, Windfury → Twin Strike, mana → energy, Blade Challenger → Blade Rival (card ids kept; keyword, trigger and event ids renamed) | Decided | Owner request; fits the Japanese theme | `01-game-rules.md` §10, `11-glossary.md` |
| DEC-12 | 2026-11-29 | Rename Divine Shield to Omamori (Shieldling → Shrine Novice, ids kept); Challenge no longer fights: it buffs a minion and forces an enemy minion to attack it; Trap token shows a shuriken | Decided (owner review; details proposed) | Fits the Japanese theme; Challenge felt the same as Duel | `01-game-rules.md` §10, §15.3, `13-classes.md` §6.3 |
| DEC-11 | 2026-11-28 | Spells are class-only: class decks hold no neutral spells. First balance pass; difficulty labels removed | Decided | Owner request: a Ronin casting Bolt does not fit, and classes should be equally strong | `13-classes.md` §2, §9, §12 |
| DEC-10 | 2026-11-28 | Add three classes — Ninja (Stealth, Traps), Ronin (Duel, Katana Strike), Archer (Ranged, Volley, Long Shot) — plus neutral cards; rename Taunt to Guard | Decided (names approved) | Owner request; gives each player a distinct play style | `13-classes.md`, `phases/phase-06b-classes.md` |
| DEC-09 | 2026-11-28 | Engine contract additions: `INVALID_ACTION` error, `CardGenerated` event, `createGame` takes card definitions and returns a result value, `deserialize` returns a result value | Decided | Errors must be values (playbook §6); The Coin needs an event that is not a draw; card data must not be hard-coded in the engine | `03-architecture.md` §4 |
| DEC-08 | 2026-11-28 | Add jsdom + `@testing-library/react` as client test dependencies; pin Node 24 LTS; keep TypeScript 6 and `@pixi/react` 8 | Decided | Vitest needs a DOM to test React screens; ESLint 10 requires Node ≥ 22.13; TS 7 and `@pixi/react` 9 are newer than the documented stack and not yet needed | `02-tech-stack.md` |
| D2 | — | Iteration-2 server stack: Node + Colyseus / custom Rust / SpacetimeDB | **Pending** | Needs owner input; deadline before phase 7 | `07-backend-decision.md` |
| D1 | 2026-11-28 | Rules engine language: **TypeScript** | Decided | Rules are light and run instantly in TypeScript; Easy/Normal bots don't need more speed; one toolchain, simpler debugging and agent work. Trade-off accepted: a Hard MCTS bot will be weaker or slower, and a custom Rust server is ruled out unless the rules are rewritten | `07-backend-decision.md` |
| DEC-07 | 2026-11-28 | Single-player stays in the browser; moves to the server only when games give rewards | Decided | No server cost, offline play; cheating only matters when something is at stake | `03-architecture.md` |
| DEC-06 | 2026-11-28 | Iteration 1 ships with no server (static hosting) | Decided | Everything runs in the browser; faster start | `00-vision-and-scope.md` |
| DEC-05 | 2026-11-28 | One rules engine shared by browser, AI and server; never two implementations | Decided | Avoids double work and desyncs | `03-architecture.md`, `07-backend-decision.md` §1 |
| DEC-04 | 2026-11-28 | Engine is pure and deterministic: actions in, events out, seeded randomness | Decided | Testing, replays, PvP without rewrite | `03-architecture.md` |
| DEC-03 | 2026-11-28 | Cards are data with a small effect language; scripts only for exceptions | Decided | New cards without new code | `04-cards.md` |
| DEC-02 | 2026-11-28 | Board: PixiJS v8; animation: GSAP 3; screens: React 19; build: Vite; tests: Vitest + Playwright | Decided | Hearthstone-style effects, art-ready, good DOM screens | `02-tech-stack.md` |
| DEC-01 | 2026-11-28 | TypeScript monorepo with pnpm workspaces | Decided | One language for client, AI and tooling | `02-tech-stack.md` |

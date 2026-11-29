# 08 — Roadmap

Build the rules headless first, then the board, then motion, then the bot, then content. Player vs player reuses all of it. Estimates assume one full-time developer (or agent-assisted equivalent).

## Phases

| # | Phase | Est. | Depends on | Gate (must pass before the next phase) | Guide |
| --- | --- | --- | --- | --- | --- |
| 1 | Project setup | 1 week | — | Empty app builds, tests run in CI, app deployed to static hosting | `phases/phase-01-project-setup.md` |
| 2 | Rules engine | 3 weeks | Phase 1 (D1 = TypeScript, decided) | 10,000 random-bot games with no crash and no broken invariant; every rule in `01-game-rules.md` has a test | `phases/phase-02-rules-engine.md` |
| 3 | Basic board | 2 weeks | Phase 2 | A human can finish a full game against the random bot, without animations | `phases/phase-03-basic-board.md` |
| 4 | Animations | 3 weeks | Phase 3 | Every event type animated; drag/drop, targeting, attacks work; no stuck input | `phases/phase-04-animations.md` |
| 5 | AI opponent | 2 weeks | Phase 2 (can overlap 4) | Greedy beats random; no illegal actions; Easy/Normal selectable | `phases/phase-05-ai-opponent.md` |
| 6 | Content and polish | 2 weeks | Phases 4 and 5 | All cards + wave-2 keywords; mulligan/game-over screens; outside play-test done | `phases/phase-06-content-and-polish.md` |
| 6b | Classes (Ninja, Ronin, Archer) | 3–4 weeks | Phase 6 steps 6.1–6.4; owner answers `13-classes.md` §13 | Three classes playable; interaction tests and simulations clean; Trap identity never leaks | `phases/phase-06b-classes.md` |
| 6c | Hero builds (stat points) | 2 weeks | Phase 6b; owner answers `14-hero-builds.md` §9 | Focus measured; every build within ±3 points of its class average; preset pairings within 60/40 | `phases/phase-06c-hero-builds.md` |
| — | **Release 1: playable PvE game** | ~13 weeks + 3–4 for classes | | Owner may move 6b to Release 1.1 (`13-classes.md` C-2) | |
| 7 | Authoritative server | 3 weeks | Phase 6, **D2 decided** | Two players in two browsers finish a game; hidden info never leaks | `phases/phase-07-authoritative-server.md` |
| 8 | Accounts and matchmaking | 2 weeks | Phase 7 | Sign-in, saved decks, queue matches strangers, results saved | `phases/phase-08-accounts-and-matchmaking.md` |
| 9 | Launch | 2 weeks | Phase 8 | Production deploy, monitoring, load test passed | `phases/phase-09-launch.md` |
| — | **Release 2: online PvP** | ~7 more weeks (path A) | | | |

D1 = TypeScript, so no Rust effort applies. Phase 7–9 estimates assume D2 = Node + Colyseus; adjust if D2 picks another option.

## Dependency notes

- Phase 5 only needs the engine, so it can run in parallel with phase 4.
- Wave-2 keywords are engine work but are scheduled in phase 6 to keep phase 2 focused on the MVP keywords.
- Single-player games stay local in iteration 2 unless they give rewards (then they run on the server as a room with the bot in the second seat).

## Progress

Tick a gate only when every item in that phase's "Gate" checklist is met.

- [ ] Phase 1 gate
- [x] D1 decided — TypeScript (2026-11-28)
- [x] Phase 2 gate (2026-11-28)
- [x] Phase 3 gate (2026-11-28; real-phone play-test still to do)
- [x] Phase 4 gate (device measurements pending, see phase file)
- [x] Phase 5 gate (reference-laptop timing pending, see phase file)
- [ ] Phase 6 gate
- [ ] Phase 6b gate — Classes — Release 1
- [ ] Phase 6c gate — Hero builds
- [ ] D2 decided
- [ ] Phase 7 gate
- [ ] Phase 8 gate
- [ ] Phase 9 gate — Release 2

# 10 — Risks and mitigations

The biggest risk is rules logic tangled with animation code. Keeping the engine pure and test-first shrinks most other risks.

| Risk | What goes wrong | Mitigation | Owner phase |
| --- | --- | --- | --- |
| Logic inside animations | Bugs depend on timing; PvP becomes a rewrite | Engine returns events; renderer never changes state (`03-architecture.md` §3) | 2–4 |
| Card interactions explode | Deathrattle chains, simultaneous deaths, buffs + Silence break | One fixed resolution order (`01-game-rules.md` §9); tests per keyword pair; bot fuzzing | 2, 6 |
| Non-deterministic engine | Replays and bug reports can't be reproduced; client/server disagree | Seeded generator inside the state; replay test in CI | 2 |
| Hidden information leaks | Opponent hand visible in memory or network traffic | Player views and filtered events only; never send full state | 3, 7 |
| Pending decision blocks work | Phase 7 can't start while D2 is open | Deadline in `07-backend-decision.md`; phases 1–6 proceed meanwhile | — |
| Blurry canvas text | Card text unreadable on phones and high-DPI screens | Device-pixel-ratio resolution, bitmap text for numbers, test early | 3 |
| Mobile performance | Frame drops on big turns | Cap and pool particles; test on a mid-range phone in phase 4 | 4 |
| Bot too slow or too weak | Long waits or boring games | Time budget per decision; tune weights via simulations | 5 |
| Balance (first-player advantage) | One side wins far more often | Simulate after every card change; adjust Coin/costs | 6 |
| Intellectual property | Legal trouble from copied names, text, art or UI look | Original names and style only; legal advice before public launch (not legal advice here) | All |
| Scope creep | Weapons, classes, secrets before the core is fun | Only MVP keywords until Release 1; new features need a decision-log entry | All |
| Hard bot limited by TypeScript speed (D1 trade-off) | A future MCTS "Hard" bot is weaker or thinks longer | Greedy bot for Release 1; if Hard is wanted, give MCTS a time budget in the worker and optimise the engine's copy/apply path | 5 |

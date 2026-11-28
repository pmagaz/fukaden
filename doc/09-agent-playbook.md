# 09 — Agent playbook

How a coding agent (or a human) must work on this repository.

## 1. Before starting any task

1. Read `README.md` and check the status table.
2. Open the current phase file in `phases/`. Check its "Prerequisites": previous gate passed, required decisions recorded.
3. If a prerequisite is missing, **stop** and report what is missing. Do not work around it.
4. Read every document listed under "Read first" in the phase file.

## 2. Working loop

For each numbered step in the phase file:
1. Restate the step's expected result in one line.
2. Write the tests first when the step changes engine behaviour.
3. Implement the smallest change that makes the tests pass.
4. Run the full test suite and the linter.
5. Commit with a clear message (Conventional Commits: `feat(engine): …`, `fix(client): …`, `test(engine): …`, `docs: …`, `chore: …`).
6. Tick the step's checkbox in the phase file.

One step = one or a few commits. Never mix unrelated changes in one commit.

## 3. Hard rules

| Rule | Why |
| --- | --- |
| Never decide a **pending** decision (currently D2). | They are the owner's call. |
| Never invent a game rule. If `01-game-rules.md` doesn't cover a case, add an open question there and ask. | The rules doc is the source of truth. |
| The engine is pure: no DOM, network, time, `Math.random`, global state, or UI imports. | Determinism, testability, reuse on the server. |
| The client never changes game state; it only sends actions and renders views and events. | Same client works for local and online games. |
| Render from the player view only, never from the full state. | Hidden information must never reach the screen. |
| No Hearthstone/Blizzard names, card texts, art, sounds or UI look. | Legal safety. |
| Card data lives in `packages/cards`; no hard-coded card stats in engine or client code. | Data-driven cards. |
| Every new event type gets: a row in `03-architecture.md`, an animation in `05-animations.md`, a test. | Keeps docs, engine and client in sync. |
| Do not add dependencies outside `02-tech-stack.md` without noting why in the commit and in `12-decision-log.md`. | Avoid stack drift. |
| Keep docs in sync: if behaviour changes, update the relevant doc in the same change. | Docs are the agent's memory. |

## 4. Definition of done (every step)

- [ ] Tests written and passing (unit, plus end-to-end where the phase asks).
- [ ] Lint and type check clean (strict mode, no `any` in engine code).
- [ ] No TODOs left without an open-question entry or an issue.
- [ ] Docs updated if behaviour or structure changed.
- [ ] Commit pushed; CI green.

## 5. Testing policy

| Layer | What to test | Tool |
| --- | --- | --- |
| Engine | Every rule in `01-game-rules.md`, every keyword, every card, every error code, determinism (same seed + actions → same state hash) | Vitest |
| Engine fuzzing | Thousands of random-bot games per CI run; check invariants after every action | `tools/simulate` |
| AI | Never illegal; greedy beats random; decision time | Vitest + simulate |
| Client | Animation builders exist for all events; input lock always releases; connection logic | Vitest |
| End to end | Start game → mulligan → play to game over against the bot | Playwright |

### Invariants to check after every action

- Each player has ≤ 10 cards in hand and ≤ 7 minions on board.
- 0 ≤ current energy ≤ 10; max energy ≤ 10.
- Every entity is in exactly one zone; total entity count never changes except for generated cards.
- No minion on the board has health ≤ 0 after the death check.
- Hero health ≤ 30.
- If the game is over, no further action is accepted.

## 6. Conventions

- TypeScript strict mode everywhere. Prefer plain data + functions over classes in the engine.
- File and folder names: kebab-case. Card ids: snake_case.
- One constants module for every number in `01-game-rules.md` §1.
- Errors from the engine are values, never thrown exceptions.
- Comments explain *why*, not *what*.

## 7. When to stop and ask

- A pending decision blocks the next step.
- A rule is missing or ambiguous.
- A gate cannot be met and the reason is design, not a bug.
- A dependency outside the stack seems necessary.
- Any change would alter `01-game-rules.md`, `03-architecture.md` §4 (engine contract) or the card list.

Report: what you were doing, what blocks you, the options you see, and your recommendation.

## 8. Phase hand-off

At the end of each phase:
1. Tick every gate item in the phase file.
2. Tick the phase in `08-roadmap.md`.
3. Write a short "Phase summary" at the bottom of the phase file: what was built, known issues, follow-ups.

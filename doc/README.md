# Card Game — Documentation

Web card battler with Hearthstone-style mechanics and animations.
Iteration 1: player vs computer, abstract text-only cards, no server.
Iteration 2: player vs player with an authoritative server.

> **For coding agents:** read this file, then `09-agent-playbook.md`, then the phase file you are working on in `phases/`. Do not start a phase until its gate and its required decisions are met (see the status table below).

## Status

| Item | Status | Needed before |
| --- | --- | --- |
| Game rules (iteration 1) | Defined | — |
| Frontend stack | **Decided**: TypeScript, React 19, PixiJS v8, GSAP 3, Vite | — |
| Iteration 1 runs without a server | **Decided** | — |
| D1 — Rules engine language | **Decided**: TypeScript (2026-11-28) | — |
| **D2 — Iteration 2 server stack** (Node + Colyseus, SpacetimeDB with a TypeScript module, or another Node option) | **PENDING** | Phase 7 |

The pending decision (D2) is explained in `07-backend-decision.md`. Agents must never resolve a pending decision on their own.

## Documents

| File | What it contains |
| --- | --- |
| `00-vision-and-scope.md` | Goals, iterations, what is in and out of scope |
| `01-game-rules.md` | Exact rules the engine must implement (source of truth) |
| `02-tech-stack.md` | Chosen technologies, alternatives, versions |
| `03-architecture.md` | Packages, data flow, engine contract, events, determinism |
| `04-cards.md` | Card data model, effect language, initial 25 cards, starter deck |
| `05-animations.md` | Event → animation mapping, animation queue, feel rules |
| `06-ai-opponent.md` | Computer opponent levels, scoring, worker protocol |
| `07-backend-decision.md` | D1 (decided: TypeScript) and **pending** D2, Rust vs Node analysis, costs |
| `08-roadmap.md` | 9 phases, gates, dependencies |
| `09-agent-playbook.md` | How an agent must work: workflow, conventions, definition of done |
| `10-risks.md` | Risks and mitigations |
| `11-glossary.md` | Terms used across the docs |
| `12-decision-log.md` | Every decision taken, with date and reason |
| `13-classes.md` | Classes spec: Ninja, Ronin, Archer — hero powers, Traps, Duel, Ranged/Volley, class cards, starter decks |
| `14-hero-builds.md` | Hero builds: 3 stat points before each match (Vitality, Strength, Spirit, Focus, Frailty), measured prices, presets, balance gate |
| `15-card-art.md` | All 64 cards by class and type, plus hero powers and heroes; locked base prompt and one subject line per card for consistent illustrations |
| `16-card-prompts.md` | Full ready-to-copy prompt for every card, hero power and hero. **Generated** from `art/card-prompts.json` (common text written once) by `node doc/tools/render-card-prompts.mjs` |
| `17-bosses.md` | Boss fights — 3 bosses (Old Fox, Living Mountain, Red Moon Witch) with health, super power, 5 spells and 5 minions each, deck rule, AI weights, balance targets |
| `18-boss-prompts.md` | Full ready-to-copy art prompts for the bosses: portraits, super powers, boss spells, boss minions, Paper Doll token. **Generated** from `art/boss-prompts.json` by the same tool |
| `sources.md` | External references |
| `phases/phase-01…09`, `phase-06b`, `phase-06c` | Step-by-step build guides, one per phase (6b = classes) |

## Reading order

1. Humans: `00` → `08` → `07`.
2. Agents: `README` → `09` → current `phases/phase-XX` → the docs that phase lists under "Read first".

## How to change these docs

- Rules change → update `01-game-rules.md` first, then code and tests.
- A decision is taken → add a row to `12-decision-log.md` and update the status table above.
- A phase is finished → tick its gate in `08-roadmap.md`.

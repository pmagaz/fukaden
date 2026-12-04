# Phase 1 — Project setup

**Status:** In progress (steps 1.1–1.10 and 1.12 done; 1.11 blocked on host choice) · **Estimate:** 1 week · **Depends on:** nothing · **Decisions needed:** none

## Goal

A working monorepo where every package builds, tests run in CI, and an empty app (menu + empty game canvas) is deployed to static hosting. This phase is the same for every backend path.

## Prerequisites

- [x] Repository exists (`fukaden`, first named `card-game`) with this `doc/` folder.
- [ ] Owner has chosen a static host (Cloudflare Pages, Netlify or Vercel). If not, ask before step 1.10.

## Read first

`README.md`, `02-tech-stack.md`, `03-architecture.md` §2 and §6, `09-agent-playbook.md`.

## Steps

### 1.1 Repository basics
- [x] Add `.gitignore` (Node, build output, test reports, OS files, editor folders), `.editorconfig`, and a root `README.md` that links to `doc/README.md`.
- [ ] Ask the owner which license to use; do not pick one.

Expected: clean repo; `git status` shows no build artefacts after a build.

### 1.2 Toolchain pinning
- [x] Pin the current Node.js LTS version in a version file.
- [x] Enable pnpm through Corepack and record the exact pnpm version in the root package manifest.

Expected: a fresh clone installs with one command and the same versions everywhere.

### 1.3 Workspace and packages
- [x] Create a pnpm workspace with these packages, each with a name, an entry point and a placeholder export: `packages/engine`, `packages/cards`, `packages/ai`, `packages/client`, `tools/simulate`.
- [x] Do **not** create `protocol` or `server` yet (iteration 2).
- [x] Wire dependencies as in `03-architecture.md` §2 (ai → engine; client → engine, ai; simulate → engine, ai).

Expected: `pnpm install` and `pnpm -r build` succeed.

### 1.4 TypeScript configuration
- [x] One shared strict base config; each package extends it.
- [x] Engine and ai packages target a neutral environment (no DOM library types).
- [x] Root `typecheck` script checks every package.

Expected: a DOM API used inside `engine` fails the type check.

### 1.5 Lint and format
- [x] ESLint (flat config) + Prettier for all packages.
- [x] Engine-only lint rules: forbid imports of `pixi.js`, `gsap`, `react`, any `@pixi/*`, and forbid `Math.random`, `Date`, `performance`, `setTimeout`.

Expected: adding any forbidden import or call to `engine` fails lint.

### 1.6 Unit test setup
- [x] Vitest across the workspace with one smoke test per package.
- [x] Coverage reporting enabled (report only; thresholds come in phase 2).

Expected: `pnpm test` runs all smoke tests green.

### 1.7 Client skeleton
- [x] Vite + React 19 app in `packages/client`.
- [x] Screens: **Main menu** (title, "Play vs Computer" button, "Settings" placeholder) and **Game screen**.
- [x] Game screen mounts a PixiJS v8 canvas through `@pixi/react` v8: fills the window, keeps a 16:9 design area scaled to fit, resolution = device pixel ratio with auto density, handles resize.
- [x] Install GSAP; confirm it imports and runs a trivial tween on the canvas in dev only.
- [x] Landscape layout; portrait shows a "rotate your device" message.

Expected: `pnpm dev` shows the menu; "Play" opens an empty canvas with a background colour.

### 1.8 End-to-end test setup
- [x] Playwright with one smoke test: open app, click "Play vs Computer", canvas is visible.

Expected: `pnpm e2e` passes locally and headless.

### 1.9 Root scripts
- [x] Root scripts: `dev`, `build`, `test`, `e2e`, `lint`, `typecheck`, `format`, `simulate` (placeholder that prints "not implemented").

### 1.10 Continuous integration
- [x] GitHub Actions workflow on push and pull request: install (with cache), lint, typecheck, unit tests, build, Playwright smoke.
- [x] Fail the build on any lint or type error.

Expected: CI green on the main branch.

### 1.11 Deployment
- [ ] Connect the chosen static host: production deploy from the main branch, preview deploys for pull requests.
- [ ] Record the production URL in the root `README.md`.

Expected: the deployed URL shows the menu and the empty canvas.

### 1.12 Docs
- [x] Update `README.md` status if anything changed; add any new tool to `02-tech-stack.md` and `12-decision-log.md`.

## Deliverables

Monorepo, client skeleton, test and lint setup, CI workflow, deployed URL.

## Gate

- [x] Fresh clone → install → build → test works with no manual steps.
- [ ] CI green on main.
- [x] Engine lint rules block forbidden imports and calls.
- [ ] Deployed URL shows menu → empty canvas.
- [ ] Phase summary written below.

## Out of scope

Any game logic, card data, rendering of cards, server code.

## Pitfalls

- Do not add a state-management or UI library beyond `02-tech-stack.md`.
- Keep the canvas resolution setup right from the start; blurry text is hard to fix later.

## Phase summary

_(Progress notes; final summary at the end of the phase.)_

**Built:** pnpm monorepo (`engine`, `cards`, `ai`, `client`, `tools/simulate`), strict shared TypeScript config (engine/ai/cards have no DOM types), ESLint flat config with engine purity rules, Prettier, Vitest projects with coverage, Vite + React 19 client with main menu and a PixiJS canvas (16:9 design area, DPR resolution, auto density, resize, portrait "rotate" message, PixiJS lazy-loaded), Playwright smoke tests, GitHub Actions CI. Versions are pinned in `02-tech-stack.md`.

**Open — needs the owner:**
- License (step 1.1).
- Static host (step 1.11): Cloudflare Pages, Netlify or Vercel. Build command `pnpm build`, output `packages/client/dist`.
- CI green on main: needs a push to GitHub.

**Known issues:** local Node may be older than the pinned 24; everything works on 22.12, but ESLint warns about its engine range.

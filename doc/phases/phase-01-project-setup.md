# Phase 1 — Project setup

**Status:** Not started · **Estimate:** 1 week · **Depends on:** nothing · **Decisions needed:** none

## Goal

A working monorepo where every package builds, tests run in CI, and an empty app (menu + empty game canvas) is deployed to static hosting. This phase is the same for every backend path.

## Prerequisites

- [ ] Repository exists (`card-game`) with this `doc/` folder.
- [ ] Owner has chosen a static host (Cloudflare Pages, Netlify or Vercel). If not, ask before step 1.10.

## Read first

`README.md`, `02-tech-stack.md`, `03-architecture.md` §2 and §6, `09-agent-playbook.md`.

## Steps

### 1.1 Repository basics
- [ ] Add `.gitignore` (Node, build output, test reports, OS files, editor folders), `.editorconfig`, and a root `README.md` that links to `doc/README.md`.
- [ ] Ask the owner which license to use; do not pick one.

Expected: clean repo; `git status` shows no build artefacts after a build.

### 1.2 Toolchain pinning
- [ ] Pin the current Node.js LTS version in a version file.
- [ ] Enable pnpm through Corepack and record the exact pnpm version in the root package manifest.

Expected: a fresh clone installs with one command and the same versions everywhere.

### 1.3 Workspace and packages
- [ ] Create a pnpm workspace with these packages, each with a name, an entry point and a placeholder export: `packages/engine`, `packages/cards`, `packages/ai`, `packages/client`, `tools/simulate`.
- [ ] Do **not** create `protocol` or `server` yet (iteration 2).
- [ ] Wire dependencies as in `03-architecture.md` §2 (ai → engine; client → engine, ai; simulate → engine, ai).

Expected: `pnpm install` and `pnpm -r build` succeed.

### 1.4 TypeScript configuration
- [ ] One shared strict base config; each package extends it.
- [ ] Engine and ai packages target a neutral environment (no DOM library types).
- [ ] Root `typecheck` script checks every package.

Expected: a DOM API used inside `engine` fails the type check.

### 1.5 Lint and format
- [ ] ESLint (flat config) + Prettier for all packages.
- [ ] Engine-only lint rules: forbid imports of `pixi.js`, `gsap`, `react`, any `@pixi/*`, and forbid `Math.random`, `Date`, `performance`, `setTimeout`.

Expected: adding any forbidden import or call to `engine` fails lint.

### 1.6 Unit test setup
- [ ] Vitest across the workspace with one smoke test per package.
- [ ] Coverage reporting enabled (report only; thresholds come in phase 2).

Expected: `pnpm test` runs all smoke tests green.

### 1.7 Client skeleton
- [ ] Vite + React 19 app in `packages/client`.
- [ ] Screens: **Main menu** (title, "Play vs Computer" button, "Settings" placeholder) and **Game screen**.
- [ ] Game screen mounts a PixiJS v8 canvas through `@pixi/react` v8: fills the window, keeps a 16:9 design area scaled to fit, resolution = device pixel ratio with auto density, handles resize.
- [ ] Install GSAP; confirm it imports and runs a trivial tween on the canvas in dev only.
- [ ] Landscape layout; portrait shows a "rotate your device" message.

Expected: `pnpm dev` shows the menu; "Play" opens an empty canvas with a background colour.

### 1.8 End-to-end test setup
- [ ] Playwright with one smoke test: open app, click "Play vs Computer", canvas is visible.

Expected: `pnpm e2e` passes locally and headless.

### 1.9 Root scripts
- [ ] Root scripts: `dev`, `build`, `test`, `e2e`, `lint`, `typecheck`, `format`, `simulate` (placeholder that prints "not implemented").

### 1.10 Continuous integration
- [ ] GitHub Actions workflow on push and pull request: install (with cache), lint, typecheck, unit tests, build, Playwright smoke.
- [ ] Fail the build on any lint or type error.

Expected: CI green on the main branch.

### 1.11 Deployment
- [ ] Connect the chosen static host: production deploy from the main branch, preview deploys for pull requests.
- [ ] Record the production URL in the root `README.md`.

Expected: the deployed URL shows the menu and the empty canvas.

### 1.12 Docs
- [ ] Update `README.md` status if anything changed; add any new tool to `02-tech-stack.md` and `12-decision-log.md`.

## Deliverables

Monorepo, client skeleton, test and lint setup, CI workflow, deployed URL.

## Gate

- [ ] Fresh clone → install → build → test works with no manual steps.
- [ ] CI green on main.
- [ ] Engine lint rules block forbidden imports and calls.
- [ ] Deployed URL shows menu → empty canvas.
- [ ] Phase summary written below.

## Out of scope

Any game logic, card data, rendering of cards, server code.

## Pitfalls

- Do not add a state-management or UI library beyond `02-tech-stack.md`.
- Keep the canvas resolution setup right from the start; blurry text is hard to fix later.

## Phase summary

_(Fill in at the end: what was built, versions pinned, known issues, follow-ups.)_

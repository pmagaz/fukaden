# 02 — Tech stack

TypeScript end to end, including the rules engine (D1). PixiJS v8 draws the board, GSAP drives the animations, React 19 builds the screens around the match. Iteration 1 has no server. The iteration-2 server is **pending** (D2, `07-backend-decision.md`).

## Decided

| Layer | Choice | Why |
| --- | --- | --- |
| Client language | TypeScript (strict) | One language for UI, AI and engine |
| Rules engine language (D1) | TypeScript | Rules are light; fast enough for Easy/Normal bots; one toolchain; same types across client, AI and server |
| Package manager | pnpm workspaces | Monorepo with several packages |
| Build / dev server | Vite | Fast dev loop, simple static build |
| Board rendering | PixiJS v8 | Fast 2D WebGL/WebGPU, filters, particles, art can be added later |
| Animation | GSAP 3 (all plugins, free for commercial use since April 2025) | Timelines, easing, motion paths; each game event = one timeline |
| Screens (menus, settings, mulligan, game over) | React 19 + `@pixi/react` v8 to host the board | DOM is best for forms and text-heavy screens |
| UI state (not game rules) | A small store (e.g. Zustand) | Menus, settings, connection status only |
| Unit tests | Vitest | Engine, AI, client logic |
| End-to-end tests | Playwright | Full games in a real browser |
| Lint / format | ESLint + Prettier | Consistent code for humans and agents |
| CI | GitHub Actions | Tests, bot simulations, build on every push |
| Hosting (iteration 1) | Static host: Cloudflare Pages, Netlify or Vercel | No server needed |
| Runtime versions | Current Node.js LTS for tooling | Pin in the repo |

Use the latest stable versions at the time phase 1 starts and pin them. Known current lines (Nov 2026): PixiJS 8.x, Phaser 4.2.x (not used), GSAP 3.x, React 19, `@pixi/react` 8.x, Colyseus 0.18.

## Pending

| Decision | Options | Deadline |
| --- | --- | --- |
| D2 — Iteration 2 server | Node + Colyseus (recommended), SpacetimeDB with a TypeScript module, or another Node option (custom ws, Nakama) | Before phase 7 |

A custom Rust server is no longer an option: it would need the rules rewritten in Rust (D1 = TypeScript).

## Frontend alternatives considered

| Option | Pros | Cons | Verdict |
| --- | --- | --- | --- |
| **PixiJS v8 + GSAP + React shell** | Fast 2D GPU rendering; filters, particles; small (~450 KB); active project | You build scenes, input and layout yourself; canvas text needs care on high-DPI | **Chosen** |
| Phaser 4 | Full framework (scenes, tweens, input, loader) | Heavier (~1.2 MB); its scene system fights a React shell | Second choice |
| DOM + CSS + React + Motion/GSAP | Fastest start, crisp text | Particles, glows and many effects at once get slow and hacky | Prototype only |
| Three.js / React Three Fiber | Real 3D board | Much more work for a 2D card game | Overkill |
| Unity or Godot web export | Full editors | Large downloads; cannot share a TypeScript engine with a Node server | Not a fit |

## Backend alternatives

See `07-backend-decision.md` for the full comparison (Colyseus, Nakama, custom Node, boardgame.io, Rust options, SpacetimeDB).

## Rules for using the stack

- The rules engine never imports PixiJS, GSAP, React or any browser API.
- PixiJS objects never hold game rules; they only display state and play events.
- GSAP is the only animation driver on the board (no hand-written tween loops).
- React never renders the board itself; it hosts the Pixi canvas and renders the screens around it.

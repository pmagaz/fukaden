# card-game

Browser card battler: spirit curve, minions on a board, spells, keywords and readable animations.
Iteration 1 is player vs computer and runs entirely in the browser.

- Documentation: [`doc/README.md`](doc/README.md)
- Production URL: _not deployed yet (static host not chosen)_

## Quick start

```sh
corepack enable
pnpm install
pnpm dev
```

## Scripts

| Script           | What it does                                 |
| ---------------- | -------------------------------------------- |
| `pnpm dev`       | Start the client dev server                  |
| `pnpm build`     | Build every package                          |
| `pnpm test`      | Run all unit tests (Vitest)                  |
| `pnpm e2e`       | Run end-to-end tests (Playwright)            |
| `pnpm lint`      | Lint every package (ESLint)                  |
| `pnpm typecheck` | Type check every package                     |
| `pnpm format`    | Format the repository (Prettier)             |
| `pnpm images x`  | WebP copies of `assets/images/x` (any depth) |
| `pnpm simulate`  | Bot-vs-bot simulator (not implemented yet)   |

## License

Not chosen yet.

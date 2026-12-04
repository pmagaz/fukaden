# Fukaden

**Fukaden** (深伝, "deep legend") is a card battler for the browser, set in feudal Japan. Each
player has a hero with 30 health and a 30-card deck. Spirit, the mana of the game, grows by one
each turn up to ten, and pays for the cards: minions that fight on the board, spells, and face-down
Traps. Bring the enemy hero to zero to win.

- **Three classes:** Ninja, Ronin and Archer, each with its own hero power, cards and play style.
- **Keywords** such as Guard, Charge, Rush, Stealth, Poisonous and Last Breath.
- **Single Player** against the computer (Easy or Normal), with a choice of the computer's class.
- **Challenges** against three bosses with their own decks and super powers.
- **Player vs Player** online: quick match, or a private game shared by code.

Everything runs in the browser; online matches are played on an authoritative server
(`packages/server`) that runs the same rules engine (`packages/engine`).

Documentation: [`doc/README.md`](doc/README.md)

## Quick start

```sh
corepack enable
pnpm install
pnpm dev           # the game against the computer
pnpm dev:online    # the game and the match server, for Player vs Player
```

The match server needs Redis and MongoDB; copy `.env.example` to `.env` and fill it in.

## Scripts

| Script            | What it does                             |
| ----------------- | ---------------------------------------- |
| `pnpm dev`        | Start the client dev server              |
| `pnpm dev:online` | Start the client and the match server    |
| `pnpm server`     | Start the match server                   |
| `pnpm build`      | Build every package                      |
| `pnpm test`       | Run all unit tests (Vitest)              |
| `pnpm e2e`        | Run end-to-end tests (Playwright)        |
| `pnpm lint`       | Lint every package (ESLint)              |
| `pnpm typecheck`  | Type check every package                 |
| `pnpm format`     | Format the repository (Prettier)         |
| `pnpm images`     | Convert new and changed pictures to WebP |

## Deployment

The client is built and published by Netlify (`netlify.toml`). The match server has a Dockerfile
(`packages/server/Dockerfile`) and a Helm chart (`infraestructure/card-game-server`).

## License

[PolyForm Noncommercial 1.0.0](LICENSE.md): free to use, change and share for any noncommercial
purpose, such as personal play, study, research or teaching. Commercial use is not allowed.

The sounds and music in `assets/sound/` are not covered: they come from [Pixabay](https://pixabay.com/)
and are used under the [Pixabay Content License](https://pixabay.com/service/license-summary/), which
does not allow taking them out of the game and redistributing them on their own.

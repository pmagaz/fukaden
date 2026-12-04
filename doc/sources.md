# Sources

Checked on 2026-11-28.

## Game rules

- [Hearthstone Wiki – Gameplay](https://hearthstone.wiki.gg/wiki/Gameplay)
- [Hearthstone Wiki – Battle](https://hearthstone.wiki.gg/wiki/Battle)
- [Hearthstone Wiki – Concede (turn 90 draw)](https://hearthstone.wiki.gg/wiki/Concede)
- [Hearthstone Wiki – GameTag enumeration](https://hearthstone.wiki.gg/wiki/GameTag_enumeration)
- [Wikipedia – Gameplay of Hearthstone](https://en.wikipedia.org/wiki/Gameplay_of_Hearthstone)
- [Icy Veins – Introduction to Hearthstone](https://www.icy-veins.com/hearthstone/introduction-to-hearthstone)
- [Hearthstone Fandom – Ability list](https://hearthstone.fandom.com/wiki/Ability)

## Frontend

- [PixiJS v8 launch](https://pixijs.com/blog/pixi-v8-launches)
- [PixiJS 8.11 (SplitText)](https://pixijs.com/blog/8.11.0)
- [PixiJS 8.20 release](https://gamedev.net/news/5221-pixijs-v8200-released/)
- [PixiJS React v8](https://pixijs.com/blog/pixi-react-v8-live)
- [PixiJS game development guide (size comparison)](https://abratabia.com/pixijs/)
- [Phaser 4.0.0 changelog](https://raw.githubusercontent.com/phaserjs/phaser/HEAD/changelog/v4/4.0/CHANGELOG-v4.0.0.md)
- [Phaser 4.2.1](https://unpkg.com/phaser@4.2.1/CHANGELOG.md)
- [GSAP pricing: now free](https://gsap.com/pricing/)
- [GSAP standard license](https://gsap.com/community/standard-license/docs/v3/Plugins/docs/v3/Plugins/PhysicsPropsPlugin)
- [Motion – layout animations](https://motion.dev/docs/react-layout-animations)

## Backend (Node)

- [Colyseus docs](https://docs.colyseus.io/)
- [Colyseus 0.16 (StateView)](https://colyseus.io/blog/colyseus-016-is-here/)
- [Colyseus 0.17 (reconnection)](https://colyseus.io/blog/colyseus-017-is-here/)
- [Colyseus 0.18 (database, admin)](https://colyseus.io/blog/colyseus-018-is-here/)
- [Colyseus turn-based cards demo](https://colyseus.io/blog/new-demos-realtime-tanks-turnbased-cards/)
- [Nakama vs Colyseus (Heroic Labs forum)](https://forum.heroiclabs.com/t/nakama-vs-colyseus/1632)
- [boardgame.io on GitHub (maintenance status)](https://github.com/google/boardgame.io)

## Backend (Rust)

- [Rust WebSocket guide (axum, tokio-tungstenite)](https://websocket.org/guides/languages/rust/)
- [phase – Rust card engine WebSocket server](https://deepwiki.com/phase-rs/phase/6.1-websocket-server-(phase-server))
- [SpacetimeDB 2.0 launch](https://www.producthunt.com/p/spacetimedb-3/spacetimedb)
- [SpacetimeDB Maincloud pricing](https://spacetimedb.com/maincloud)
- [SpacetimeDB license (BSL 1.1)](https://www.nuget.org/packages/SpacetimeDB.Runtime/2.8.0/License)
- [Elura](https://docs.rs/crate/elura/0.3.0)
- [tapaculo](https://docs.rs/crate/tapaculo/latest)
- [lightyear](https://docs.rs/crate/lightyear/0.29.0)
- [wasm-bindgen vs tsify (Bitwarden)](https://contributing.bitwarden.com/architecture/sdk/web/interoperability)

## AI

- [The Many AI Challenges of Hearthstone](https://arxiv.org/pdf/1907.06562)
- [Improving Hearthstone AI by Combining MCTS and Supervised Learning](https://arxiv.org/pdf/1808.04794)

## Planning doc

- [Web Card Battler — Stack & Build Plan (Claude doc)](https://claude.ai/artifact/Y1urDifRS1jHT85DwSfpDq)

## Sound effects

Recordings in `assets/sound/` were added by the owner on 2026-11-29; which sound uses which file: `packages/client/src/audio/samples.ts`. Source: [Pixabay](https://pixabay.com/), under the [Pixabay Content License](https://pixabay.com/service/license-summary/) ([terms](https://pixabay.com/service/terms/), checked 2026-12-04): free for commercial and noncommercial use, no attribution required, but the files may not be sold or distributed on their own, unchanged (“Standalone”). The page of each file on Pixabay is not recorded.

The music comes from Pixabay too. The menus play `music02.mp3`; a match opens with `music.mp3` or `music03.mp3` at random and alternates between them, see `packages/client/src/audio/tracks.ts`.

All sounds of the game use these files, each for one sound only; the synthesised sounds are gone.

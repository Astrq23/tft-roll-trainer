# Roll Trainer

A shop-roll practice tool for Teamfight Tactics players. Roll, buy, sell and star up units against the clock, then review every missed opportunity, reaction time and gold spent.

**Live:** [tft.astrq.io.vn](https://tft.astrq.io.vn)

## Features

- **Timed roll drills.** Configurable duration, starting gold, level, roll limit and gold budget, with presets from Easy to Hard.
- **Objectives.** Find a champion, reach 2★ or 3★, collect a number of copies, or optimise gold efficiency. Copy drills can start with the rest of the target's copies already on the board and bench, so buying the last *n* copies completes the 3★.
- **Shared champion pool.** Seven simulated opponents hold units, bench and shop slots from the same pool, and keep rolling during the session.
- **Scouting phase.** Ten seconds before the clock starts to inspect every opponent's board and bench.
- **Detailed results.** Miss rate, target buy rate, per-shop response time, gold breakdown, per-champion stats and a filterable event timeline.
- **Deterministic replays.** Every session is a seeded command log that can be verified, replayed with the same seed, or exported as JSON.
- **Sound effects.** Built-in synthesized sounds, replaceable with your own files.
- **Mobile support.** The game view switches to landscape and scales to fit phones and tablets.
- **Local-first.** History, presets and settings are stored in the browser.

## Controls

| Key | Action |
| --- | --- |
| `D` | Refresh shop |
| `F` | Buy XP |
| `E` / `S` | Sell the hovered (or selected) unit |
| `1` | Cycle through players' boards |
| `Enter` | Start rolling during the scouting phase |
| `Space` | Pause / resume |
| `M` | Mute / unmute |
| `Esc` | Back to your board, clear selection |

## Getting started

Requires Node.js 18 or later.

```bash
npm install
npm run dev          # http://localhost:5173
```

| Script | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Type-check and build for production |
| `npm test` | Run the unit tests |
| `npm run typecheck` | Type-check only |
| `npm run pack` | Build a champion pack from `packs-src/<pack>` |
| `npm run pack:scan` | Scan an image folder to scaffold a pack |
| `npm run sounds:check` | List which sound slots have custom files |
| `npm run deploy` | Build and deploy to Cloudflare Workers |

## Tech stack

React 18, TypeScript, Vite, Zustand, Zod and Vitest. Hosted on Cloudflare Workers static assets.

## Project structure

```
src/
├── domain/
│   ├── game/          # Pure game engine: commands, seeded shop, economy, units, upgrades, opponents
│   ├── opportunity/   # Per-slot opportunity lifecycle (open, purchased, missed, expired, blocked)
│   └── analytics/     # Session report: miss rate, latency, gold breakdown
├── data/              # Versioned rulesets and bundled champion packs
├── features/          # Screens: home, scenario setup, game, results (+ session store)
├── infrastructure/    # Seeded PRNG and localStorage persistence
├── shared/            # Audio, device helpers, shared components
├── theme/             # Arena layout
└── tests/             # Engine, opponents, opportunity and pack tests
packs-src/             # Champion pack sources (CSV + images)
scripts/               # Pack builder, pack scanner, sound checker
public/                # Built packs, sounds, cache headers
docs/                  # Pack format and sound documentation
```

The engine is framework-independent: every action is a command applied to an immutable state with a seeded RNG, so a session can be reproduced exactly from its seed and command log.

## Champion packs

A pack describes a set's champions, traits and optional ruleset overrides. Packs are built from CSV files and images with `npm run pack`, or imported as JSON from the setup screen. See [docs/pack-format.md](docs/pack-format.md).

## Custom sounds

Place audio files named after a sound slot (for example `roll.ogg` or `buy.mp3`) in `public/sounds/`. Missing slots fall back to the built-in sounds. See [docs/sounds.md](docs/sounds.md).

## Disclaimer

Roll Trainer is a free, fan-made practice tool and is not endorsed by or affiliated with Riot Games. Teamfight Tactics and all related champion artwork, icons and sounds are trademarks or property of Riot Games, Inc. For the full experience, play [Teamfight Tactics](https://teamfighttactics.leagueoflegends.com).

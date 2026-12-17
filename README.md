<p align="center">
  <img src="./assets/github/banner_vttmmorpg.png" alt="VTTMMORPG Banner" width="100%" />
</p>

<h1 align="center">VTTMMORPG</h1>

<p align="center">
  <strong>Open-Source Browser-Based Gridless Real-Time Tactical MMO-RPG</strong><br />
  Built on ORC-licensed tabletop rules · 20Hz Authoritative Server · 60-FPS HTML5 Canvas · Self-Hosted &amp; Modular
</p>

<p align="center">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-2ea44f.svg" alt="MIT License" /></a>
  <a href="./ORC_NOTICE.md"><img src="https://img.shields.io/badge/Rules-ORC%20License%20v1.0-c8a45c.svg" alt="ORC License" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-22%2B-339933.svg?logo=node.js&logoColor=white" alt="Node.js 22+" /></a>
  <a href="https://github.com/einfachsj/VTTMMORPG/wiki"><img src="https://img.shields.io/badge/Docs-GitHub%20Wiki-7c3aed.svg" alt="GitHub Wiki" /></a>
  <a href="./CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-Welcome-3d75b8.svg" alt="Pull Requests Welcome" /></a>
  <a href="https://github.com/einfachsj/VTTMMORPG"><img src="https://img.shields.io/badge/Open%20Source-100%25-0f766e.svg" alt="Open Source" /></a>
</p>

---

## What Is VTTMMORPG?

**VTTMMORPG** brings deep, crunch-faithful tabletop RPG mechanics into a fluid, real-time multiplayer browser world. There are no rigid square grids and no waiting five minutes for another player to end their turn — every token moves smoothly in exact feet (`1 unit = 1 ft`), weaves around walls, bar counters, tables, and doorways, sits on tavern chairs or campfire logs, explores seamless `120 × 90 ft` connected battlemap chunks across a dynamic Day/Night cycle, casts spells through angular window sightlines, and spends regenerating 3-Action Pips in real-time tactical combat.

Everything runs on pure, zero-build **Node.js 22+ ESM** with built-in SQLite WAL persistence (`node:sqlite`), WebSockets (`ws`), Express 5, and a 60-FPS HTML5 Canvas engine. Clone it, run `npm start`, and host your own realm in under a minute.

> **New!** Browse our full developer & modding documentation on the **[VTTMMORPG GitHub Wiki](https://github.com/einfachsj/VTTMMORPG/wiki)** and see upcoming milestones in [`docs/ROADMAP.md`](./docs/ROADMAP.md).

---

## Core Features

### Real-Time Tactical Combat & ORC Tabletop Rules (`shared/pf2e/`)
- **Regenerating 3-Action Pip Economy**: Classic 3-action tactical depth adapted for fluid real-time play — spend 1, 2, or 3 regenerating action pips on Strikes, Spells, Stride bursts, Shield Raises, and tactical maneuvers.
- **Rolling Multiple Attack Penalty (MAP)**: Accurate standard (`-5 / -10`), agile (`-4 / -8`), and flurry MAP tracking with smooth rolling decay windows.
- **Ground Telegraphs & Degrees of Success**: Animated ground windup shapes (bursts, cones, lines, emanations) paired with exact **4 Degrees of Success** (`Critical Success`, `Success`, `Failure`, `Critical Failure`), `±10` critical thresholds, Nat-20/Nat-1 shifts, non-stacking bonus/penalty resolution (`circumstance`, `item`, `status`, `untyped`), `45+` conditions, resistances/weaknesses/immunities, Shield Block, Persistent Damage, and Dying/Wounded/Hero Points.
- **Autonomous 20Hz Monster AI**: Server-authoritative enemies patrol, detect targets through line-of-sight, broadcast ground telegraphs, flank, pursue, and leash smoothly at 20 ticks per second.

### Seamless World Chunks, Day/Night Filter, Fog of War & Collision Boxes (`shared/world/`)
- **Standardized `120 × 90 ft` World Chunk Streaming**: Walk seamlessly off any open North, South, East, or West map border to transition across **5 handcrafted cohesive battlemaps** (`(0,0)` Wayfarer Tavern, `(0,1)` South Forest Road, `(1,0)` East Woodland Glade, `(-1,0)` West Forest Brook & Bridge, `(0,-1)` North Pine Ridge & Ruined Watchtower) plus an **infinite deterministic procedural frontier** for any `(cx, cy)` coordinate.
- **Dynamic 24-Hour Day/Night Atmospheric Filter (`shared/world/day-night.js`)**: Multi-pass offscreen lighting pipeline (`multiply` sky color-grade + warm flickering hearth/lantern/campfire light pools) that transforms every battlemap seamlessly across **Dawn, Day, Dusk, and Night** — synchronized server-wide and controllable live in `F3`.
- **Per-Object Collision Boxes & Sittable Props**: Every wall, glass window, door, bar counter, table, boulder, tree, and water pool carries an explicit Collision Box hitbox (`blocksMovement`, `blocksSight`, `category`). Click any tavern chair, bar stool, hall bench, or campfire log — or press `E` nearby — to sit smoothly, and press `WASD` to stand back up.
- **Standard 3-State Fog of War & Interactive `F3` Hitbox/FoW Inspector**: Crisp separation between **Unexplored**, **Explored Memory**, and **Active Line-of-Sight** visibility with oblique window viewing angles, plus a dedicated `F3` Debug Layer that visualizes all object Collision Boxes and 3-state FoW cells with live interactive hover tooltips.
- **1:1 V2 World Globe, 5-Stage LOD Pyramid & Hot-Swappable `WorldPack`**: Zoom from a 3D equirectangular globe through Continent, Region, and Local views straight into gridless battle maps, or hot-swap custom world maps in-browser.

### Fullscreen Character Creator & Strict Rule Coach
- **Guided Fullscreen Character Creator**: Build level 1–20 heroes across **16 Ancestries + Heritages**, **30+ Backgrounds**, **23 Classes**, **17 Skills**, **4 Spellcasting Traditions**, and Feats with prerequisite AST verification and 2-feat dedication locks — complete with a live token preview.
- **Authoritative Strict Rule Coach**: Eliminates invalid class/heritage/tradition/boost overlaps both live in the UI and strictly on the server (`HTTP 422` rejection on tampered payloads).

### MMO Economy, P2P Escrow & Modular AI Story-Director
- **Integer Copper-Piece (`cp`) Economy**: Zero floating-point drift across `cp / sp / gp / pp`, item-level price curves (Levels 0–20), Settlement Levels, Earn Income, and Remaster Crafting.
- **Atomic P2P Escrow & Auction House**: Dual-lock, SHA-256 offer-hashed peer-to-peer trading with anti-duplication guarantees alongside a regional Auction House featuring OHLC & volume price charts.
- **Modular AI Story-Director Hook (`server/ai/story-director-hook.js`)**: Runs 100% offline in pass-through mode by default, with a clean timeout-guarded async provider interface so you can plug in Ollama, llama.cpp, OpenAI-compatible APIs, or custom quest engines.
- **Admin Dashboard (`/admin`) & `F3` Live Debug HUD**: Manage live players, unstuck tokens, inspect hitboxes & FoW cells, scrub Day/Night time, jump across world chunks, audit economy metrics, and run live combat/AI/bot-swarm stress tests directly in-browser.

---

## 60-Second Quickstart

**Prerequisites:** [Node.js 22+](https://nodejs.org/) (uses the built-in `node:sqlite` driver — no C++ compiler or external database required).

```bash
git clone https://github.com/einfachsj/VTTMMORPG.git
cd VTTMMORPG
npm install
npm start
```

Open your browser:

| Surface | Local URL | Notes |
| --- | --- | --- |
| **Game Client & Character Creator** | `http://127.0.0.1:3010/` | Fullscreen canvas, real-time combat, world globe |
| **Admin Dashboard** | `http://127.0.0.1:3010/admin/` | Default dev password: `1234` (rotate via `.env`!) |
| **Health & Telemetry JSON** | `http://127.0.0.1:3010/api/health` | Server uptime, shard & AOI metrics |
| **Runtime Config JSON** | `http://127.0.0.1:3010/api/config` | Active `game.config.json` feature flags |

Run the full automated test suite (Node built-in `node:test`):

```bash
npm test
```

---

## Self-Hosting & Docker

Copy the environment template and set strong credentials before exposing your server publicly:

```bash
cp .env.example .env
```

Key environment variables:

```dotenv
GAME_PORT=3010
BIND_HOST=127.0.0.1
ADMIN_PASSWORD=replace-with-strong-password
SESSION_SECRET=replace-with-64-char-random-hex
WORLD_SEED=20261217
SQLITE_PATH=./data/vttmmorpg.db
```

For production **Docker**, **Docker Compose**, **Caddy**, and **Nginx** WebSocket reverse-proxy guides, see [`GITHUB.md`](./GITHUB.md).

---

## Modular Configuration (`config/game.config.json`)

Toggle major systems, tune simulation parameters, customize branding, or enable an AI Story Director without editing source code:

```json
{
  "schemaVersion": "1.0.0",
  "branding": {
    "title": "VTTMMORPG",
    "subtitle": "Real-Time Tactical Tabletop MMO-RPG",
    "fallbackFontStack": "'Cinzel', 'Palatino Linotype', Georgia, serif"
  },
  "features": {
    "startMenuEnabled": true,
    "characterCreatorOnStart": true,
    "fogOfWarEnabled": true,
    "windowAngleSight": true,
    "tacticalCombatAutomation": true,
    "speechBubbleChat": true,
    "aiStoryHookEnabled": false,
    "worldGlobeEnabled": true,
    "economyEnabled": true,
    "f3DebugHudEnabled": true,
    "adminDashboardEnabled": true
  },
  "server": {
    "defaultPort": 3010,
    "startMapId": "tavern_unterwegs",
    "tickRateHz": 20,
    "maxPlayersPerShard": 250,
    "aoiRadiusFt": 115
  },
  "gameplay": {
    "gridlessMovement": true,
    "unitScaleFtPerGrid": 5,
    "defaultVisionRangeFt": 60,
    "windowSightRayCount": 180,
    "speechBubbleDurationMs": 6500,
    "marketTaxPct": 5
  },
  "aiStoryDirector": {
    "provider": "passthrough",
    "timeoutMs": 8000,
    "maxContextMessages": 20,
    "allowStoryPatches": true,
    "allowNpcSpeech": true
  }
}
```

---

## Architecture Map

```text
VTTMMORPG/
├── shared/                    # 100% isomorphic ES2022+ modules (zero Node/DOM globals)
│   ├── pf2e/                  # ORC tabletop rules: math, conditions, classes, feats,
│   │                          # spells, equipment, bestiary, validator, combat & economy
│   ├── world/                 # Seed PRNG, 1:1 V2 World Globe, 5-stage LODs, gridless
│   │                          # geometry, 3-state Fog of War, window sightlines, maps
│   └── protocol/              # Versioned WebSocket & REST packet contracts
├── server/                    # Authoritative 20Hz Node 22+ ESM MMO server
│   ├── index.js               # Express 5 + ws server, 20Hz simulation & AOI broadcast
│   ├── config.js              # Environment & game.config.json loader
│   ├── db/                    # node:sqlite WAL persistence adapter
│   ├── auth/                  # Timing-safe admin auth, HMAC sessions & RBAC
│   ├── mmo/                   # Spatial AOI sharding, monster AI, P2P escrow & market
│   ├── routes/                # REST APIs (characters, world, combat, economy, admin)
│   └── ai/                    # Modular StoryDirectorHook (offline passthrough default)
├── client/                    # Zero-build 60-FPS HTML5 Canvas VTT client
│   ├── index.html             # Minimalist obsidian-gold studio shell
│   ├── css/                   # Responsive fullscreen themes & HUD styles
│   ├── js/                    # Canvas renderer, smooth movement, VFX, creator, sheet,
│   │                          # economy UI, map editor, F3 debug lab, API bridge
│   └── assets/                # Original maps, uniform studio tokens, 3D frames & art
├── admin/                     # Dedicated /admin moderation & telemetry web dashboard
├── config/                    # Modular game.config.json defaults
├── docs/                      # Architecture docs, 60-agent roster & asset style guide
├── scripts/                   # Automated clean release exporter & compliance auditor
└── tests/                     # node:test suites (rules, validator, world, server, combat)
```

For deep architectural details & open-source documentation, check:
- **[VTTMMORPG GitHub Wiki](https://github.com/einfachsj/VTTMMORPG/wiki)** — Full 11-page technical guide (Architecture, Combat, Seamless Chunks, Day/Night Filter, Collision Boxes & FoW, ORC Rules, Economy, AI Hook & Modding)
- [`docs/ROADMAP.md`](./docs/ROADMAP.md) — Open-source roadmap (`v2.2 → v3.0`) & architecture research summary
- [`docs/WORLD_CHUNKS_AND_WIKI_PLAN.md`](./docs/WORLD_CHUNKS_AND_WIKI_PLAN.md) — Standardized `120 × 90 ft` chunk streaming, collision box schema & lighting specs
- [`docs/REALTIME_COMBAT_ARCHITECTURE.md`](./docs/REALTIME_COMBAT_ARCHITECTURE.md) — Real-time 3-action pips, rolling MAP, ground telegraphs & 20Hz AI
- [`docs/VTTMMORPG_60_AGENT_ROSTER.md`](./docs/VTTMMORPG_60_AGENT_ROSTER.md) — Engineering division blueprint
- [`docs/ASSET_STYLE_GUIDE.md`](./docs/ASSET_STYLE_GUIDE.md) — Visual direction, palette & token pipeline
- [`GITHUB.md`](./GITHUB.md) — Self-hosting, Docker, reverse proxies & clean release workflow

---

## Controls & Shortcuts

| Input | Action |
| --- | --- |
| **`W A S D`** / **Arrow Keys** / **Click-Move** | Smooth gridless movement in exact feet with wall & obstacle sliding + automatic N/S/E/W chunk transitions |
| **Click Chair / Stool / Log** or **`E`** | Sit on nearby tavern chairs, bar stools, benches, or campfire logs (move via `WASD` to stand up) |
| **Mouse Wheel** | Continuous zoom across Battle Map, Local, Region, Continent & World Globe LODs |
| **Right-Click Drag** / **Middle-Click Drag** | Pan camera |
| **`1` – `5`** / **Action Bar** | Trigger Strike, Power Cleave, Raise Shield, Demoralize & Battle Surge |
| **Click Door** | Open/close interactive doors and dynamically expand Line of Sight |
| **`Enter`** | Focus world chat (supports speech bubbles, `/roll 1d20+7`, `/r 2d6+4`, `/unstuck`) |
| **`C`** | Toggle Character Sheet |
| **`M`** | Toggle World Globe / Map view |
| **`F3`** | Open Live Debug HUD (Interactive Hitbox & FoW Hover Inspector, Day/Night Time Scrubber, Chunk Navigator, Bot Swarm & Combat Lab) |

---

## Fork It, Build With It, Contribute!

**VTTMMORPG is built to be forked, remixed, and extended.** Whether you want to add new gridless battle maps, homebrew classes and feats, custom spell VFX, a new 20Hz monster behavior tree, or plug in a local LLM as your campaign's AI Story Director — pull requests are warmly welcome!

- Read [`CONTRIBUTING.md`](./CONTRIBUTING.md) for development setup, isomorphic module rules, ORC compliance guidelines, and PR checklists.
- Review [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md) for community standards.
- Check [`SECURITY.md`](./SECURITY.md) for responsible vulnerability reporting and production hardening tips.

---

## Licensing (Dual-Layer: MIT + ORC)

- **Software Source Code**: Licensed under the **MIT License** — see [`LICENSE`](./LICENSE). Free to use, fork, modify, self-host, and redistribute.
- **Open Tabletop Game Mechanics**: Pure setting-neutral Pathfinder 2E Remaster rules mechanics implemented in `shared/pf2e/` are licensed under the **Open RPG Creative (ORC) License v1.0** — see [`ORC_NOTICE.md`](./ORC_NOTICE.md).
- **Zero Third-Party Reserved IP**: VTTMMORPG contains **zero** Paizo Reserved Material or Product Identity — all maps, tokens, character presets, NPCs, lore, and branding are 100% original open-source creations.

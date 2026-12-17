![VTTMMORPG Banner](./assets/github/banner_vttmmorpg.png)

# VTTMMORPG — Self-Hosting, Developer Extension & Clean Release Guide

[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Code License: MIT](https://img.shields.io/badge/Code%20License-MIT-blue.svg)](./LICENSE)
[![Rules: ORC License](https://img.shields.io/badge/Tabletop%20Rules-ORC%20License%20v1.0-c8a45c.svg)](./ORC_NOTICE.md)
[![Self-Hosted](https://img.shields.io/badge/Hosting-Self--Hosted%20%7C%20Docker%20%7C%20Web-0f766e)](#3-self-hosting-guide-node-22-docker--reverse-proxy)

> **VTTMMORPG** (`https://github.com/einfachsj/VTTMMORPG`) is an open-source, self-hostable **gridless real-time tactical tabletop MMO-RPG** featuring regenerating 3-Action Pips, rolling MAP, ground telegraphs, autonomous 20Hz monster AI, 3-state Fog of War with angular window sightlines, a 1:1 V2 World Globe with 5-stage LOD zoom, MMO economy & P2P escrow, an Admin Dashboard, and a modular AI Story-Director hook.

This guide covers the **license & compliance matrix**, the **automated 6-gate release audit (`npm run export:github`)**, **production self-hosting (Node 22+, Docker, Caddy, Nginx)**, **modular configuration (`config/game.config.json`)**, and **extending VTTMMORPG with custom maps, rules, and AI Story Directors**.

---

## 1. Visual Preview — Gridless Tavern Battle Map

![Tavern Battle Map](./client/assets/maps/tavern_battlemap.png)

*Starter scene `tavern_unterwegs`: gridless battle map measured in exact feet (`1 unit = 1 ft`) with walls, interactive doors, angular window viewing cones, uniform studio tokens, speech-bubble world chat, and real-time 3-Action Pip tactical combat.*

---

## 2. License & Automated 6-Gate Compliance Matrix

Every module, artwork asset, and runtime dependency in **VTTMMORPG** is cleanly licensed and verified automatically before publication.

### 2.1 License Matrix

| Category | Paths / Artifacts | License / Status | Public Repository Status |
| --- | --- | --- | --- |
| **Software Source Code** | `server/`, `client/js/`, `client/css/`, `admin/`, `shared/protocol/`, `shared/world/`, `scripts/`, `tests/` | **MIT License** ([`LICENSE`](./LICENSE)) | Included in full |
| **Tabletop Rules Mechanics** | `shared/pf2e/*.js` (4 Degrees of Success, 3-Action Economy, Conditions, Math, Bulk, Economy, Classes, Spells, Feats) | **ORC License v1.0** ([`ORC_NOTICE.md`](./ORC_NOTICE.md)) + MIT (JS code) | Included in full; 100% free of Paizo Reserved Material |
| **Original Art, Maps & Tokens** | `assets/github/banner_vttmmorpg.png`, `client/assets/maps/`, `client/assets/tokens/`, `client/assets/frames/`, `client/assets/bg/` | **Original Project Assets** (no third-party copyrighted art or PDFs) | Included in full |
| **Icons & UI Symbols** | Original HTML5 Canvas vectors, inline SVGs & Unicode glyphs | **Original / MIT** | Included in full |
| **Open-Source Typography** | `config/game.config.json` (`branding.fallbackFontStack`) | **Open-Source / System Fallback** (`'Cinzel', 'Palatino Linotype', Georgia, serif`) | Active default — zero proprietary font redistribution |
| **npm Dependencies** | `express` (MIT), `ws` (MIT), `cookie-parser` (MIT), `dotenv` (BSD-2-Clause) | **100% MIT-compatible** | Installed via `package.json` |
| **Local Runtime & Secrets** | `.env`, `.run/`, `data/*.db*`, `data/uploads/`, local logs, proprietary dev fonts | **Private / Local Only** | Automatically excluded by `npm run export:github` |

### 2.2 Automated 6-Gate Clean Export & Audit (`npm run export:github`)

Running `npm run export:github` constructs a clean, standalone release bundle inside **`dist/github-release/`** and enforces **six mandatory audit gates** (exiting non-zero if any gate fails):

1. **Private, Local & Licensed Artifact Exclusion**: Strips `.env*` (except sanitized `.env.example`), local SQLite databases (`data/*.db*`), user uploads, logs, proprietary local display fonts, and workspace-only draft scripts/docs.
2. **Standalone Web Transformations**: Ensures a clean standalone `client/js/api-bridge.js`, neutral open-source CSS font stacks, web-only server middleware, clean `.env.example`, and clean `config/game.config.json`.
3. **Forbidden Artifact Verification**: Asserts zero private infrastructure scripts, local `.env`, database files, or non-redistributable font binaries remain anywhere in the exported tree.
4. **ORC License Compliance Scan**: Line-by-line scan verifying zero Paizo Reserved Material / Product Identity terms exist anywhere in the exported codebase or documentation.
5. **Secrets, Tokens & Private Infrastructure Scan**: Scans every text file for leaked API keys, bearer/OAuth tokens, PEM private keys, private hostnames, or local workstation paths.
6. **Zero Forbidden Third-Party Brand Scan**: Enforces clean original **VTTMMORPG** branding with zero unrelated third-party VTT brand leaks across all exported code, configs, templates, and documentation.

### 2.3 Release Verification Workflow

```bash
# 1. Run the full test suite
npm test

# 2. Build and audit the clean release bundle in dist/github-release/
npm run export:github

# 3. Verify the standalone release independently
cd dist/github-release
npm ci
npm test

# 4. Publish to GitHub
git init
git add .
git commit -m "release: VTTMMORPG open-source tactical MMO-RPG (MIT + ORC)"
git branch -M main
git remote add origin https://github.com/einfachsj/VTTMMORPG.git
git push -u origin main
```

---

## 3. Self-Hosting Guide (Node 22+, Docker & Reverse Proxy)

You can self-host **VTTMMORPG** on any Linux, macOS, or Windows machine, VPS, or home server with zero external cloud dependencies.

### 3.1 Prerequisites

- **Node.js `>= 22.0.0`** (Node.js 22 LTS or newer recommended — uses Node's built-in `node:sqlite` WAL engine with zero native compilation).
- Optional: **Docker** & **Docker Compose**, plus **Caddy** or **Nginx** for TLS (`https://` / `wss://`).

### 3.2 Option A: Direct Deployment with Node.js 22+

```bash
git clone https://github.com/einfachsj/VTTMMORPG.git
cd VTTMMORPG
npm install
cp .env.example .env
```

Edit `.env` before going public:

```dotenv
GAME_PORT=3010
BIND_HOST=127.0.0.1
GAME_ID=vttmmorpg
GAME_TITLE=VTTMMORPG
GAME_BASE=

# CRITICAL: Change both values before public deployment!
ADMIN_PASSWORD=replace-with-a-strong-unique-password
SESSION_SECRET=replace-with-a-random-64-char-hex-string

# World & Persistence
WORLD_SEED=20261217
WORLD_SCALE=standard
MAX_PLAYERS_PER_SHARD=250
STORAGE_DRIVER=sqlite
SQLITE_PATH=./data/vttmmorpg.db
```

Launch the server:

```bash
# Production start
npm start

# Development mode with auto-reload
npm run dev
```

Your instance is immediately available at:
- **Game Client:** `http://127.0.0.1:3010/`
- **Admin Dashboard:** `http://127.0.0.1:3010/admin/`
- **Health & Telemetry JSON:** `http://127.0.0.1:3010/api/health`
- **WebSocket Endpoint:** `ws://127.0.0.1:3010/ws`

*(Tip for Linux servers: run via `systemd` with `ExecStart=/usr/bin/node /opt/vttmmorpg/server/index.js`, `WorkingDirectory=/opt/vttmmorpg`, and `Restart=on-failure`.)*

---

### 3.3 Option B: Docker & Docker Compose

Create a `Dockerfile` in your deployment root:

```dockerfile
FROM node:22-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .

RUN mkdir -p /app/data && chown -R node:node /app
USER node

ENV NODE_ENV=production \
    BIND_HOST=0.0.0.0 \
    GAME_PORT=3010 \
    SQLITE_PATH=/app/data/vttmmorpg.db

EXPOSE 3010

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3010/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/index.js"]
```

Pair it with `docker-compose.yml`:

```yaml
services:
  vttmmorpg:
    build: .
    container_name: vttmmorpg-server
    restart: unless-stopped
    ports:
      - "127.0.0.1:3010:3010"
    environment:
      BIND_HOST: "0.0.0.0"
      GAME_PORT: "3010"
      ADMIN_PASSWORD: "${ADMIN_PASSWORD:?Set ADMIN_PASSWORD in .env}"
      SESSION_SECRET: "${SESSION_SECRET:?Set SESSION_SECRET in .env}"
      WORLD_SEED: "${WORLD_SEED:-20261217}"
      SQLITE_PATH: "/app/data/vttmmorpg.db"
    volumes:
      - ./data:/app/data
      - ./config/game.config.json:/app/config/game.config.json:ro
```

Start the stack:

```bash
docker compose up -d --build
```

---

### 3.4 Option C: Reverse Proxy with TLS & WebSockets (Caddy & Nginx)

Because **VTTMMORPG** synchronizes 20Hz movement, telegraphs, Fog of War interactions, combat, and chat over **WebSockets (`/ws`)**, ensure your proxy forwards `Upgrade` and `Connection` headers cleanly.

#### Caddy (Automatic HTTPS + WebSockets)

```caddyfile
play.your-domain.example {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3010
}
```

#### Nginx (HTTPS + WebSocket Upgrade)

```nginx
server {
    listen 443 ssl http2;
    server_name play.your-domain.example;

    ssl_certificate     /etc/letsencrypt/live/play.your-domain.example/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/play.your-domain.example/privkey.pem;

    client_max_body_size 25M;

    location /ws {
        proxy_pass http://127.0.0.1:3010/ws;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 3600s;
    }

    location / {
        proxy_pass http://127.0.0.1:3010;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### 3.5 Production Security Checklist

- Rotate the default development admin password (`1234`) via `ADMIN_PASSWORD` in `.env` (see [`SECURITY.md`](./SECURITY.md)).
- Generate a unique 32+ byte cryptographic `SESSION_SECRET`.
- Bind Node to `127.0.0.1` and expose only through a TLS-terminating reverse proxy.
- Schedule regular backups of `data/vttmmorpg.db` (SQLite WAL checkpoint / online backup).

---

## 4. Modular Customization via `config/game.config.json`

Tune branding, gameplay rules, Fog of War raycast density, server tick rate, and AI Story-Director behavior without touching application code:

```json
{
  "schemaVersion": "1.0.0",
  "branding": {
    "title": "VTTMMORPG",
    "subtitle": "Real-Time Tactical Tabletop MMO-RPG",
    "fontFamily": "Cinzel",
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
    "basePaths": ["/"],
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

## 5. Developer Extensions: Custom Maps, Rules & AI Story Directors

### 5.1 Custom Battle Maps & Live `WorldPack` Swapping
- **Live (Zero Downtime)**: Open `/admin` or the in-browser Map Editor, upload a custom map image, calibrate `widthFt` / `heightFt`, draw walls, doors, angular windows, and lighting, and activate your `WorldPack` live.
- **Permanent Scene Code**: Add your original image to `client/assets/maps/<scene>.png`, register its geometry in `shared/world/battle-maps.js`, and set `server.startMapId` in `config/game.config.json`.

### 5.2 Extending Tabletop Rules (`shared/pf2e/`)
All modules under `shared/` are strictly **isomorphic ES2022+** (zero Node built-ins, zero browser globals) so client prediction and authoritative server validation compute identical results:

| File | Extension Scope |
| --- | --- |
| `shared/pf2e/ancestries.js` | Ancestries & Heritages |
| `shared/pf2e/backgrounds.js` | Campaign Backgrounds |
| `shared/pf2e/classes.js` | Classes, Subclasses & Level 1–20 Progressions |
| `shared/pf2e/feats.js` | Feats & Prerequisite AST expressions |
| `shared/pf2e/spells.js` | Spells across `arcane`, `divine`, `occult`, and `primal` traditions |
| `shared/pf2e/equipment.js` | Weapons, Armor, Shields, Runes & Bulk |
| `shared/pf2e/bestiary.js` | Monsters, Hazards & 20Hz AI behavior profiles |
| `shared/pf2e/conditions.js` | Status conditions & modifier rules |

> **ORC Contribution Rule:** Contributions in `shared/pf2e/` must strictly use open ORC-licensed mechanics or original homebrew — never Paizo Reserved Material or copyrighted setting lore (see [`ORC_NOTICE.md`](./ORC_NOTICE.md)).

### 5.3 AI Story-Director Hook (`server/ai/story-director-hook.js`)
Out of the box, `StoryDirectorHook` operates completely offline in **pass-through** mode (`aiStoryHookEnabled: false`). Connect a local LLM (Ollama, llama.cpp), OpenAI-compatible API, or custom quest engine with a single registered provider:

```js
import { StoryDirectorHook } from './server/ai/story-director-hook.js';

const storyDirector = new StoryDirectorHook({
  enabled: true,
  timeoutMs: 8000,
  maxContextMessages: 20,
  allowStoryPatches: true,
  allowNpcSpeech: true,
});

storyDirector.registerProvider(async (ctx, { signal }) => {
  // ctx: { playerId, playerName, character, text, sceneId, positionFt, nearbyNpcs, recentHistory }
  if (!ctx.text.toLowerCase().includes('innkeeper')) {
    return { handled: false, speechBubble: ctx.text, aiReply: null, storyPatch: null };
  }

  return {
    handled: true,
    speechBubble: ctx.text,
    aiReply: {
      speakerId: 'npc_innkeeper_mira',
      speakerName: 'Innkeeper Mira',
      text: 'Welcome, traveler! Strange lanterns have been drifting beyond the East Gate tonight.',
      mood: 'mysterious',
      positionFt: { x: 35, y: 25 },
    },
    storyPatch: {
      sceneFlags: { quest_east_gate_offered: true },
      updateNpcs: [{ id: 'npc_innkeeper_mira', mood: 'mysterious' }],
      spawnNpcs: [],
      triggerEvents: [{ type: 'quest_hint', id: 'east_gate_lanterns' }],
      journalEntries: [
        { title: 'Rumor at the Hearth', content: 'Innkeeper Mira mentioned drifting lanterns near the East Gate.' },
      ],
      combatTrigger: null,
    },
  };
}, { name: 'custom-story-director', version: '1.0.0' });
```

Enable it by setting `features.aiStoryHookEnabled: true` in `config/game.config.json`. Built-in `AbortSignal` timeouts ensure slow or offline backends automatically fall back to pass-through without ever stalling the 20Hz simulation loop.

---

## 6. Testing & Verification

VTTMMORPG uses Node's built-in test runner (`node:test`) with zero external test dependencies:

```bash
# Run the complete test suite
npm test

# Targeted subsystem suites
npm run test:pf2e     # Math, Conditions, Rule Coach Validator, Combat & Economy
npm run test:world    # 1:1 World Globe, LOD Pyramid, Gridless Geometry & Fog of War
npm run test:server   # Authoritative Server, WebSockets, P2P Escrow & Admin API
```

---

## 7. Related Documents

- [`README.md`](./README.md) — Project overview & 60-second quickstart
- [`CONTRIBUTING.md`](./CONTRIBUTING.md) — Contributor & PR guide
- [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md) — Community Code of Conduct (Contributor Covenant v2.1)
- [`SECURITY.md`](./SECURITY.md) — Vulnerability disclosure & production hardening
- [`LICENSE`](./LICENSE) — MIT License (software source code)
- [`ORC_NOTICE.md`](./ORC_NOTICE.md) — Open RPG Creative (ORC) License Notice & IP audit
- [`docs/VTTMMORPG_60_AGENT_ROSTER.md`](./docs/VTTMMORPG_60_AGENT_ROSTER.md) — 60-Agent Engineering Architecture

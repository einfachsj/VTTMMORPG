# VTTMMORPG — Product Roadmap & Architecture Vision

> **VTTMMORPG** is an open-source, browser-native, gridless real-time tactical MMO-RPG powered by **ORC-licensed Pathfinder 2E (Remaster) mechanics**, a **20 Hz authoritative Node.js ESM shard server**, and a **60-FPS HTML5 Canvas engine** with zero build steps.

---

## 1. Executive Vision

Tabletop roleplaying games excel at deep, expressive character builds and high-agency tactical combat, while top-down MMORPGs excel at continuous shared worlds, fluid movement, and effortless drop-in multiplayer. **VTTMMORPG** unites both worlds into a single, self-hostable open-source platform:

- **Crunch-Faithful ORC Rules Without Turn-Locks**: Authentic PF2e Remaster math — Four Degrees of Success (`±10`, Natural 20/1 shifts), non-stacking typed bonuses/penalties (`circumstance`, `item`, `status`, `untyped`), 45+ conditions, flanking, Raise Shield + Shield Block, and a strict zero-overlap Rule Coach — running live in a regenerating 3-Action Pip economy at 20 ticks per second.
- **Exact-Feet Gridless Spatial Immersion**: Continuous Euclidean space (`1.0 world unit = 1.0 ft`) with per-object collision boxes, sittable furniture, dynamic doors, oblique window sightlines, 3-state Fog of War, and a multi-pass 24-hour Day/Night atmospheric lighting pipeline.
- **Seamless Chunk-Streamed Worlds**: Standardized `120 × 90 ft` handcrafted painted battlemap chunks stitched seamlessly into an infinite deterministic procedural frontier, backed by a 5-stage World Globe LOD pyramid and hot-swappable `WorldPack` campaigns.
- **Zero-Build Open-Source Architecture**: Pure **Node.js 22+ ESM**, built-in SQLite WAL (`node:sqlite`), Express 5, WebSockets (`ws`), and isomorphic shared modules (`shared/`) with zero external compilation toolchains, zero proprietary runtime lock-in, and clean automated compliance gates.

---

## 2. Release Timeline & Milestone Status

| Version | Codename / Focus | Status | Highlights |
| :---: | --- | :---: | --- |
| **`v2.0`** | **Core ORC Engine & Wayfarer Tavern** | ✅ Completed | 14+ isomorphic PF2e Remaster modules, Strict Rule Coach, Integer-`cp` Economy, P2P Escrow, Auction House OHLC, 5-Stage World Globe, Wayfarer Tavern `(0, 0)` |
| **`v2.1`** | **20 Hz Real-Time 3-Action Combat** | ✅ Completed | Regenerating 3-Action Pips, Rolling MAP Decay, Ground Telegraphs, Autonomous 20 Hz LoS-Gated Monster AI, Smooth Prediction & Reconciliation |
| **`v2.2`** | **Zero-Flicker Engine, Object Physics, Atmosphere & Chunk Streaming** | ✅ Completed | Zero-Flicker Rendering, Per-Object Collision Boxes & Sittable Props, Interactive `F3` Hitbox/FoW Inspector, 24h Day/Night Filter, Seamless `120 × 90 ft` World Chunk Streaming (5 Cohesive Biomes + Infinite Frontier), 11-Page GitHub Wiki |
| **`v2.3`** | **Expanded Biome Chunks & Persistent World State** | 🧭 Next Up | Dungeon Crypt, River Town Square, Mountain Pass Chunks + Durable SQLite Chunk State Persistence |
| **`v2.4`** | **Co-Op Encounters, Boss Telegraphs, Spatial Audio & Weather** | 📋 Planned | Party & Guild Systems, Multi-Phase Boss Telegraphs, Spatial Web Audio, Dynamic Rain / Mist / Snow Filters |
| **`v2.5`** | **Community Chunk Pack SDK & Visual Chunk Editor** | 📋 Planned | `ChunkPack v1` Validator/CLI + In-Browser WYSIWYG Collision, Seat, Light & Portal Editor |
| **`v3.0`** | **AI Story-Director Providers, Dynamic Quests & Multi-Shard Scaling** | 🔭 Horizon | Local/Cloud LLM Story-Director Adapters, Dynamic Quest Graph Engine, Horizontal Cross-Shard Handoff |

---

## 3. Completed Milestones

### `v2.0` — Core ORC Engine & Wayfarer Tavern Battlemap ✅

Established the isomorphic tabletop foundation and persistent MMO hub:

- **Complete Isomorphic PF2e Remaster Core (`shared/pf2e/`)**:
  - Exact mathematical evaluation of the **Four Degrees of Success**, `±10` critical thresholds, Natural 20/Natural 1 shifts, and deterministic seeded dice rolling (`math.js`, `constants.js`).
  - Strict non-stacking bonus/penalty pipeline (`circumstance`, `item`, `status`, `untyped`) with breakdown audit trails and 45+ automated conditions (`conditions.js`).
  - Full character progression from Level 1–20 across **16 Ancestries + Heritages**, **30+ Backgrounds**, **23 Classes**, **17 Skills**, **4 Spellcasting Traditions**, and prerequisite-AST **Feats** with 2-feat dedication locks.
  - Authoritative **Strict Rule Coach (`validator.js`)** running identically in the fullscreen Character Creator UI and on the server (`HTTP 422` rejection on invalid builds).
- **MMO Economy & Persistence (`shared/pf2e/economy-engine.js`, `server/mmo/trade-market.js`)**:
  - Integer copper-piece (`cp`) ledger (`cp / sp / gp / pp`), integer Bulk & Encumbrance, PF2e Item-Level pricing (Levels 0–20), Settlement Levels, Earn Income, Remaster Crafting, dual-lock SHA-256 atomic P2P Escrow, and a regional Auction House with OHLC and volume charts.
- **Wayfarer Tavern Starter Battlemap (`shared/world/tavern-map.js`, `fog-of-war.js`)**:
  - Pixel-calibrated `120 × 90 ft` starter battlemap (`(0, 0)`) with interactive doors, oblique viewing angles through glass windows, 3-state Fog of War (Unexplored / Explored Memory / Active Visible), unified token dispositions (`player`, `npc`, `hostile`, `peaceful`), and a 5-stage deterministic World Globe LOD pyramid.

---

### `v2.1` — 20 Hz Real-Time 3-Action Combat & Smooth Movement ✅

Replaced turn-blocking initiative queues with simultaneous tactical combat built for shared MMO shards (`docs/REALTIME_COMBAT_ARCHITECTURE.md`):

- **Regenerating 3-Action Pip Economy (`shared/pf2e/realtime-combat.js`)**:
  - Every combatant holds up to `3` Action Pips refilling continuously (`1.6 s` per pip), spending `1–2` pips on Strikes, Power Cleave, Raise Shield, Demoralize, and Battle Surge.
- **Rolling Multiple Attack Penalty (MAP)**:
  - Authentic Standard (`0 / -5 / -10`), Agile (`0 / -4 / -8`), and Flurry MAP tracking over a rolling `4.5 s` decay window, encouraging authentic strike-defend-reposition cadence.
- **Server-Scheduled Ground Telegraphs & Autonomous 20 Hz Monster AI**:
  - Enemies run an authoritative state machine (`Idle → Chase → Windup → Engaged → Return / Leash → Dead → Respawn`) strictly gated by Line of Sight (zero wallhack aggro).
  - Crimson directional cone and burst telegraphs (`0.85 s` windup) reward manual sidestepping (`DODGED!`), automatic `Shield Block` reactions (`-Hardness`), and geometric **Flanking** (`-2` Off-Guard AC).
- **Smooth Client Movement & Spatial AOI (`server/mmo/shard-manager.js`, `client/js/canvas-engine.js`)**:
  - Velocity-smoothed WASD and click-to-move prediction with sub-stepped tangent wall sliding, lag-tolerant server reconciliation, and $O(k)$ Spatial Hash Grid AOI (`cellSizeFt = 30`).

---

### `v2.2` — Zero-Flicker Engine, Per-Object Collision, Day/Night Atmosphere & Seamless World Chunk Streaming ✅

Delivered major visual polish, physical world interactivity, seamless open-world traversal, and open-source documentation:

- **Zero-Flicker Rendering Engine (`client/js/token-renderer.js`, `client/js/canvas-engine.js`)**:
  - Eliminated token portrait, bezel, and nameplate flicker through persistent pre-decoded bitmap caches, deterministic single-pass compositing, decoupled 60-FPS render interpolation vs. 20 Hz network snapshots, sub-pixel quantization guards, and entity grace-TTL eviction at AOI boundaries.
- **Per-Object Collision Boxes & Sittable Props (`shared/world/tavern-map.js`, `fog-of-war.js`)**:
  - Every interactive prop — oak tables, L-shaped bar counter, keg rack, stone hearth, supply crates, writing desk, iron chest, pine trees, boulders, and individual tavern chairs & bar stools — carries an explicit per-object collision shape (`rect`, `circle`, `capsule`, or `polygon`) with independent `blocksMovement` and `blocksSight` flags.
  - Players can click or press `E` near any tavern chair or bar stool to smoothly snap into `seatPos` aligned to `seatFacingRad`, with server-authoritative seat occupancy tracking and instant stand-up on movement or combat input.
- **Interactive Debug Hitbox & FoW Inspector (`client/js/debug-hud.js`, `canvas-engine.js`)**:
  - Upgraded the `F3` live telemetry panel into a full visual geometry debugger: toggle per-object collision outlines, sittable seat vectors, wall/door/window occlusion channels, live visibility raycast fans, FoW exploration cells, chunk portal zones, and click-to-inspect entity/object metadata.
- **Dynamic 24-Hour Day/Night Atmospheric Filter (`shared/world/day-night.js`, `canvas-engine.js`)**:
  - Isomorphic 24-hour solar LUT driving a multi-pass offscreen `multiply` sky-tint buffer combined with radial `destination-out` / additive point-light pools around hearth fires, lanterns, chandeliers, and courtyard moonlight — achieving cinematic dusk, night, and dawn lighting at `< 1.2 ms/frame` on pure HTML5 Canvas 2D.
- **Seamless `120 × 90 ft` World Chunk Streaming + 5 Cohesive Battlemaps + Infinite Procedural Frontier (`shared/world/world-chunks.js`)**:
  - Standardized `(cx, cy)` world lattice centered on `(0, 0)` **The Wayfarer Tavern**, surrounded by **4 cohesive illustrated neighboring biome chunks** (North, South, East, West) with matching N/S/E/W corridor portals, plus a deterministic seeded **infinite procedural frontier** beyond the handcrafted core.
  - 3×3 neighborhood chunk prefetching, seamless walk-across edge transitions with border hysteresis, and automatic shard synchronization.
- **Live Open-Source GitHub Wiki**:
  - Complete **11-page GitHub Wiki** (plus `_Sidebar.md` and `_Footer.md`) covering onboarding, ORC rules, real-time combat, world chunk authoring, lighting/FoW, economy, AI Story-Director plugins, and contributor workflows.

---

## 4. Near-Term & Horizon Milestones

### `v2.3` — Expanded Handcrafted Biome Chunks & Persistent World State 🧭

Deepens world exploration and makes player actions endure across server sessions:

- **3 New Illustrated `120 × 90 ft` Biome Chunks**:
  - **Dungeon Crypt**: Multi-chamber stone catacombs featuring secret push-wall doors, flickering wall braziers, narrow tactical chokepoints, sarcophagi collision cover, and patrolling skeletal guardians.
  - **River Town Square**: Stone bridge crossings, bustling timber market stalls, town watch NPCs, Settlement Level 6 merchant inventories, and an expanded public auction board.
  - **Mountain Pass**: Switchback cliff trails, boulder cover clusters, elevated ambush ledges with one-way sightlines, and high-level frontier encounters.
- **Persistent Chunk & World State (`server/db/sqlite-store.js`)**:
  - SQLite WAL persistence for per-chunk door open/locked states, boss respawn timers, discovered region flags, interactive lever/brazier toggles, and temporary player-placed campfires or waypoint banners.
  - Graceful restart recovery so players log back into the exact chunk `(cx, cy)` and world state they left.

---

### `v2.4` — Party & Guild Encounters, Live Co-Op Boss Telegraphs, Spatial Audio & Weather Filters 📋

Elevates group play and sensory immersion in shared shards:

- **Party & Guild Systems**:
  - Instant party invites (up to 6 adventurers) and persistent Guild rosters with shared party HUD frames, live ally HP/Action-Pip/Condition indicators, party-scoped chat, and configurable fair-share loot/XP distribution.
- **Live Co-Op Boss Telegraphs**:
  - Multi-phase world-boss and dungeon-boss encounter scripts supporting synchronized cooperative mechanics: soak-stack circles (splitting damage across allies), expanding shockwave rings, sweeping 180° dragon/construct cleaves, targeted line beams, and add-wave summon portals.
- **Spatial Web Audio Engine**:
  - Zero-dependency Web Audio API spatial mixer panning ambient loops (hearth crackle, tavern murmur, river rapids, howling mountain wind) and combat effects (blade impacts, shield blocks, spell casts, footsteps by surface type) by Euclidean distance and Line-of-Sight muffling.
- **Dynamic Weather Filters**:
  - Composable offscreen weather layer plugged directly into the Day/Night atmospheric pipeline:
    - **Rain**: Diagonal wind-driven streaks, puddle ripples on exterior floors, subtle cool desaturation, and interior roof masking so rain stays outside the tavern walls.
    - **Drifting Mist / Fog**: Multi-octave scrolling translucent fog banks over swamps, forests, and dawn glades.
    - **Snow**: Parallax wind-swept flakes with crisp twilight scattering.

---

### `v2.5` — Community Chunk Pack SDK & Visual Chunk Editor 📋

Empowers GMs, map artists, and open-source creators to ship entire campaign realms without touching server code:

- **Community `ChunkPack v1` SDK**:
  - Open JSON Schema + zero-dependency Node.js CLI (`npm run chunkpack:validate`) verifying chunk dimensions (`120 × 90 ft`), artwork resolution (`1200 × 900` / `2400 × 1800`), N/S/E/W portal clearance, valid PF2e-ORC stat blocks, and clean asset packaging.
  - Support for multi-chunk stitched zones (`N × M` contiguous regions) with custom ambient LUT presets, NPC dialogue graphs, and regional loot tables.
- **In-Browser Visual Chunk Editor (`client/js/map-editor-ui.js`)**:
  - Full WYSIWYG authoring workbench: drag-draw wall/door/window segments, stamp and rotate per-object collision boxes, place sittable furniture anchors with visual facing arrows, paint interior roof masks (for weather & Day/Night indoor floors), scrub the 24-hour clock live to inspect light pools, and hot-swap edited chunks into the running server with one click.

---

### `v3.0` — AI Story-Director Providers, Dynamic Quests & Multi-Shard Horizontal Scaling 🔭

Prepares VTTMMORPG for living, reactive campaigns and large-scale community servers:

- **Turnkey AI Story-Director Providers (`server/ai/story-director-hook.js`)**:
  - Official reference adapters for **local self-hosted models** (Ollama, `llama.cpp` server), **OpenAI-compatible REST endpoints**, and **deterministic offline narrative state machines** — all strictly timeout-guarded, sandboxed behind validated `storyPatch` schemas, and opt-in (default pass-through requires zero API keys).
- **Dynamic Quest Graph Engine**:
  - Reactive quest arcs triggered by NPC dialogue, cleared frontier chunks, regional Auction House shortages, and faction reputation milestones — updating player journals, spawning dynamic escort/bounty encounters, and modifying settlement states.
- **Multi-Shard Horizontal Scaling**:
  - Partition the `(cx, cy)` chunk lattice across multiple Node.js worker processes or distributed containers coordinated over a pluggable pub/sub bus (Redis / NATS) and PostgreSQL/SQLite storage adapter.
  - Seamless cross-shard player session transfer during chunk-edge transitions, preserving active combat states, buffs, inventories, and party memberships with sub-50 ms handoff latency.

---

## 5. Architecture & Research Summary

### Classic Turn-Based VTTs vs. 2D Top-Down MMORPG Chunk Streaming

Designing a browser-native VTT-MMORPG exposes a fundamental tension between two mature genres. Our architecture deliberately synthesizes the strengths of both while discarding the bottlenecks of each:

| Dimension | Classic Turn-Based Tabletop VTT | Traditional 2D Tile-Grid MMORPG | **VTTMMORPG Hybrid Architecture** |
| --- | --- | --- | --- |
| **Time & Combat Flow** | Blocking initiative turns; 1 actor moves while everyone waits | Real-time action ticks; shallow stat/cooldown spam | **20 Hz simultaneous ticks** with **regenerating 3-Action Pips**, rolling **MAP**, and **4 Degrees of Success** |
| **Spatial Representation** | Single isolated battlemap per scene; manual GM map switching | Repetitive 32×32 micro-tile grids; rigid tile snapping | **Continuous exact-feet (`1 unit = 1 ft`)** inside **standardized `120 × 90 ft` painted chunks** |
| **Network Scaling** | Broadcasts full scene state to small tables (4–8 players) | Spatial AOI cells + zone/channel sharding | **$O(k)$ Spatial Hash Grid AOI (`30 ft` cells)** + **3×3 chunk subscriptions** |
| **Rendering & Depth** | Flat overhead tokens on static image layers | Tile layers with Y-sorted sprites and lightmaps | **Zero-flicker bitmap cache**, **Y-sorted props/tokens**, and **offscreen `multiply` Day/Night + light pools** |
| **Lighting & Fog** | Heavy raytraced shaders or expensive per-frame poly sweeps | Pre-baked static tile tinting, rarely true Line of Sight | **Exact endpoint raycast 3-state FoW** + **oblique window cones** + **`< 1.2 ms` Canvas 2D atmospheric pass** |
| **World Continuity** | Disconnected scenes; loading modal on every map change | Seamless world streaming across adjacent zones | **Seamless N/S/E/W edge transitions** across handcrafted biomes into an **infinite seeded frontier** |

---

### Why These Four Architectural Choices Win in the Browser

#### 1. Standardized `120 × 90 ft` Painted Battlemap Chunks (`1200 × 900 px` at `10 px/ft`)

- **Tactical Goldilocks Envelope**: At `120 × 90 ft`, a single chunk fits natural tabletop engagement ranges (4–5 full Strides end-to-end, standard `60 ft` Darkvision radius, and `30–60 ft` spell/ranged lines) while matching standard 16:9 / 4:3 desktop viewports cleanly without excessive zooming.
- **Predictable Memory & Bandwidth Footprint**: A canonical `1200 × 900` RGBA bitmap occupies `~4.3 MB` in GPU memory (`~38.8 MB` for a full 3×3 neighborhood of 9 resident chunks) and compresses to `300–700 KB` over the wire as PNG/WebP — trivial for modern browsers and mobile devices alike.
- **Painterly Quality Without Tile Seams**: Hand-painted chunks preserve the bespoke craftsmanship of tabletop battlemaps (curved cobblestones, weathered tavern planks, organic forest clearings) while still plugging cleanly into an infinite mathematical chunk lattice via standardized N/S/E/W corridor gates.

#### 2. Spatial Hash Grid AOI (`cellSizeFt = 30`) + 3×3 Chunk Prefetching

- **Eliminating $O(N^2)$ Broadcast Meltdown**: Broadcasting every entity update to every connected socket breaks down around ~80 concurrent players. By partitioning active chunk entities into a uniform `30 ft` Spatial Hash Grid (`server/mmo/shard-manager.js`), each player receives 20 Hz deltas only for entities inside their local interest radius ($O(k)$ fan-out), keeping bandwidth flat even as total shard population scales into the thousands.
- **Zero-Hitch Border Crossings**: As soon as a player enters chunk `(cx, cy)`, the client silently prefetches metadata and bitmaps for the 8 adjacent chunks `(cx ± 1, cy ± 1)` into an LRU cache. Walking across a North, South, East, or West portal requires zero network blocking or fade-to-black loading screens.

#### 3. Deterministic Y-Sorting with Layered Depth Passes

- Pure flat overhead rendering makes chairs, tables, pillars, and tree canopies feel lifeless. Instead of adopting a heavy 3D WebGL scene graph, VTTMMORPG sorts tokens, seated characters, and mid-height furniture by baseline `y` coordinate (with explicit `'floor'`, `'y-sort'`, and `'overhead'` depth buckets).
- Combined with per-object collision boxes (`blocksMovement` decoupled from `blocksSight`), characters naturally tuck behind bar counters, sit flush inside oak chairs facing tables, and walk underneath overhanging pine canopies — all inside a lightweight Canvas 2D loop.

#### 4. Offscreen `multiply` Sky Grade + Dynamic Point-Light Pools

- Real-time WebGL deferred lighting introduces shader-compilation stalls, context-loss handling, and GPU driver quirks across low-end laptops and embedded browsers.
- Instead, VTTMMORPG renders the 24-hour ambient color tint onto a **half-resolution offscreen buffer**, carves warm light clearance around active torches, hearths, and lanterns via radial `destination-out` gradients, composites the darkness mask onto the battlemap using `globalCompositeOperation = 'multiply'` (preserving saturation and painted wood/stone grain), and adds subtle `lighter` flame blooms.
- The entire Day/Night atmospheric stack executes in **`< 1.2 ms/frame`** on standard Canvas 2D, seamlessly integrates with our 3-state Fog of War layer above it, and remains 100% deterministic via an isomorphic 24-hour LUT (`shared/world/day-night.js`).

---

## 6. How Community Contributors Can Build With Us

VTTMMORPG is MIT-licensed code paired with ORC-licensed tabletop rules (`ORC_NOTICE.md`), and every major subsystem is designed around crisp, self-contained extension points.

### 1. Build & Contribute Custom `120 × 90 ft` Chunks

1. Paint or export a `1200 × 900 px` (`10 px/ft`) top-down map keeping the standardized N/S/E/W corridor portals clear (`x ∈ [52, 68]` on North/South edges; `y ∈ [37, 53]` on West/East edges — see [`docs/WORLD_CHUNKS_AND_WIKI_PLAN.md`](./WORLD_CHUNKS_AND_WIKI_PLAN.md)).
2. Author the chunk manifest (`walls`, `objects` with per-object collision boxes and `sittable` anchors, `lights`, `spawns`, and ambient zone flags) inside `shared/world/`.
3. Launch locally (`npm start`), press **`F3`** to open the **Hitbox & FoW Inspector**, verify every wall, window cone, obstacle box, and chair facing vector, and submit a Pull Request.

### 2. Extend Isomorphic ORC Rules Modules (`shared/pf2e/`)

- Add new feats (`feats.js`), spells (`spells.js`), ancestries (`ancestries.js`), equipment/runes (`equipment.js`), or bestiary creatures (`bestiary.js`).
- **Golden Rules for `shared/`**:
  - Zero Node-only builtins (`node:fs`, `node:crypto`, `node:sqlite`) and zero browser globals (`window`, `document`). Inject RNG and timestamps explicitly.
  - Use integer copper pieces (`cp`), integer bulk units (`1 Bulk = 10`, `1 Light = 1`), and continuous Feet (`ft`).
  - Use **100% ORC-clean terminology** (zero third-party Product Identity or Reserved Material).
  - Add deterministic unit assertions under `tests/` and verify with `npm test`.

### 3. Build an AI Story-Director Plugin (`server/ai/story-director-hook.js`)

Register any async narrative engine — local Ollama model, rule-based quest master, or cloud LLM — without modifying core server routes:

```js
import { StoryDirectorHook } from './server/ai/story-director-hook.js';

const director = new StoryDirectorHook({ enabled: true, timeoutMs: 8000 });

director.registerProvider(async (ctx, { signal }) => {
  // ctx = { playerId, playerName, character, text, sceneId, positionFt, nearbyNpcs, recentHistory }
  if (!ctx.text.toLowerCase().includes('rumor')) {
    return { handled: false, speechBubble: ctx.text, aiReply: null, storyPatch: null };
  }

  return {
    handled: true,
    speechBubble: ctx.text,
    aiReply: {
      speakerId: 'npc-innkeeper',
      speakerName: 'Bram the Innkeeper',
      text: 'Travelers spotted lantern-lights drifting along the Mossbrook trail at dusk.',
      mood: 'mysterious',
      positionFt: { x: 26.0, y: 20.5 },
    },
    storyPatch: {
      sceneFlags: { mossbrook_rumor_heard: true },
      journalEntries: [
        {
          title: 'Lanterns at Mossbrook',
          content: 'Bram warned of strange lights east of the Wayfarer Tavern after sunset.',
        },
      ],
    },
  };
}, { name: 'local-tavern-director', version: '1.0.0' });
```

### Quick Developer Commands

```bash
npm install               # Install Express 5, ws, and dotenv
npm test                  # Run full automated node:test regression suite
npm start                 # Launch local server at http://127.0.0.1:3010 (Admin: /admin)
npm run export:github     # Run standalone release packaging & 6-gate compliance audit
```

### Related Documentation

- **[World Chunks, Wave Blueprint & Wiki Plan](./WORLD_CHUNKS_AND_WIKI_PLAN.md)** — Full 80-Agent Wave orchestration, chunk contracts, collision schemas, Day/Night pipeline, and 11-page Wiki blueprint.
- **[Real-Time Combat Architecture](./REALTIME_COMBAT_ARCHITECTURE.md)** — Deep technical reference for the 20 Hz 3-Action Pip engine, rolling MAP, telegraphs, and monster AI.
- **[Asset Style Guide](./ASSET_STYLE_GUIDE.md)** — Lighting, top-down projection, studio token bezels, and painted battlemap cohesion standards.
- **[Contributing Guide](../CONTRIBUTING.md)** & **[ORC License Notice](../ORC_NOTICE.md)** — PR guidelines, coding conventions, and open-gaming license compliance.

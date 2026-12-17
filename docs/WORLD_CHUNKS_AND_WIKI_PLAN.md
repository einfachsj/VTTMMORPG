# VTTMMORPG — World Chunks, 80-Agent Wave Plan & Open-Source Wiki Blueprint

> Master Engineering Blueprint & Multi-Wave Orchestration Plan for **VTTMMORPG `v2.2`**, covering zero-flicker rendering, per-object collision boxes & sittable props, interactive `F3` inspection, dynamic 24-hour Day/Night atmospheric lighting, seamless `120 × 90 ft` world chunk streaming, and the 11-page open-source GitHub Wiki.

---

## 1. Orchestration Philosophy & Staged 80-Agent Wave Plan

To evolve VTTMMORPG from a single-tavern prototype into a zero-flicker, chunk-streamed top-down VTT-MMORPG without merge conflicts or regressions, engineering execution is organized into a **staged 80-Agent Wave Plan** (80+ specialized engineering slots spanning **Agent IDs `01–90`** across **4 sequential Waves of 20–25 agents each**).

### Non-Negotiable Coordination Invariants

1. **Zero Overlapping File Ownership Within a Wave**: Every squad inside an active wave holds an exclusive write lock over its assigned files. Cross-squad integration happens strictly at wave boundaries through frozen contracts documented below.
2. **Strict `shared/` Isomorphism**: Every module under `shared/` (`world-chunks.js`, `day-night.js`, `tavern-map.js`, `fog-of-war.js`, `gridless-geometry.js`) must execute identically in Node.js 22+ and modern browsers with zero Node builtins and zero DOM globals.
3. **Continuous Feet & Integer Economy**: All spatial physics, chunk seams, seats, and lighting radii operate in Euclidean Feet (`1.0 unit = 1.0 ft`).
4. **Automated Gate Enforcement**: No wave closes until `npm test` passes 100%; final release requires a full pass across all **6 Automated Release Audit Gates** (`npm run export:github`).

### Wave Dependency & Execution Flow

```mermaid
flowchart LR
    W1["Wave 1 (Agents 01-20)<br/>Zero-Flicker Engine, Blueprint<br/>& Chunk Art Batch 1"]
    W2["Wave 2 (Agents 21-45)<br/>Object Hitboxes, Sittable Props,<br/>F3 Inspector, Day/Night & Art Batch 2"]
    W3["Wave 3 (Agents 46-70)<br/>120x90 ft World Chunk Streaming,<br/>5 Biomes + Infinite Frontier"]
    W4["Wave 4 (Agents 71-90)<br/>Regression Tests, 11-Page Wiki<br/>& 6-Gate Clean Release"]

    W1 -->|"Frozen Contracts &<br/>Flicker-Free Loop"| W2
    W2 -->|"Object Physics, LUT &<br/>Cohesive 5-Map Art"| W3
    W3 -->|"Live 3x3 Chunk Streaming<br/>& Edge Transitions"| W4
```

---

### Wave Breakdown & Exclusive File Ownership Matrix

#### Wave 1 (Agents `01–20`) — Token Flicker Root-Cause Elimination, Architecture Research, Master Roadmap & Cohesive Chunk Art Batch 1

| Squad | Agents | Mission | Exclusive Write Scope | Exit Gate |
| :---: | :---: | --- | --- | --- |
| **Squad 1A** | `01–08` | **Zero-Flicker Token & Canvas Engine**: Audit and eliminate all portrait, bezel, nameplate, and interpolation flicker sources (persistent decoded bitmap cache, decoupled 60-FPS RAF vs. 20 Hz snapshot interpolation, sub-pixel quantization guard, AOI border grace-TTL for `_renderPos`). | `client/js/token-renderer.js`, `client/js/canvas-engine.js` (render cache & interpolation core) | Zero single-frame alpha drops or sprite pops under 20 Hz movement + 50-bot stress |
| **Squad 1B** | `09–14` | **Architecture Research & Blueprints**: Comparative VTT vs. MMORPG chunk research, product roadmap (`v2.0–v3.0`), and formal specs for Chunks, Collision Boxes, Day/Night, and Wiki. | `docs/ROADMAP.md`, `docs/WORLD_CHUNKS_AND_WIKI_PLAN.md` | Frozen contracts approved for Waves 2–4; zero forbidden terms |
| **Squad 1C** | `15–20` | **Cohesive Chunk Art Pipeline — Batch 1**: Calibrate top-down perspective (`10 px/ft`), ambient hue, foliage grain, and edge palettes to `(0, 0)` Wayfarer Tavern; deliver painted `1200 × 900` North & East neighbor biome chunks. | `client/assets/maps/chunk_0_-1_*.png`, `client/assets/maps/chunk_1_0_*.png` | Seamless color & corridor alignment with `(0, 0)` North/East borders |

#### Wave 2 (Agents `21–45`) — Per-Object Collision Boxes, Sittable Tavern Chairs & Stools, Interactive Debug Inspector, Multi-Pass Day/Night Filter & Chunk Art Batch 2

| Squad | Agents | Mission | Exclusive Write Scope | Exit Gate |
| :---: | :---: | --- | --- | --- |
| **Squad 2A** | `21–28` | **Per-Object Collision Boxes & Sittable Props**: Upgrade obstacle geometry to unified per-object schemas (`rect`, `circle`, `capsule`, `polygon`), add individual tavern chairs & bar stools with `sittable`, `seatPos`, `seatFacingRad`, and wire server-authoritative sit/stand occupancy sync. | `shared/world/tavern-map.js`, `shared/world/fog-of-war.js`, `shared/world/gridless-geometry.js`, `server/mmo/shard-manager.js` (seat handlers) | Players smoothly slide around every object, sit/stand on all tavern seats without overlap or wall clipping |
| **Squad 2B** | `29–34` | **Interactive Debug Hitbox & FoW Inspector**: Extend `F3` telemetry with interactive toggles for per-object hitboxes, seat facing vectors, wall/door/window occlusion channels, live visibility raycast fans, FoW exploration cells, and click-to-inspect object readouts. | `client/js/debug-hud.js`, `client/js/canvas-engine.js` (debug inspector overlay pass) | All geometry layers toggle cleanly at 60 FPS with accurate hover/click inspection |
| **Squad 2C** | `35–40` | **Multi-Pass Day/Night Atmospheric Filter**: Build isomorphic 24-hour solar LUT (`shared/world/day-night.js`), offscreen `multiply` sky-tint buffer + radial `destination-out`/additive point-light pools, indoor floor clamping, and live world-clock sync + `F3` time scrubber. | `shared/world/day-night.js`, `client/js/canvas-engine.js` (atmospheric lighting pass), `server/routes/api-routes.js` (world clock controls) | Smooth 24h progression with flickering hearth/lantern pools in `< 1.2 ms/frame` |
| **Squad 2D** | `41–45` | **Cohesive Chunk Art Pipeline — Batch 2**: Deliver painted `1200 × 900` South & West neighbor biome chunks matching `(0, 0)` courtyard road and west forest trails, plus full 5-map edge seam verification. | `client/assets/maps/chunk_0_1_*.png`, `client/assets/maps/chunk_-1_0_*.png` | All 4 cardinal neighbors align cleanly at `(0, 0)` portals |

#### Wave 3 (Agents `46–70`) — Standardized `120 × 90 ft` Seamless World Chunk Streaming & N/S/E/W Edge Transitions

| Squad | Agents | Mission | Exclusive Write Scope | Exit Gate |
| :---: | :---: | --- | --- | --- |
| **Squad 3A** | `46–54` | **Isomorphic Chunk Registry & Procedural Frontier**: Implement `shared/world/world-chunks.js` uniting `(0, 0)` Wayfarer Tavern, 4 illustrated neighboring biome chunks, and deterministic seeded procedural frontier chunks (`(|cx| + |cy| > 1)`) with guaranteed N/S/E/W corridor connectivity. | `shared/world/world-chunks.js`, `shared/world/battle-maps.js` | Deterministic chunk lookup for any integer `(cx, cy)` with identical client/server geometry |
| **Squad 3B** | `55–62` | **Authoritative Multi-Chunk Shard Streaming**: Upgrade `ShardManager` and `messages.js` for dynamic on-demand chunk instantiation, 3×3 neighborhood chunk subscriptions, server-validated N/S/E/W border crossing handoffs with hysteresis, and idle frontier chunk hibernation. | `shared/protocol/messages.js`, `server/mmo/shard-manager.js` (chunk streaming), `server/index.js` | Zero entity loss or rubber-banding across repeated N/S/E/W transitions |
| **Squad 3C** | `63–70` | **Client 3×3 Chunk Prefetcher & Seamless Transitions**: Implement LRU chunk bitmap cache, automatic 3×3 prefetching on chunk entry, smooth camera handoff across borders, procedural canvas painting for frontier chunks, and subtle coordinate HUD (`(cx, cy)` + biome title toast). | `client/js/canvas-engine.js` (chunk cache & procedural renderer), `client/js/main.js`, `client/index.html` | Instant walk-across transitions with zero white frames or loading spinners |

#### Wave 4 (Agents `71–90`) — Full Regression Test Suite, 11-Page Open-Source GitHub Wiki & Clean 6-Gate Release Verification

| Squad | Agents | Mission | Exclusive Write Scope | Exit Gate |
| :---: | :---: | --- | --- | --- |
| **Squad 4A** | `71–78` | **Full Regression & Integration Test Suite**: Author and execute `node:test` suites covering per-object collision boxes, seat occupancy & stand-up safety, 24h Day/Night LUT invariants, 5-chunk handcrafted manifests, deterministic frontier generation, and live WS N/S/E/W chunk transitions. | `tests/*.test.js` | `npm test` 100% green across all suites |
| **Squad 4B** | `79–85` | **11-Page Open-Source GitHub Wiki**: Author all 11 publication-grade English wiki pages plus `_Sidebar.md` and `_Footer.md` with architecture diagrams, API references, and contributor guides. | `wiki/*.md` (GitHub Wiki staging & sync bundle) | Complete 11-page coverage, zero broken internal wiki links, 100% ORC-clean |
| **Squad 4C** | `86–90` | **6-Gate Clean Release Verification**: Update release exporter doc index to include `ROADMAP.md` and `WORLD_CHUNKS_AND_WIKI_PLAN.md`, run `npm run export:github`, and certify all 6 automated compliance gates pass with zero violations. | `scripts/export-github.mjs`, `README.md`, `dist/github-release/` (generated) | 6/6 Release Audit Gates PASS, zero secrets, zero forbidden terms |

---

## 2. Engineering Specification 1: Standardized Battlemap Chunk Contract (`120 × 90 ft`)

Every playable battlemap area in the continuous world conforms to one immutable spatial contract so handcrafted art and procedural frontier tiles interoperate seamlessly.

### 2.1 Canonical Dimensions & Coordinate Addressing

| Constant | Value | Description |
| --- | --- | --- |
| `CHUNK_WIDTH_FT` | `120` | Exact horizontal span in Euclidean Feet (`x ∈ [0, 120]`) |
| `CHUNK_HEIGHT_FT` | `90` | Exact vertical span in Euclidean Feet (`y ∈ [0, 90]`) |
| `CANONICAL_PX_PER_FT` | `10` | Native painted artwork scale (`1200 × 900 px` base; optional `2400 × 1800 px` 2x HiDPI tier) |
| `ORIGIN_CHUNK` | `(0, 0)` | **The Wayfarer Tavern** (`chunk_0_0` / `TAVERN_MAP_ID`), anchor of the world lattice |
| `CHUNK_KEY(cx, cy)` | `` `chunk_${cx}_${cy}` `` | Deterministic canonical identifier (e.g., `chunk_0_0`, `chunk_0_-1`, `chunk_1_0`) |

Global continuous coordinates map bijectively to local chunk coordinates:

$$\text{worldX} = cx \cdot 120 + x_{\text{local}}, \qquad \text{worldY} = cy \cdot 90 + y_{\text{local}}$$

$$cx = \left\lfloor \frac{\text{worldX}}{120} \right\rfloor, \qquad cy = \left\lfloor \frac{\text{worldY}}{90} \right\rfloor$$

### 2.2 Standardized N/S/E/W Corridor Portal Contract

Every chunk — handcrafted or procedurally generated — guarantees clear, walkable corridor portals aligned to identical edge coordinates so players never cross an edge straight into an impassable wall or boulder:

| Edge | Portal Opening (Local Feet) | Trigger Band | Target Chunk | Destination Entry Spawn (Local Feet) |
| --- | --- | --- | --- | --- |
| **North (`N`)** | `x ∈ [52, 68]`, `y = 0` (`16 ft` wide) | `y < 1.5 ft` | `(cx, cy - 1)` | `x = clamp(x, 53.5, 66.5)`, `y = 86.5 ft` |
| **South (`S`)** | `x ∈ [52, 68]`, `y = 90` (`16 ft` wide) | `y > 88.5 ft` | `(cx, cy + 1)` | `x = clamp(x, 53.5, 66.5)`, `y = 3.5 ft` |
| **West (`W`)** | `y ∈ [37, 53]`, `x = 0` (`16 ft` wide) | `x < 1.5 ft` | `(cx - 1, cy)` | `x = 116.5 ft`, `y = clamp(y, 38.5, 51.5)` |
| **East (`E`)** | `y ∈ [37, 53]`, `x = 120` (`16 ft` wide) | `x > 118.5 ft` | `(cx + 1, cy)` | `x = 3.5 ft`, `y = clamp(y, 38.5, 51.5)` |

#### Transition Hysteresis & Safety Rules

- **Edge Clearance Buffer**: Both handcrafted manifests and the procedural generator enforce a `6 ft` obstacle-free apron immediately inside every open portal opening.
- **Anti-Ping-Pong Hysteresis**: Entering a new chunk places the actor `3.5 ft` inside the destination edge (`2.0 ft` beyond the `1.5 ft` trigger band) and sets a `400 ms` portal-reentry guard so residual momentum never oscillates a player back and forth across a seam.
- **Combat & Leash Integrity**: Crossing a chunk border cancels active click-to-move waypoints smoothly, unseats any stale seat reference, preserves current HP, Action Pips, MAP decay, and active conditions, and triggers an immediate AOI resync for the destination chunk.

### 2.3 Core 5-Chunk Illustrated Cross + Infinite Procedural Frontier

```text
                        (0, -2) Procedural Frontier
                                    │
                  (-1, -1)   (0, -1) Whispering     (+1, -1)
                  Frontier ── Pine Trail (North) ── Frontier
                                    │
  (-2, 0) ── (-1, 0) Sunken ── (0, 0) Wayfarer ── (+1, 0) Mossbrook ── (+2, 0)
  Frontier   Watchtower (W)     Tavern (Origin)    Mill & River (E)    Frontier
                                    │
                  (-1, +1)   (0, +1) Crossroads     (+1, +1)
                  Frontier ── & Lantern Gate (S) ── Frontier
                                    │
                        (0, +2) Procedural Frontier
```

| Coord `(cx, cy)` | Chunk ID | Name & Theme | Art Source | Key Features & Encounters |
| :---: | --- | --- | --- | --- |
| `(0, 0)` | `chunk_0_0` / `TAVERN_MAP_ID` | **The Wayfarer Tavern** | Painted `1200 × 900` | Warm tavern hall, L-bar, hearth, 4 oak tables, sittable chairs/stools, back study, 3 windows, 2 doors, Innkeeper Bram, Merchant Lyra, Cat Minka, courtyard scout |
| `(0, -1)` | `chunk_0_-1` | **Whispering Pine Trail** | Painted `1200 × 900` | Sun-dappled northern forest trail, fallen moss log cover, ranger campfire, timber cairn, woodland ambushers |
| `(0, +1)` | `chunk_0_1` | **Crossroads & Lantern Gate** | Painted `1200 × 900` | Cobblestone highway junction, timber toll-archway, lantern posts, merchant cart rest stop, road brigands |
| `(+1, 0)` | `chunk_1_0` | **Mossbrook Mill & River Crossing** | Painted `1200 × 900` | Flowing brook with stone footbridge, wooden waterwheel mill, reed banks, shallow ford difficult terrain, river lurkers |
| `(-1, 0)` | `chunk_-1_0` | **Sunken Watchtower Ruins** | Painted `1200 × 900` | Crumbled stone watchtower walls with broken window slits, ancient standing stones, mossy courtyard, restless skeletons |
| `\|cx\| + \|cy\| > 1` | `chunk_<cx>_<cy>` | **Infinite Procedural Frontier** | Deterministic Canvas Renderer | Seeded via `hash2D(worldSeed, cx, cy)` + `sampleWorldAtUV(...)` biome selection (`temperate_forest`, `plains`, `taiga`, `swamp`, `alpine_peaks`, `desert`, etc.); auto-carves continuous N/S/E/W trails, biome obstacles, campfire lights, and level-scaled encounters (`distanceFromOrigin`) |

### 2.4 Canonical Chunk Manifest Schema

```js
/** @typedef {Object} WorldChunkManifest */
const exampleChunk = {
  id: 'chunk_1_0',
  cx: 1,
  cy: 0,
  name: 'Mossbrook Mill & River Crossing',
  biome: 'temperate_forest',
  procedural: false,
  widthFt: 120,
  heightFt: 90,
  artworkUrl: './assets/maps/chunk_1_0_mossbrook.png', // null for procedural frontier chunks
  ambientProfile: 'outdoor',                            // 'indoor_hybrid' | 'outdoor' | 'cavern'
  indoorZones: [
    // Optional rectangles/polygons that clamp night darkness & block exterior rain
    { id: 'zone-mill-interior', shape: { type: 'rect', x: 74, y: 18, w: 28, h: 24 } },
  ],
  portals: {
    north: { open: true, minFt: 52, maxFt: 68 },
    south: { open: true, minFt: 52, maxFt: 68 },
    west:  { open: true, minFt: 37, maxFt: 53 },
    east:  { open: true, minFt: 37, maxFt: 53 },
  },
  safeSpawn: { x: 16, y: 45 },
  walls: [ /* wall, door, window segments in exact Feet */ ],
  objects: [ /* Per-Object Collision Boxes & Sittable Props (Spec 2) */ ],
  lights: [ /* Dynamic point-light pools (Spec 3) */ ],
  initialTokens: [ /* NPCs, peaceful critters, and hostile creatures */ ],
};
```

### 2.5 Client 3×3 Prefetch & LRU Cache Strategy

1. On entering `(cx, cy)`, the client computes the 9-chunk neighborhood `{(cx + dx, cy + dy) | dx, dy ∈ {-1, 0, 1}}`.
2. Manifests for missing neighbors are requested over WS (`chunk_prefetch`) or synthesized locally via the deterministic frontier generator; painted artwork URLs are decoded asynchronously via `createImageBitmap` / cached `HTMLImageElement`.
3. The client maintains an **LRU cache capped at 16 chunks** (`~69 MB` worst-case RGBA footprint), guaranteeing instant bidirectional backtracking while capping browser memory consumption during long frontier expeditions.

---

## 3. Engineering Specification 2: Per-Object Collision Box & Sittable Prop Schema

To make every tavern table, chair, bar stool, hearth, barrel, tree, and stone ruin feel physically grounded — and inspectable live in `F3` — all map props conform to a single isomorphic schema shared between collision physics (`shared/world/fog-of-war.js`), server seat management (`server/mmo/shard-manager.js`), and the client canvas renderer.

### 3.1 Canonical Per-Object Collision Schema

```ts
export type ObjectCategory =
  | 'seat'
  | 'table'
  | 'counter'
  | 'furniture'
  | 'hearth'
  | 'pillar'
  | 'foliage'
  | 'rock'
  | 'container'
  | 'prop';

export type CollisionShape =
  | { type: 'rect'; x: number; y: number; w: number; h: number; rotationRad?: number }
  | { type: 'circle'; x: number; y: number; r: number }
  | { type: 'capsule'; x1: number; y1: number; x2: number; y2: number; r: number }
  | { type: 'polygon'; points: Array<{ x: number; y: number }> };

export interface WorldObjectCollider {
  id: string;                            // Unique object ID within chunk (e.g., "chair-sw-north")
  label: string;                         // Clean English display label for tooltips & F3 Inspector
  category: ObjectCategory;              // Semantic category for rendering, cover & debug color-coding
  shape: CollisionShape;                 // Exact Euclidean geometry in Feet (1.0 unit = 1.0 ft)
  blocksMovement: boolean;               // Blocks actor circles with smooth tangent wall-sliding
  blocksSight: boolean;                  // Feeds raycast visibility polygon & Fog of War occlusion
  blocksLight?: boolean;                 // Defaults to blocksSight when omitted
  sittable: boolean;                     // True for chairs, bar stools, benches & hearth armchairs
  seatPos: { x: number; y: number } | null;   // Exact seated token center in Feet (null if !sittable)
  seatFacingRad: number | null;          // Canonical facing angle in radians while seated (null if !sittable)
  interactRadiusFt?: number;             // Optional interaction range override (default: 7.5 ft)
  zLayer?: 'floor' | 'y-sort' | 'overhead'; // Depth bucket for 2.5D visual layering (default: 'y-sort')
  coverTier?: 'none' | 'lesser' | 'standard'; // Optional tactical PF2e cover contribution
}
```

### 3.2 Concrete Wayfarer Tavern Prop Examples

```js
// Solid oak table: blocks movement, never blocks sight across tabletop
{
  id: 'obj-table-sw',
  label: 'Southwest Oak Table',
  category: 'table',
  shape: { type: 'circle', x: 29.2, y: 50.8, r: 4.4 },
  blocksMovement: true,
  blocksSight: false,
  sittable: false,
  seatPos: null,
  seatFacingRad: null,
  zLayer: 'y-sort',
  coverTier: 'lesser',
}

// Sittable oak chair tucked on the north side of the Southwest Table (faces south toward table center)
{
  id: 'seat-table-sw-north',
  label: 'Oak Chair (SW Table North)',
  category: 'seat',
  shape: { type: 'circle', x: 29.2, y: 44.6, r: 1.4 },
  blocksMovement: true,
  blocksSight: false,
  sittable: true,
  seatPos: { x: 29.2, y: 44.6 },
  seatFacingRad: Math.PI / 2, // Facing +Y (South) directly toward table center (29.2, 50.8)
  interactRadiusFt: 7.5,
  zLayer: 'y-sort',
}

// Sittable bar stool along the L-shaped bar counter (faces north toward Innkeeper Bram)
{
  id: 'seat-bar-stool-1',
  label: 'Bar Stool (West)',
  category: 'seat',
  shape: { type: 'circle', x: 21.5, y: 31.0, r: 1.3 },
  blocksMovement: true,
  blocksSight: false,
  sittable: true,
  seatPos: { x: 21.5, y: 31.0 },
  seatFacingRad: -Math.PI / 2, // Facing -Y (North) toward bar counter
  interactRadiusFt: 7.5,
  zLayer: 'y-sort',
}
```

### 3.3 Sittable Prop Interaction & Collision Rules

1. **Occupancy Authority**: Each active chunk maintains `seatOccupancy: Map<objectId, entityId>` on the server. Attempting to sit on an occupied chair returns a clean non-blocking hint (`"That seat is currently taken."`).
2. **Sit Trigger**: Clicking a highlighted sittable chair within `7.5 ft` (or pressing `E` while facing/near the closest unoccupied seat) emits `seat_interact { objectId }`. On approval, the server sets `entity.seatedObjectId = objectId`, snaps position to `seatPos`, locks facing to `seatFacingRad`, and broadcasts the updated token posture.
3. **Self-Seat Collision Exemption**: While `entity.seatedObjectId === obj.id`, collision resolution skips `obj` for that specific actor so the seated token rests cleanly on `seatPos` while still preventing other moving tokens from walking through the occupied chair.
4. **Automatic Stand-Up & Safe Unstuck**: Any directional movement input (`WASD`), distant click-to-move, repeat `E` press, or combat attack releases `seatOccupancy`, clears `seatedObjectId`, and steps the token `1.5–2.5 ft` toward the open side of the chair — validated through `resolveBoundaryCollision` / `findSafeUnstuckPosition` so standing up can never wedge a player inside a table or wall.

### 3.4 Interactive `F3` Debug Hitbox & FoW Inspector Color Legend

| Debug Layer | Visual Representation | Default Color | Interactive Inspection Readout |
| --- | --- | --- | --- |
| **Solid Walls** | `2.5 px` bold segments + endpoint dots | Amber `#f59e0b` | `id`, segment endpoints `(x1, y1) → (x2, y2)`, length in `ft` |
| **Doors (Closed / Open)** | Dashed/solid span + lock icon | Crimson `#ef4444` / Emerald `#22c55e` | `id`, `open`, `locked`, midpoint coords |
| **Glass Windows** | Double-line translucent span | Cyan `#06b6d4` | `id`, `blocksMovement: true`, `blocksSight: false` |
| **Object Collision Boxes** | Exact `rect` / `circle` / `capsule` / `polygon` stroke + translucent fill | Orange `#fb923c` (`blocksSight: false`) / Rose `#f43f5e` (`blocksSight: true`) | `id`, `label`, `category`, exact geometry dimensions, `coverTier` |
| **Sittable Props & Vectors** | Ring outline + center dot + facing arrow (`seatFacingRad`) | Violet `#a855f7` (free) / Gold `#facc15` (occupied) | `id`, `seatPos`, `seatFacingRad` (deg), current occupant ID |
| **Visibility Rays & FoW Grid** | Raycast fan from viewer + grid cell state tint (`0`/`1`/`2`) | Sky Blue `#38bdf8` | Ray count, active vision radius, explored cell ratio |
| **Chunk Portal Gates** | Hatched `16 ft` edge bands on N/S/E/W borders | Magenta `#e879f9` | Neighbor `(cx, cy)` target & portal open status |

---

## 4. Engineering Specification 3: Dynamic Day/Night Atmospheric Filter Pipeline

VTTMMORPG delivers atmospheric 24-hour lighting transitions on pure HTML5 Canvas 2D without WebGL shader overhead or frame-rate degradation.

### 4.1 Isomorphic 24-Hour Solar LUT (`shared/world/day-night.js`)

`sampleDayNightState(gameHour, options)` accepts a continuous clock value `gameHour ∈ [0, 24)` and performs smoothstep interpolation across **8 canonical keyframes**:

| Keyframe (`gameHour`) | Phase | Ambient Multiply RGB | Darkness Factor | Lamp Intensity Mult | Visual Mood |
| :---: | --- | :---: | :---: | :---: | --- |
| `0.0` (00:00) | `midnight` | `rgb(24, 34, 68)` | `0.84` | `1.15` | Deep indigo night; lanterns & hearths dominate |
| `4.5` (04:30) | `predawn` | `rgb(42, 48, 86)` | `0.72` | `1.05` | Cool violet twilight before first light |
| `6.0` (06:00) | `dawn` | `rgb(188, 128, 112)` | `0.36` | `0.65` | Rose-amber sunrise rays across courtyard |
| `8.5` (08:30) | `morning` | `rgb(246, 238, 224)` | `0.06` | `0.25` | Crisp warm morning daylight |
| `12.0` (12:00) | `noon` | `rgb(255, 255, 250)` | `0.00` | `0.15` | Full neutral daylight (pass short-circuits near zero cost) |
| `17.5` (17:30) | `golden_hour` | `rgb(248, 186, 116)` | `0.22` | `0.55` | Rich honey-gold late afternoon glow |
| `19.5` (19:30) | `dusk` | `rgb(84, 66, 114)` | `0.60` | `0.95` | Deep purple dusk; tavern hearth warms the main hall |
| `21.5` (21:30) | `night` | `rgb(30, 40, 78)` | `0.80` | `1.12` | Starlit cobalt night; courtyard moonlight active |

#### Returned State Object

```js
{
  hour: 21.5,                      // Normalized [0, 24)
  phase: 'night',                  // Canonical phase key
  ambientRgb: [30, 40, 78],        // Interpolated RGB triplet for multiply pass
  darknessFactor: 0.80,            // 0.0 (noon) -> 0.84 (midnight)
  lampIntensityMultiplier: 1.12,   // Scales hearth, lantern & torch radiance
  shadowAngleRad: 1.92,            // Sun/moon directional shadow angle
  shadowLengthScale: 1.35,         // Dynamic directional shadow stretch
  skyHex: '#1e284e',               // Pre-formatted CSS hex for HUD clock pill
}
```

### 4.2 Multi-Pass Canvas 2D Compositing Pipeline

```mermaid
flowchart TD
    L0["Pass 0: Chunk Base Artwork / Procedural Terrain (1200x900)"]
    L1["Pass 1: Floor Decals, Click Ripples & Ground Telegraphs"]
    L2["Pass 2: Y-Sorted Props, Sittable Furniture, Tokens & Combat VFX"]
    L3A["Offscreen Buffer (Half-Res lightCanvas)<br/>1. Fill with ambientRgb scaled by darknessFactor<br/>2. Indoor zone warmth floor clamp<br/>3. Punch point-light pools via destination-out radial gradients"]
    L3B["Pass 3: Composite lightCanvas onto Main Canvas<br/>globalCompositeOperation = 'multiply'"]
    L3C["Pass 4: Subtle Additive Flame & Moonlight Bloom<br/>globalCompositeOperation = 'lighter' (0.12-0.20 alpha)"]
    L4["Pass 5: 3-State Standard Fog of War<br/>(Unexplored / Explored Dim / Active LoS)"]
    L5["Pass 6: Always-Crisp World UI<br/>(Door/Seat Badges, Nameplates, HP/Pip Arcs, Speech Bubbles, F3 Inspector)"]

    L0 --> L1 --> L2 --> L3A --> L3B --> L3C --> L4 --> L5
```

### 4.3 Indoor/Outdoor Blending, Flicker Determinism & Performance Budget

- **Indoor Warmth Clamp**: For chunks declaring `indoorZones` (such as the Wayfarer Tavern interior), the offscreen buffer blends interior ambient darkness toward a warm hearth-lit floor (`minIndoorLight = 0.42`) so the interior never collapses into unreadable black while the exterior courtyard shifts dramatically from noon sunlight to midnight cobalt.
- **Deterministic Hearth & Lantern Flicker**: Lights with `flicker: true` modulate radius and intensity via a smooth phase-offset dual-sine wave `1 + 0.045 * sin(t * 7.3 + idHash) + 0.025 * sin(t * 17.1 + idHash * 2)` — lively yet completely free of harsh random frame jumps.
- **Noon Fast-Path & `< 1.2 ms` Budget**: When `darknessFactor < 0.02` and no strong interior shadows are required, Pass 3 skips the full-viewport `multiply` blit altogether. During night/dusk, rendering `lightCanvas` at `0.5×` viewport dimensions reduces pixel fill-rate by **75%** while smooth bilinear upscaling naturally softens light-pool falloff edges.
- **Server Clock Sync**: Default world cycle runs at `1 in-game hour = 2 real-world minutes` (full 24-hour day every 48 real minutes), configurable via `config/game.config.json` or live Admin / `F3` time overrides (`Dawn`, `Noon`, `Golden Hour`, `Midnight`, or continuous scrub slider).

---

## 5. Engineering Specification 4: Complete 11-Page Open-Source GitHub Wiki Map

To make VTTMMORPG immediately approachable for players, Game Masters, server operators, and open-source contributors, Wave 4 publishes a cohesive **11-page GitHub Wiki** accompanied by a structured `_Sidebar.md` and `_Footer.md`.

### 5.1 Wiki Page Catalog (11 Content Pages)

| # | Wiki Filename | Page Title | Primary Audience | Key Topics & Source References |
| :-: | --- | --- | --- | --- |
| **01** | `Home.md` | **Welcome to VTTMMORPG** | Everyone | Project vision, feature tour, architecture diagram, live quick links to Roadmap, Quickstart, and Contributing |
| **02** | `Getting-Started.md` | **Getting Started & Self-Hosting** | Players & Hosts | Node.js 22+ setup, `npm install` / `npm start`, `config/game.config.json`, `.env.example`, `/admin` login & security hardening, reverse proxy (Nginx/Caddy) tips |
| **03** | `PF2e-ORC-Rules-Engine.md` | **PF2e-ORC Rules Engine & Strict Rule Coach** | Players & Rules Devs | Isomorphic `shared/pf2e/*`, 4 Degrees of Success, non-stacking typed bonuses, 45+ conditions, `validator.js` zero-overlap rules, ORC License compliance (`ORC_NOTICE.md`) |
| **04** | `Real-Time-Combat-Guide.md` | **20 Hz Real-Time 3-Action Combat** | Players & Combat Devs | Regenerating 3-Action Pips, rolling MAP decay, `RT_SKILLS` reference, ground telegraphs, dodging, flanking, Shield Block reactions, 20 Hz monster AI (`shared/pf2e/realtime-combat.js`) |
| **05** | `Character-Creator-and-Sheet.md` | **Character Creator, Studio Tokens & Sheet** | Players | Step-by-step Level 1–20 builder (16 Ancestries, 30+ Backgrounds, 23 Classes, Feats AST), Live Rule Coach auto-fixes, paper-doll appearance & 3D bezels (`token-renderer.js`), interactive Character Sheet |
| **06** | `World-Chunks-and-Exploration.md` | **World Chunks, Biomes & World Globe** | Players & Worldbuilders | Standardized `120 × 90 ft` chunk lattice, 5 illustrated core biomes, N/S/E/W corridor portals, infinite procedural frontier (`world-chunks.js`), 3×3 prefetching, 5-stage World Globe LODs |
| **07** | `Fog-of-War-Lighting-and-Atmosphere.md` | **Fog of War, Object Collision, Seats & Day/Night** | GMs & Engine Devs | 3-state Fog of War, oblique window viewing angles, per-object collision shapes, sittable chairs/stools (`tavern-map.js`), 24h Day/Night LUT & multi-pass Canvas 2D lighting (`day-night.js`) |
| **08** | `Economy-Trading-and-Crafting.md` | **Economy, P2P Escrow, Auction House & Crafting** | Players & GMs | Integer `cp` currency, Bulk & Encumbrance, Item-Level pricing (0–20), Settlement Levels, dual-lock SHA-256 P2P escrow (`trade-market.js`), OHLC Auction House charts, Earn Income & Crafting |
| **09** | `Modding-Custom-Chunks-and-WorldPacks.md` | **Modding: Custom Chunks & WorldPack Campaigns** | Map Artists & GMs | Creating custom `120 × 90 ft` (`1200 × 900 px`) painted chunks, aligning N/S/E/W portals, authoring `objects`/`lights`, using the in-browser Map Editor & `WorldPack v1` hot-swapper, Asset Style Guide |
| **10** | `AI-Story-Director-and-Server-API.md` | **AI Story-Director Hook, WebSocket Protocol & Admin Tools** | Integrators & Ops | `StoryDirectorHook` async provider contract (Ollama / OpenAI-compatible / scripted), `vttmmorpg.v1` WS message reference, REST API endpoints, `/admin` Dashboard & `F3` Hitbox/FoW Inspector |
| **11** | `Contributing-Testing-and-Release-Gates.md` | **Contributing, Automated Tests & 6-Gate Release Audit** | Contributors | Zero-build ESM workflow, `shared/` isomorphism contract, `npm test` suite catalog, 6-Gate clean export auditor (`npm run export:github`), PR checklist & Roadmap links |

### 5.2 Wiki Navigation Chrome (`_Sidebar.md` & `_Footer.md`)

#### `_Sidebar.md` Structure

```markdown
### VTTMMORPG Wiki
- [[Home]]
- [[Getting Started|Getting-Started]]

### Playing the Game
- [[Real-Time Combat Guide|Real-Time-Combat-Guide]]
- [[Character Creator & Sheet|Character-Creator-and-Sheet]]
- [[PF2e-ORC Rules Engine|PF2e-ORC-Rules-Engine]]
- [[Economy, Trading & Crafting|Economy-Trading-and-Crafting]]

### World & Engine
- [[World Chunks & Exploration|World-Chunks-and-Exploration]]
- [[Fog of War, Lighting & Atmosphere|Fog-of-War-Lighting-and-Atmosphere]]

### Modding & Developers
- [[Custom Chunks & WorldPacks|Modding-Custom-Chunks-and-WorldPacks]]
- [[AI Story-Director & Server API|AI-Story-Director-and-Server-API]]
- [[Contributing, Tests & Release Gates|Contributing-Testing-and-Release-Gates]]
```

#### `_Footer.md` Structure

```markdown
---
**VTTMMORPG** · Open-Source Code ([MIT License](https://github.com/einfachsj/VTTMMORPG/blob/main/LICENSE)) · Tabletop Rules ([ORC License v1.0](https://github.com/einfachsj/VTTMMORPG/blob/main/ORC_NOTICE.md)) · [Product Roadmap](https://github.com/einfachsj/VTTMMORPG/blob/main/docs/ROADMAP.md) · [Report an Issue](https://github.com/einfachsj/VTTMMORPG/issues)
```

---

## 6. Verification & Sign-Off Checklist

Before marking Wave 4 complete and publishing a release tag:

- [ ] **Zero Token Flicker**: Verified across 60-FPS pan/zoom, 20 Hz remote updates, seat transitions, and 50-bot stress scenarios.
- [ ] **Per-Object Collision & Sittable Props**: Every tavern obstacle and seat passes boundary collision, occupancy lock, and safe stand-up unit tests.
- [ ] **`F3` Hitbox & FoW Inspector**: All 7 visual layers toggle cleanly and display exact object metadata on inspect.
- [ ] **Dynamic Day/Night Filter**: 24-hour LUT monotonicity, indoor warmth clamping, and `< 1.2 ms` Canvas 2D compositing verified.
- [ ] **Seamless `120 × 90 ft` Chunk Streaming**: All 5 handcrafted chunks + arbitrary procedural frontier `(cx, cy)` coordinates pass portal alignment, 3×3 prefetch, and N/S/E/W walk-across integration tests.
- [ ] **11-Page Wiki + `_Sidebar.md` + `_Footer.md`**: 100% English, zero broken links, synced cleanly with code contracts.
- [ ] **6-Gate Clean Export Pass**: `npm test` and `npm run export:github` exit `0` with zero ORC violations, zero leaked secrets, and zero forbidden brand strings.

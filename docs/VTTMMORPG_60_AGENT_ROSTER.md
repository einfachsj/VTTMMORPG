# VTTMMORPG — 60-Agent Engineering Roster & Division Architecture

This document defines the **60-Agent Multi-Division Orchestration Architecture** for **VTTMMORPG** (`https://github.com/einfachsj/VTTMMORPG`). The engineering effort is organized into **6 Specialized Divisions × 10 Agents** with strict file ownership, zero overlapping edits, 100% isomorphic `shared/` modules, and automated verification gates.

---

## Division Overview (6 Divisions · 60 Agents)

| Division | Agents | Focus Area | Primary Codebase Scope |
| --- | :---: | --- | --- |
| **Division 1 — Squad A** | `01 – 10` | **Real-Time Tactical Combat** | `shared/pf2e/realtime-combat.js`, `shared/pf2e/combat-engine.js`, `docs/REALTIME_COMBAT_ARCHITECTURE.md`, `tests/` |
| **Division 2 — Squad B** | `11 – 20` | **Core Rules & English Localization** | `shared/pf2e/*`, `shared/protocol/messages.js`, `tests/pf2e-*.test.js` |
| **Division 3 — Squad C** | `21 – 30` | **Smooth Movement, Fog of War & VFX** | `shared/world/*`, `client/js/canvas-engine.js`, `client/js/token-renderer.js`, `tests/world-*.test.js` |
| **Division 4 — Squad D** | `31 – 40` | **Fullscreen UI, Character Creator & UX** | `client/index.html`, `client/css/*`, `client/js/main.js`, `character-creator.js`, `character-sheet.js`, `trade-economy-ui.js`, `map-editor-ui.js`, `debug-hud.js` |
| **Division 5 — Squad E** | `41 – 50` | **20Hz Authoritative Server & MMO Economy** | `server/index.js`, `server/config.js`, `server/mmo/*`, `server/routes/*`, `server/db/*`, `server/auth/*`, `server/ai/*`, `admin/*` |
| **Division 6 — Squad F** | `51 – 60` | **Open-Source GitHub Release, Banner & CI** | `assets/github/banner_vttmmorpg.png`, `README.md`, `GITHUB.md`, `ORC_NOTICE.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `.github/*`, `scripts/export-github.mjs`, `docs/VTTMMORPG_60_AGENT_ROSTER.md` |

---

## Division 1 (Agents 01–10): Real-Time Tactical Combat

Bridges classic 3-action tabletop strategy with fluid, non-blocking real-time MMO action combat.

| Agent # | Role | Primary Deliverable & Responsibility |
| :---: | --- | --- |
| **01** | Real-Time Combat Lead Architect | Master specification (`docs/REALTIME_COMBAT_ARCHITECTURE.md`) & tick-synchronized combat state machine |
| **02** | 3-Action Pip Economy Engineer | Regenerating 3-action pip pool (0.0–3.0 pips), per-action pip costs (1/2/3), `Quickened` / `Slowed` / `Stunned` modifiers |
| **03** | Rolling MAP Decay Engineer | Continuous rolling Multiple Attack Penalty (`-5/-10` standard, `-4/-8` agile, Flurry) with configurable decay timers |
| **04** | Windup & Ground Telegraph Engineer | Server-scheduled windup telegraphs (circle burst, directional cone, line beam, aura emanation) with dodge windows |
| **05** | Hit Detection & Degrees Resolver | Exact-feet range/reach/AoE overlap tests feeding straight into 4 Degrees of Success (`±10`, Nat-20/Nat-1 shifts) |
| **06** | Damage, Crit & IWR Engineer | Critical doubling, `Fatal`/`Deadly` traits, 16 damage types, Immunity/Weakness/Resistance, `Shield Block`, `Persistent Damage` |
| **07** | Autonomous 20Hz Monster AI Lead | Enemy perception, aggro tables, leash radius, tactical flanking, target prioritization, and telegraph pacing |
| **08** | Spellcasting & Focus Runtime Engineer | Real-time cast bars, concentration/sustain ticks, spell slot tracking, cantrip scaling, and counteract checks |
| **09** | Dying, Recovery & Hero Point Engineer | `Unconscious`, `Dying 1–4`, `Wounded`, `Doomed`, recovery checks, stabilization, and Hero Point rerolls |
| **10** | Combat Simulation & Stress QA Engineer | Deterministic seeded RNG harness, Monte Carlo balancing batches, and automated `node:test` combat assertions |

---

## Division 2 (Agents 11–20): Core Rules & 100% English Localization

Guarantees strict mathematical fidelity under the ORC License with zero third-party Product Identity and 100% clean English strings across all core rules.

| Agent # | Role | Primary Deliverable & Responsibility |
| :---: | --- | --- |
| **11** | Core Math & Constants Architect | `shared/pf2e/constants.js` & `math.js`: proficiencies, simple/level DCs, seeded PRNG, dice parser (`rollDice`) |
| **12** | Non-Stacking Modifier Pipeline Engineer | Typed bonus/penalty resolver (`circumstance`, `item`, `status`, `untyped`) with full tooltip breakdown trails |
| **13** | Conditions Catalog Engineer | `shared/pf2e/conditions.js`: 45+ Remaster conditions, implication DAGs, value decay, and active effect summaries |
| **14** | Ancestries & Backgrounds Engineer | `shared/pf2e/ancestries.js` & `backgrounds.js`: 16 ancestries, ancestry/versatile heritages, 30+ backgrounds, boost/flaw rules |
| **15** | Classes Progression Engineer | `shared/pf2e/classes.js`: 23 martial, hybrid, caster, alchemist, and kineticist classes across Levels 1–20 |
| **16** | Feats & Prerequisite AST Engineer | `shared/pf2e/feats.js`: ancestry/class/skill/general/archetype feats, prerequisite AST, 2-feat dedication lock |
| **17** | Skills & Spell Catalog Engineer | `shared/pf2e/skills.js` & `spells.js`: 17 skills, tactical skill actions, and 45+ spells across 4 traditions |
| **18** | Equipment, Runes & Bestiary Engineer | `shared/pf2e/equipment.js` & `bestiary.js`: weapons, armor, shields, potency/striking/resilient runes, bulk, monsters |
| **19** | Strict Rule Coach & Derived Stats Engineer | `shared/pf2e/validator.js` & `character-engine.js`: zero-overlap rule validation, derived stat computation, clean JSON export/import |
| **20** | English Localization & ORC Auditor | 100% English rule descriptions, clean VTTMMORPG preset characters, zero Paizo Reserved Material, zero third-party VTT brands |

---

## Division 3 (Agents 21–30): Smooth Movement, Fog of War & VFX

Delivers fluid 60-FPS tactile gameplay on exact-feet gridless battle maps and seamless transitions to the 1:1 V2 World Globe.

| Agent # | Role | Primary Deliverable & Responsibility |
| :---: | --- | --- |
| **21** | Gridless Exact-Feet Physics Engineer | `shared/world/gridless-geometry.js`: circle-segment collision, smooth wall-sliding, flanking, cover, and reach checks |
| **22** | Client Prediction & Interpolation Engineer | Velocity-smoothed WASD & click-to-move prediction with lag-free server reconciliation |
| **23** | 3-State Fog of War Architect | `shared/world/fog-of-war.js`: crisp separation of Unexplored shroud, Explored memory fog, and Active Line-of-Sight |
| **24** | Window Viewing Angles & Door Engineer | Angular visibility raycasting through window segments, interactive doors, Darkvision, and Low-Light Vision |
| **25** | 1:1 V2 World Globe & LOD Architect | `shared/world/world-generator.js` & `lod-system.js`: deterministic seed globe, equirectangular 2D/3D atlas, 5-stage LOD zoom |
| **26** | Battle Maps & Tavern Scene Architect | `shared/world/battle-maps.js` & `tavern-map.js`: starter tavern and multi-biome battle scenes with verified spawn clearance |
| **27** | 60-FPS Canvas Rendering Pipeline Engineer | `client/js/canvas-engine.js`: multi-layer compositing, frustum culling, camera easing, zoom transitions |
| **28** | Uniform Studio Token Renderer | `client/js/token-renderer.js`: consistent studio backdrop, normal/premium 3D rings, HP/pip arcs, condition badges, speech bubbles |
| **29** | Real-Time Telegraph & Combat VFX Engineer | Animated ground telegraph fills, hit flashes, slash/spell arcs, floating damage & degree-of-success popups |
| **30** | World Geometry & FoW Test Engineer | `tests/world-lod-gridless.test.js` & `tests/tavern-fow-boundaries.test.js`: boundary, window-cone, and unstuck geometry tests |

---

## Division 4 (Agents 31–40): Fullscreen UI, Character Creator & Tabletop UX

Crafts a calm, distraction-free obsidian-gold studio interface with full accessibility and instant rule feedback.

| Agent # | Role | Primary Deliverable & Responsibility |
| :---: | --- | --- |
| **31** | Studio Visual System & CSS Architect | `client/css/theme.css` & `client/index.html`: obsidian-emerald palette, antique-gold accents, responsive fullscreen layout |
| **32** | Start Menu & Session Onboarding Engineer | Calm translucent title menu, character selection, quick-join flow, and modular config-driven branding |
| **33** | Fullscreen Character Creator Architect | `client/js/character-creator.js`: guided step-by-step builder (Ancestry → Background → Class → Boosts → Skills/Spells/Feats) |
| **34** | Live Rule Coach & Token Preview Engineer | Real-time lock indicators, conflict explanations, instant auto-fix hints, and live studio token customization |
| **35** | Interactive Character Sheet Engineer | `client/js/character-sheet.js`: multi-tab sheet with one-click skill/save/strike rolls, MAP buttons, bulk & inventory management |
| **36** | Real-Time Action Bar & Pip HUD Engineer | `client/js/main.js`: regenerating 3-action pip bar, rolling MAP indicator, hotkeys (`1–9`), contextual exploration vs. combat controls |
| **37** | World Chat, Dice Cards & Speech Bubbles | Centered floating token speech bubbles, `/roll` / `/unstuck` commands, interactive degree-of-success roll cards |
| **38** | In-Browser Map & WorldPack Editor UI | `client/js/map-editor-ui.js`: wall/door/window/light placement, custom world image calibration, live `WorldPack` hot-swapping |
| **39** | Economy, Auction House & P2P Trade UI | `client/js/trade-economy-ui.js`: OHLC market charts, dual-lock P2P escrow window, NPC shops, Earn Income & Crafting tabs |
| **40** | `F3` Live Debug & Test Lab Engineer | `client/js/debug-hud.js`: live combat sandbox, Rule Coach torture runner, FoW inspector, economy simulator, bot swarm controls |

---

## Division 5 (Agents 41–50): 20Hz Authoritative Server, Persistence & Economy

Ensures server authority, data integrity, real-time 20Hz responsiveness, and seamless scalability.

| Agent # | Role | Primary Deliverable & Responsibility |
| :---: | --- | --- |
| **41** | Authoritative 20Hz Server Core Architect | `server/index.js`: Express 5 + `ws` server, 20Hz fixed-timestep loop, delta broadcasts, graceful shutdown |
| **42** | Configuration & Feature Flags Engineer | `server/config.js` & `config/game.config.json`: unified `.env` + JSON config loader with safe production defaults |
| **43** | Spatial AOI Sharding & Physics Authority | `server/mmo/shard-manager.js`: `SpatialHashGrid`, O(k) area-of-interest culling, wall collision & anti-speed enforcement, unstuck |
| **44** | SQLite WAL Persistence Architect | `server/db/sqlite-store.js`: zero-dependency `node:sqlite` WAL schema, prepared statements, character/scene/chat/economy/audit tables |
| **45** | REST API & Rule Coach Gate Engineer | `server/routes/api-routes.js`: authoritative `HTTP 422` Rule Coach enforcement, combat/world/economy/admin REST endpoints |
| **46** | Atomic P2P Escrow & Auction House Engineer | `server/mmo/trade-market.js`: integer `cp` ledger, dual-lock SHA-256 offer hashing, anti-dupe escrow commits, OHLC market ticks |
| **47** | Admin Auth, RBAC & Audit Log Engineer | `server/auth/admin-auth.js`: timing-safe password check, HMAC tokens, role hierarchy, password rotation, immutable audit trail |
| **48** | Dedicated `/admin` Web Dashboard Engineer | `admin/index.html` & scripts: live player telemetry, unstuck/teleport, world pack swapper, economy monitor, broadcast announcements |
| **49** | Modular AI Story-Director Hook Engineer | `server/ai/story-director-hook.js`: offline pass-through default, `AbortSignal` timeout wrapper, custom LLM/quest provider contract |
| **50** | Server Integration & Bot Swarm QA Engineer | `tests/server-mmo-integration.test.js`: end-to-end HTTP, WebSocket, 100-bot AOI stress, anti-dupe P2P, and admin API verification |

---

## Division 6 (Agents 51–60): Open-Source GitHub Release, Minimalist Banner & CI

Prepares **VTTMMORPG** as a polished, welcoming, legally audited open-source GitHub repository ready for forks and community PRs.

| Agent # | Role | Primary Deliverable & Responsibility |
| :---: | --- | --- |
| **51** | Brand Identity & Minimalist Banner Artist | `assets/github/banner_vttmmorpg.png` (`1280×720` PNG): obsidian-emerald void, antique-gold compass-lantern emblem, exact `V T T M M O R P G` serif wordmark |
| **52** | Open-Source `README.md` Author | English landing page with banner, badges, feature highlights, 60-second quickstart, architecture map, controls & contributing callout |
| **53** | Self-Hosting & Release Guide Author | `GITHUB.md`: Node 22+, Docker/Compose, Caddy/Nginx WebSocket reverse-proxy guides, config reference, AI Story-Director guide |
| **54** | ORC & Dual-Layer Legal Compliance Author | `ORC_NOTICE.md`: official ORC Section III Required Notice, MIT + ORC separation, font audit, npm license matrix, no-affiliation disclaimer |
| **55** | Contributor Experience Architect | `CONTRIBUTING.md`: fork/branch/PR guide, isomorphic `shared/` rules, tutorials for adding maps/classes/skills/AI providers |
| **56** | Community Governance Maintainer | `CODE_OF_CONDUCT.md`: Contributor Covenant v2.1 tailored for the VTTMMORPG community |
| **57** | Security & Hardening Policy Author | `SECURITY.md`: private vulnerability disclosure policy & mandatory self-hoster hardening checklist (including rotating default `1234` password) |
| **58** | GitHub Templates & Issue Triage Architect | `.github/ISSUE_TEMPLATE/bug_report.md`, `feature_request.md`, and `.github/PULL_REQUEST_TEMPLATE.md` |
| **59** | GitHub Actions CI Engineer | `.github/workflows/ci.yml`: automated Node 22 setup, `npm ci`, full ESM syntax checks, `shared/` isomorphism audit, and `npm test` |
| **60** | 6-Gate Clean Export & Audit Engineer | `scripts/export-github.mjs` & `docs/VTTMMORPG_60_AGENT_ROSTER.md`: clean standalone exporter with 6 mandatory compliance & brand audit gates |

---

## Architectural Invariants Across All 60 Agents

1. **Strict Isomorphism**: Zero Node built-ins or browser globals anywhere inside `shared/`.
2. **Server Authority**: All character legality (`HTTP 422`), movement boundaries, real-time combat hits, loot, and P2P escrow commits are authoritative on the 20Hz server.
3. **100% ORC License & Original IP**: Zero Paizo Reserved Material, zero third-party proprietary fonts, and zero unrelated third-party VTT brand references.
4. **Zero-Build Simplicity**: Standard Node.js 22+ ES Modules from clone to running server in 60 seconds (`npm install && npm start`).

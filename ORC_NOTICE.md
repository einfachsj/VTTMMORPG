# Open RPG Creative (ORC) License Notice — VTTMMORPG

This document provides the complete, binding **ORC License Notice** pursuant to the **Open RPG Creative (ORC) License v1.0** (Azora Law, 2023) alongside the clear dual-layer legal separation between software source code (**MIT License**), open Pathfinder 2E Remaster game mechanics (**ORC Licensed Material**), original creative project assets (**Reserved Material**), and third-party dependencies.

Repository: **`https://github.com/einfachsj/VTTMMORPG`**

---

## 1. Official ORC License Notice (Section III — Required Notice)

> **ORC Notice**
>
> This product is licensed under the **ORC License** located at the Library of Congress at TX 9-307-067 and available online at various locations including [azoralaw.com/orclicense](https://azoralaw.com/orclicense/) and [paizo.com/orclicense](https://paizo.com/orclicense). All warranties are disclaimed as set forth therein.
>
> **Attribution:** This product is original game software and content that incorporates and adapts open game rules mechanics derived from the following ORC-licensed works:
> - **Pathfinder Player Core** © 2023, Paizo Inc.; Authors: Logan Bonner, Jason Bulmahn, Stephen Radney-MacFarland, and Mark Seifter.
> - **Pathfinder GM Core** © 2023, Paizo Inc.; Authors: Logan Bonner, Jason Bulmahn, Stephen Radney-MacFarland, and Mark Seifter.
> - **Pathfinder Monster Core** © 2024, Paizo Inc.; Authors: Logan Bonner, James Case, Jessica Catalan, John Compton, Paris Crenshaw, Adam Daigle, Eleanor Ferron, Leo Glass, Thurston Hillman, James Jacobs, Jason Keeley, Luis Loza, Ron Lundeen, Robert G. McCreary, Tim Nightengale, Stephen Radney-MacFarland, Patrick Renie, Alex Riggs, David N. Ross, Michael Sayre, Mark Seifter, Kendra Leigh Speedling, Jason Tondro, Clark Valentine, and Andrew White.
> - **Pathfinder Player Core 2** © 2024, Paizo Inc.; Authors: Amirali Attar Olyaee, Alexander Augunas, Brian Bauman, Joshua Birdsong, Logan Bonner, Jason Bulmahn, James Case, Jessica Catalan, John Compton, Paris Crenshaw, Jesse Decker, Eleanor Ferron, Fabby Garza Marroquín, Steven Hammond, Sasha Laranoa Harving, Joan Hong, Nicolas Hornyak, Vanessa Hoskins, James Jacobs, Jason Keeley, Dustin Knight, Avi Kool, Lyz Liddell, Nicolas Logue, Luis Loza, Ron Lundeen, Patchen Mortimer, Dennis Muldoon, Stephen Radney-MacFarland, Jessica Redekop, Mikhail Rekun, Alex Riggs, David N. Ross, Michael Sayre, Mark Seifter, Owen K.C. Stephens, Jason Tondro, and Clark Valentine.
> - **VTTMMORPG** © 2026, VTTMMORPG Contributors (`https://github.com/einfachsj/VTTMMORPG`).
>
> **Reserved Material:** All original creative elements of **VTTMMORPG** — including its name, branding, original world settings, regional and tavern lore, original characters and NPCs, visual artwork, banners, battle maps, 2D/3D studio tokens, UI/HUD frames, audio/video assets, and original software architecture — are reserved by the respective authors and are **not** contributed as ORC Licensed Material (source code is separately licensed under the MIT License; see [`LICENSE`](./LICENSE)). Furthermore, **VTTMMORPG strictly excludes** all Reserved Material and Product Identity belonging to Paizo Inc. or any third party.
>
> **Expressly Designated Licensed Material:** The pure, setting-neutral Pathfinder 2E Remaster game mechanics, mathematical formulas, condition modifier definitions, and mechanical rule structures implemented in `shared/pf2e/` (excluding project-specific software code, branding, and original VTTMMORPG names/lore) are expressly designated as **ORC Licensed Material** to the extent required by the ORC License.

---

## 2. Dual-Layer License Architecture

| Scope | File Paths | Governing License | Status |
| --- | --- | --- | --- |
| **Software Source Code & VTT Engine** | `server/`, `client/js/`, `client/css/`, `admin/`, `shared/protocol/`, `shared/world/`, `scripts/`, `tests/` | **MIT License** ([`LICENSE`](./LICENSE)) | Open Source (free to use, fork, modify & self-host) |
| **Tabletop Rules Mechanics** | `shared/pf2e/*.js` (pure game rules, formulas, condition logic) | **ORC License v1.0** (mechanics) + **MIT License** (JS implementation) | 100% ORC-compliant |
| **Original Creative & Visual Assets** | `assets/github/banner_vttmmorpg.png`, `client/assets/maps/`, `client/assets/tokens/`, `client/assets/frames/`, `client/assets/bg/`, original world lore | **Original Project Material** (VTTMMORPG Reserved Material) | 100% original, free of third-party IP |
| **Open-Source Typography Stack** | `config/game.config.json` (`branding.fallbackFontStack`) & CSS | **SIL Open Font License 1.1 (OFL-1.1)** / standard system fonts | Active default in public repository |

---

## 3. Clear Separation: Licensed Material vs. Reserved Material

### 3.1 ORC Licensed Material (Open Tabletop Mechanics)

Only the following abstract, setting-neutral game mechanics derived from *Pathfinder Player Core*, *Pathfinder Player Core 2*, *Pathfinder GM Core*, and *Pathfinder Monster Core* (Remaster) are digitally modeled under the **ORC License** in `shared/pf2e/`:

- **4 Degrees of Success & Core Math** (`shared/pf2e/math.js`, `shared/pf2e/constants.js`):
  - `Critical Success`, `Success`, `Failure`, and `Critical Failure` using exact `±10` critical thresholds and Natural-20 / Natural-1 degree shifts.
  - Attribute modifiers, Proficiency Ranks (`Untrained`, `Trained`, `Expert`, `Master`, `Legendary`), level-based DCs, and simple DCs.
- **Non-Stacking Modifier Pipeline** (`shared/pf2e/math.js`):
  - Typed bonuses and penalties (`circumstance`, `item`, `status`) that do not stack with matching types, alongside stackable `untyped` penalties.
- **3-Action Economy & Real-Time Tactical Combat** (`shared/pf2e/combat-engine.js`, `shared/pf2e/realtime-combat.js`):
  - 3-action economy and regenerating 3-action pip adaptation, Multiple Attack Penalty (Standard `-5 / -10`, Agile `-4 / -8`, Flurry reductions) with rolling decay.
  - Core actions and reactions (`Strike`, `Stride`, `Step`, `Raise a Shield`, `Shield Block`, `Cast a Spell`, `Sustain`, `Delay`, `Ready`), initiative, critical hits, weapon traits (`Fatal`, `Deadly`, `Agile`, `Finesse`, `Reach`, etc.), damage types, resistances, weaknesses, immunities, `Persistent Damage`, `Dying` / `Wounded` / `Doomed`, and `Hero Points`.
- **Conditions** (`shared/pf2e/conditions.js`):
  - 45+ open Remaster conditions and their purely mechanical modifiers (`Off-Guard`, `Frightened`, `Clumsy`, `Enfeebled`, `Drained`, `Stupefied`, `Slowed`, `Quickened`, `Stunned`, `Prone`, `Grabbed`, `Restrained`, `Sickened`, `Dazzled`, `Concealed`, `Hidden`, `Undetected`, `Unconscious`, `Dying`, `Wounded`, `Doomed`, `Persistent Damage`, and more).
- **Character, Class, Skill, Feat & Spell Mechanical Frameworks** (`shared/pf2e/ancestries.js`, `backgrounds.js`, `classes.js`, `feats.js`, `skills.js`, `spells.js`, `character-engine.js`, `validator.js`):
  - Pure mechanical frameworks for Ancestries, Heritages, Backgrounds, 23 Remaster class archetypes (Level 1–20 progressions, key attributes, saves, proficiencies), Feats with prerequisite AST validation and 2-feat dedication locks, 17 Skills and Skill Actions, and Spellcasting across all 4 traditions (`Arcane`, `Divine`, `Occult`, `Primal`), ranks, saves, and heightening.
- **Equipment, Runes, Bulk & Economy** (`shared/pf2e/equipment.js`, `shared/pf2e/economy-engine.js`):
  - Weapon/armor statistics, fundamental and property rune math, Bulk rules (`L`, `1`, Encumbered/Max Bulk), integer copper-piece currency (`cp` / `sp` / `gp` / `pp`), item-level pricing (Levels 0–20), Settlement Levels, `Earn Income`, and Remaster `Crafting`.
- **Generic Creatures & Hazards** (`shared/pf2e/bestiary.js`):
  - Generic fantasy adversaries and hazards using open stat-block math and encounter budgets.
- **Tactical Exact-Feet Geometry** (`shared/world/gridless-geometry.js`, `shared/world/fog-of-war.js`):
  - Exact-feet (`1 unit = 1 ft`) distances, reach, flanking, cover, line of sight, angular window viewing cones, and area templates (`Burst`, `Emanation`, `Cone`, `Line`).

### 3.2 Reserved Material — Zero Tolerance for Third-Party Product Identity

In strict compliance with ORC License Section I.d ("Reserved Material"), **VTTMMORPG** maintains a **zero-tolerance policy** against including third-party Product Identity. This repository explicitly contains **NONE** of the following:

- **NO proprietary campaign setting lore**: Complete exclusion of official Paizo campaign worlds, nations, cities, timelines, organizations, deities, pantheons, or proprietary setting languages.
- **NO Paizo iconic characters**: Complete exclusion of official Paizo iconic hero names, biographies, appearances, or character presets. Every preset hero, NPC, and test entity uses original VTTMMORPG names.
- **NO third-party artwork, maps, tokens, icons, or PDFs**: Zero illustrations, battle maps, logos, trade dress, fonts, PDF extracts, or verbatim flavor text from Paizo publications.
- **NO commercial adventure paths or modules**: Zero content copied from commercial adventures or setting sourcebooks.

### 3.3 Original VTTMMORPG Material

All non-mechanical creative elements are original productions created specifically for **VTTMMORPG**:
- The **VTTMMORPG** name, visual branding, minimalist compass-lantern banner (`assets/github/banner_vttmmorpg.png`), world globe albedo map (`client/assets/maps/world_globe_albedo.png`), gridless battle maps, uniform studio tokens, 3D token frames, original character presets, NPCs, and documentation.
- All original JavaScript, HTML, CSS, and SQL schema source code (licensed under MIT — see [`LICENSE`](./LICENSE)).

---

## 4. Font & Typography Compliance Audit

Public releases of **VTTMMORPG** distribute **zero proprietary or non-redistributable font binaries**:

- **Public Typography Default**: Uses the license-free fallback stack `'Cinzel', 'Palatino Linotype', Georgia, serif` configured in `config/game.config.json` (`branding.fallbackFontStack`). Self-hosters may optionally supply their own locally licensed or SIL OFL-1.1 fonts.
- **Automated Export Guard**: Any proprietary local development font (such as `Kunstraub.ttf`, a commercial display typeface restricted to personal local development) is **automatically stripped** along with its `@font-face` rules by `npm run export:github`, and the audit scanner fails the release build if any proprietary font artifact remains.

---

## 5. Third-Party Runtime Dependencies (`package.json`)

All runtime dependencies use permissive, MIT-compatible open-source licenses:

| Package | License | Role |
| --- | --- | --- |
| `express` | MIT | HTTP server & REST/Admin API routing |
| `ws` | MIT | Real-time 20Hz WebSocket synchronization |
| `cookie-parser` | MIT | Session cookie parsing |
| `dotenv` | BSD-2-Clause | `.env` configuration loader |
| Node.js Standard Library (`node:sqlite`, `node:test`, `node:http`, `node:crypto`, `node:fs`) | MIT (Node.js) | SQLite WAL persistence, test runner & runtime core |

---

## 6. No Affiliation Disclaimer

**VTTMMORPG** is an independent, community-driven open-source software project. It is **not affiliated with, endorsed by, sponsored by, or authorized by Paizo Inc.** *Pathfinder* is a registered trademark of Paizo Inc. and is used in this notice solely in a nominative capacity to identify open rule mechanics compatibility under the Open RPG Creative (ORC) License.

---

## 7. Automated Compliance Verification

Before every release, compliance is verified automatically:

```bash
# 1. Run full rules, validator, world, and server test suites
npm test

# 2. Build and audit the clean GitHub release in dist/github-release/
npm run export:github
```

See [`GITHUB.md`](./GITHUB.md) for the full 6-gate audit pipeline and self-hosting guide.

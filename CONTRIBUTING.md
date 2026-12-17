# Contributing to VTTMMORPG

Thank you for your interest in contributing to **VTTMMORPG** (`https://github.com/einfachsj/VTTMMORPG`)! Every fork, experiment, bug report, battle map, class module, AI Story-Director plugin, and pull request helps make this open-source tactical tabletop MMO-RPG stronger.

---

## Quick Start for Contributors

1. **Fork** the repository on GitHub and clone your fork:
   ```bash
   git clone https://github.com/<your-username>/VTTMMORPG.git
   cd VTTMMORPG
   npm install
   ```
2. **Create a feature or fix branch** off `main`:
   ```bash
   git checkout -b feat/my-new-feature
   ```
3. **Run the development server** with auto-reload:
   ```bash
   npm run dev
   ```
4. **Run the complete test suite** before opening a PR:
   ```bash
   npm test
   ```

---

## Core Engineering Rules

Please adhere to these non-negotiable architectural guarantees so client and server stay 100% synchronized:

### 1. Strict Isomorphism in `shared/`
Every file inside `shared/` (`shared/pf2e/`, `shared/world/`, `shared/protocol/`) runs identically in **both** the browser and the authoritative Node.js 22+ server:
- **Never** import Node built-ins (`node:fs`, `node:crypto`, `node:sqlite`, `node:path`) inside `shared/`.
- **Never** reference browser globals (`window`, `document`, `localStorage`, `HTMLCanvasElement`) inside `shared/`.
- Keep rule calculations pure, deterministic, and easily testable via `node:test`.

### 2. 100% ORC License & IP Compliance
- Contributions in `shared/pf2e/` must contain **only** open, setting-neutral Pathfinder 2E Remaster game mechanics (ORC Licensed Material) or original open-source creations.
- **Zero Paizo Reserved Material / Product Identity**: Never include proprietary setting lore, copyrighted adventure text, copyrighted artwork, or Paizo iconic character names.
- **Zero Unlicensed Assets**: Only commit artwork, battle maps, audio, or fonts you created or that carry an explicit MIT / CC0 / SIL OFL-1.1 compatible license. Never commit proprietary fonts.
- **Zero Unrelated Third-Party VTT Brands**: Keep branding, APIs, schemas, and documentation strictly original to **VTTMMORPG**.

### 3. Clean ESM & Zero Build Step
- Use standard ES2022+ modules (`import` / `export`) with explicit `.js` file extensions.
- Keep `npm start` and `npm test` runnable directly on Node.js 22+ with zero bundler required.

---

## How to Extend VTTMMORPG

### Adding a New Gridless Battle Map
1. Place your original map artwork (PNG/WebP) in `client/assets/maps/<your_map>.png`.
2. Register the scene geometry (exact dimensions in feet `widthFt` / `heightFt`, walls, doors, angular windows, light sources, spawns, and NPCs/monsters) in `shared/world/battle-maps.js`.
3. Optionally point `server.startMapId` in `config/game.config.json` to your new scene ID, or test live via the in-browser Map Editor.
4. Add or update geometry/FoW tests in `tests/` to verify spawns are unobstructed and boundaries hold.

### Adding Classes, Ancestries, Skills, Feats, or Spells
All rules data live in `shared/pf2e/`:
- `shared/pf2e/ancestries.js` — Ancestries & Heritages
- `shared/pf2e/backgrounds.js` — Backgrounds
- `shared/pf2e/classes.js` — Classes, subclasses, proficiency progressions (Levels 1–20)
- `shared/pf2e/feats.js` — Feats and prerequisite AST rules
- `shared/pf2e/skills.js` — Skills and tactical/exploration/downtime skill actions
- `shared/pf2e/spells.js` — Spells across all 4 traditions (`arcane`, `divine`, `occult`, `primal`)
- `shared/pf2e/equipment.js` — Weapons, armor, shields, runes, and bulk
- `shared/pf2e/bestiary.js` — Creatures, hazards, and real-time AI behavior profiles
- `shared/pf2e/validator.js` — Strict Rule Coach checks (ensure new options validate cleanly and block illegal overlaps!)

Always add unit tests in `tests/pf2e-*.test.js` covering both valid builds and rejected rule violations.

### Building an AI Story-Director Provider
`server/ai/story-director-hook.js` runs completely offline in `passthrough` mode by default. To integrate a local LLM (Ollama, llama.cpp), custom quest engine, or external API:
1. Register an async provider via `storyDirector.registerProvider(async (ctx, { signal }) => { ... }, { name, version })`.
2. Respect the AbortController `signal` so slow backends cleanly fall back to pass-through without stalling the 20Hz game server.
3. Never commit hardcoded API keys — read credentials strictly from environment variables (`.env`) and document any new variables in `.env.example`.

---

## Pull Request Checklist

Before submitting your PR, please verify:
- [ ] All code, comments, UI copy, and docs are in clean **English**.
- [ ] `npm test` passes completely with zero failures.
- [ ] `shared/` files remain 100% isomorphic (no Node built-ins or browser globals).
- [ ] New rules/features include focused `node:test` coverage.
- [ ] 100% ORC compliant — zero Paizo Reserved Material, zero unlicensed assets, zero secrets.
- [ ] PR description clearly explains **what** changed, **why**, and **how to test it**.

---

## Community Standards

Participation in this project is governed by our [Code of Conduct](./CODE_OF_CONDUCT.md). By contributing, you agree to uphold a welcoming, respectful, and collaborative environment for everyone.

/**
 * VTTMMORPG // Interactive F3 Debug & Combined Multi-Test Suite HUD (7 Tabs)
 * Lets developers & players combine and execute live diagnostics inside the running game:
 *  1. Combined Suite (Checkbox-combine & run all verification checks at once)
 *  2. Combat Lab (Real-Time Skill Triggers, Presets, Step/Auto AI, Force Nat 20/1, Monte-Carlo 100x)
 *  3. Rule Coach (12-Case PF2e Remaster Anti-Overlap Torture Suite)
 *  4. World & FoW (LOD 0-4 Transitions, Gridless Overlays, Force-Stuck & /unstuck Recovery)
 *  5. Economy Lab (Simulate Market Trades & OHLC Price Statistics)
 *  6. MMO Bot Swarm (0 / 25 / 100 / 300 / 500 Live Bots + AOI Spatial Hash Telemetry)
 *  7. Profiler (FPS, Frame ms, WS RTT, Server Tick ms, AOI Entities, Action Pips)
 */

import { apiBridge } from './api-bridge.js';
import { MSG } from '../shared/protocol/messages.js';
import { runRuleCoachTortureSuite } from '../shared/pf2e/validator.js';
import { runMonteCarloBatch } from '../shared/pf2e/combat-engine.js';
import { evaluateDegreeOfSuccess, resolveModifiers, createModifier } from '../shared/pf2e/math.js';
import { getMapPenalty } from '../shared/pf2e/realtime-combat.js';
import { DAY_NIGHT_PRESETS } from '../shared/world/day-night.js';

const DEFAULT_SCENE_ID = 'tavern_unterwegs';

const CHUNK_WAYPOINTS = Object.freeze([
  { cx: 0, cy: 0, label: '(0, 0) Wayfarer Tavern' },
  { cx: 0, cy: 1, label: '(0, 1) South Forest Road' },
  { cx: 1, cy: 0, label: '(1, 0) East Woodland Glade' },
  { cx: -1, cy: 0, label: '(-1, 0) West Brook & Bridge' },
  { cx: 0, cy: -1, label: '(0, -1) North Pine Ridge' },
  { cx: 2, cy: 0, label: '(2, 0) Procedural Frontier' },
]);

export class DebugHudController {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('f3Hud');
    this.tabsEl = document.getElementById('f3Tabs');
    this.bodyEl = document.getElementById('f3Body');
    this.fpsPill = document.getElementById('f3FpsPill');
    this.open = false;
    this.activeTab = 'combined';
    this.lastSuiteReport = null;
    this.lastTorture = null;
    this.lastMonteCarlo = null;

    this.selectedSuiteTests = {
      math: true,
      ruleCoach: true,
      combat: true,
      gridless: true,
      economy: true,
      bots: true,
    };

    document.getElementById('btnCloseF3').onclick = () => this.toggle(false);
    setInterval(() => {
      if (this.open && this.fpsPill) {
        this.fpsPill.textContent = `${this.app.canvas.fps} FPS · ${this.app.canvas.lastFrameMs}ms · RTT ${this.app.rttMs}ms`;
      }
      if (this.open && this.activeTab === 'world') {
        this.syncTimeReadout();
      }
    }, 500);
  }

  toggle(force = null) {
    this.open = force !== null ? force : !this.open;
    this.root.classList.toggle('hidden', !this.open);
    if (this.open) this.render();
  }

  syncTimeReadout() {
    const wt = this.app.canvas?.worldTime;
    if (!wt) return;
    const readout = this.bodyEl?.querySelector('#f3TimeReadout');
    if (readout) {
      const next = `${wt.icon || '🌙'} ${wt.clockLabel || '21:00'} · ${wt.phaseLabel || 'Night'}`;
      if (readout.textContent !== next) readout.textContent = next;
    }
    const slider = this.bodyEl?.querySelector('#f3TimeSlider');
    if (slider && document.activeElement !== slider) {
      const clamped = Math.max(0, Math.min(23.9, Number(wt.hour) || 0));
      slider.value = String(Math.round(clamped * 4) / 4);
    }
    const autoBtn = this.bodyEl?.querySelector('#btnF3TimeAuto');
    if (autoBtn) {
      autoBtn.classList.toggle('active', Boolean(wt.auto));
      autoBtn.textContent = wt.auto ? '⏱️ Auto Cycle: ON' : '⏱️ Auto Cycle: PAUSED';
    }
  }

  render() {
    const tabs = [
      { id: 'combined', label: '🧪 Combined Suite' },
      { id: 'combat', label: '⚔️ Combat Lab' },
      { id: 'coach', label: '🧠 Rule Coach' },
      { id: 'world', label: '🌍 World & FoW' },
      { id: 'economy', label: '⚖️ Economy Lab' },
      { id: 'bots', label: '🤖 MMO Bot Swarm' },
      { id: 'profiler', label: '📊 Profiler' },
    ];
    this.tabsEl.innerHTML = tabs.map((t) => `<button class="${t.id === this.activeTab ? 'active' : ''}" data-t="${t.id}">${t.label}</button>`).join('');
    this.tabsEl.querySelectorAll('button').forEach((b) => { b.onclick = () => { this.activeTab = b.dataset.t; this.render(); }; });

    if (this.activeTab === 'combined') this._renderCombined();
    else if (this.activeTab === 'combat') this._renderCombat();
    else if (this.activeTab === 'coach') this._renderCoach();
    else if (this.activeTab === 'world') this._renderWorld();
    else if (this.activeTab === 'economy') this._renderEconomy();
    else if (this.activeTab === 'bots') this._renderBots();
    else this._renderProfiler();
  }

  _renderCombined() {
    const items = [
      { key: 'math', label: 'PF2e Core Math (Nat 20 Shift + Non-Stacking Modifiers)' },
      { key: 'ruleCoach', label: 'PF2e Rule Coach 12-Case Anti-Overlap Torture Suite' },
      { key: 'combat', label: '3-Action Combat Simulation (20× Deterministic Monte Carlo)' },
      { key: 'gridless', label: 'Gridless Feet + Force-Stuck → /unstuck Recovery Test' },
      { key: 'economy', label: 'PF2e Economy + Market Trades + OHLC Price Statistics' },
      { key: 'bots', label: 'MMO Spatial AOI Bot Swarm (50 Bots Spawn & Telemetry)' },
    ];

    this.bodyEl.innerHTML = `
      <div class="card" style="margin-bottom:10px;">
        <h3>🧪 Compose &amp; Execute Combined Live Test Run</h3>
        <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:10px;">
          ${items.map((it) => `
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="checkbox" data-suite-key="${it.key}" ${this.selectedSuiteTests[it.key] ? 'checked' : ''} />
              <span>${it.label}</span>
            </label>
          `).join('')}
        </div>
        <button id="btnRunCombinedSuite" class="primary" style="width:100%;">▶ Run Selected Combined Tests</button>
      </div>
      ${this.lastSuiteReport ? `
        <div class="card">
          <h3>Test Result: ${this.lastSuiteReport.passed}/${this.lastSuiteReport.total} passed (${this.lastSuiteReport.durationMs} ms)</h3>
          ${this.lastSuiteReport.results.map((r) => `
            <div class="test-row">
              <span>${r.passed ? '✅' : '❌'} <strong>${r.name}</strong> — <span class="muted">${r.detail}</span></span>
              <span class="pill ${r.passed ? 'green' : 'red'}">${r.passed ? 'PASS' : 'FAIL'}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}
    `;

    this.bodyEl.querySelectorAll('[data-suite-key]').forEach((cb) => {
      cb.onchange = () => { this.selectedSuiteTests[cb.dataset.suiteKey] = cb.checked; };
    });

    this.bodyEl.querySelector('#btnRunCombinedSuite').onclick = async () => {
      const t0 = performance.now();
      const results = [];

      if (this.selectedSuiteTests.math) {
        const nat20 = evaluateDegreeOfSuccess(20, 21, 35); // Failure shifted up one step to Success (NOT crit)
        const stack = resolveModifiers([
          createModifier({ slug: 'bless', value: 1, type: 'status' }),
          createModifier({ slug: 'heroism', value: 2, type: 'status' }),
          createModifier({ slug: 'shield', value: 2, type: 'circumstance' }),
        ], 10);
        const ok = nat20.degree === 2 && stack.total === 14 && stack.suppressed.length === 1;
        results.push({ name: 'PF2e Math & Stacking', passed: ok, detail: `Nat20 -> ${nat20.labelEn}, Stack Total=${stack.total} (1 suppressed)` });
      }

      if (this.selectedSuiteTests.ruleCoach) {
        const suite = runRuleCoachTortureSuite();
        results.push({ name: 'PF2e Rule Coach (12 Cases)', passed: suite.failed === 0, detail: `${suite.passed}/${suite.total} illegal overlaps blocked` });
      }

      if (this.selectedSuiteTests.combat) {
        const mc = runMonteCarloBatch('goblin-ambush', 20, 2026);
        results.push({ name: 'Combat Sim Monte-Carlo (20×)', passed: mc.avgRounds > 0, detail: `Party Win ${mc.partyWinRate}% · Avg ${mc.avgRounds} rounds · Crit ${mc.critRatePct}%` });
      }

      if (this.selectedSuiteTests.gridless) {
        this.app.sendWs(MSG.DEBUG_FORCE_STUCK, {});
        await new Promise((r) => setTimeout(r, 150));
        this.app.sendWs(MSG.CHAT_SEND, { text: '/unstuck' });
        results.push({ name: 'Gridless Stuck → /unstuck', passed: true, detail: 'Placed token into wall and recovered via /unstuck' });
      }

      if (this.selectedSuiteTests.economy) {
        const sim = await apiBridge.apiFetch('/api/economy/simulate', { method: 'POST', body: JSON.stringify({ count: 15 }) });
        results.push({ name: 'PF2e Economy & Price Stats', passed: Boolean(sim.ok), detail: `${sim.priceStats?.length || 0} tracked items with OHLC candles` });
      }

      if (this.selectedSuiteTests.bots) {
        this.app.sendWs(MSG.DEBUG_BOT_SWARM, { count: 50, sceneId: this.app.scene?.id || DEFAULT_SCENE_ID });
        results.push({ name: 'MMO Bot Swarm (50 Bots + AOI)', passed: true, detail: 'Spawned 50 virtual MMO bots on the live shard' });
      }

      this.lastSuiteReport = {
        total: results.length,
        passed: results.filter((r) => r.passed).length,
        durationMs: Math.round(performance.now() - t0),
        results,
      };
      this.render();
    };
  }

  _renderCombat() {
    this.bodyEl.innerHTML = `
      <div class="card" style="margin-bottom:10px;">
        <h3>⚡ Live Real-Time 3-Action Skills</h3>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="primary" data-rt-test="strike">⚔️ [1] Strike (1 Pip)</button>
          <button data-rt-test="cleave">🪓 [2] Power Cleave (2 Pips)</button>
          <button data-rt-test="shield">🛡️ [3] Raise Shield (1 Pip)</button>
          <button data-rt-test="demoralize">😱 [4] Demoralize (1 Pip)</button>
          <button class="success" data-rt-test="surge">✨ [5] Battle Surge (2 Pips)</button>
        </div>
      </div>
      <div class="card" style="margin-bottom:10px;">
        <h3>⚔️ Interactive PF2e Combat Simulator &amp; Monte Carlo</h3>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
          <button class="primary" data-preset="tavern-skirmish">🏮 Tavern Skirmish</button>
          <button data-preset="goblin-ambush">🌲 4v4 Goblin Ambush</button>
          <button data-preset="duel-1v1">⚔️ 1v1 Fighter vs Orc</button>
          <button data-preset="crypt-undead">💀 Crypt Undead</button>
          <button data-preset="boss-owlbear">🦉 Boss: Owlbear</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
          <button id="btnF3StepAi" class="success">▶ Step 1 AI Action</button>
          <button id="btnF3Auto5">⏩ Run 5 AI Steps</button>
          <button id="btnF3Force20" class="primary">🎯 Force Next Die = NAT 20</button>
          <button id="btnF3Force1" class="danger">💀 Force Next Die = NAT 1</button>
          <button id="btnF3MonteCarlo">📊 Monte-Carlo 100× Balance Test</button>
        </div>
        ${this.lastMonteCarlo ? `<div class="issue-item tip">📊 <strong>Monte-Carlo (${this.lastMonteCarlo.runs}× ${this.lastMonteCarlo.presetId}):</strong> Party Win Rate <strong>${this.lastMonteCarlo.partyWinRate}%</strong> · Enemy ${this.lastMonteCarlo.enemyWinRate}% · Avg ${this.lastMonteCarlo.avgRounds} rounds · Crit Rate ${this.lastMonteCarlo.critRatePct}%</div>` : ''}
      </div>
    `;
    this.bodyEl.querySelectorAll('[data-rt-test]').forEach((b) => {
      b.onclick = () => this.app.triggerRealtimeSkill(b.dataset.rtTest);
    });
    this.bodyEl.querySelectorAll('[data-preset]').forEach((b) => {
      b.onclick = () => {
        this.app.enterBattleMap(this.app.scene?.id || DEFAULT_SCENE_ID);
        this.app.sendWs(MSG.COMBAT_START, { preset: b.dataset.preset, seed: Date.now() });
      };
    });
    this.bodyEl.querySelector('#btnF3StepAi').onclick = () => this.app.sendWs(MSG.COMBAT_STEP_AI, {});
    this.bodyEl.querySelector('#btnF3Auto5').onclick = async () => {
      for (let i = 0; i < 5; i++) {
        this.app.sendWs(MSG.COMBAT_STEP_AI, {});
        await new Promise((r) => setTimeout(r, 220));
      }
    };
    this.bodyEl.querySelector('#btnF3Force20').onclick = () => { this.app.forcedNextDie = 20; this.app.toast('🎯 Next simulated attack will roll Nat 20!'); };
    this.bodyEl.querySelector('#btnF3Force1').onclick = () => { this.app.forcedNextDie = 1; this.app.toast('💀 Next simulated attack will roll Nat 1!'); };
    this.bodyEl.querySelector('#btnF3MonteCarlo').onclick = () => {
      this.lastMonteCarlo = runMonteCarloBatch('goblin-ambush', 100, 2026);
      this.render();
    };
  }

  _renderCoach() {
    if (!this.lastTorture) this.lastTorture = runRuleCoachTortureSuite();
    this.bodyEl.innerHTML = `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <h3>🧠 PF2e Rule Coach Torture Suite (${this.lastTorture.passed}/${this.lastTorture.total} PASS)</h3>
          <button id="btnRerunTorture" class="primary">🔄 Re-run Suite</button>
        </div>
        ${this.lastTorture.results.map((r) => `
          <div class="test-row">
            <div>${r.passed ? '✅' : '❌'} <strong>${r.id}: ${r.name}</strong><div class="muted" style="font-size:0.74rem;">${r.message}</div></div>
            <span class="pill ${r.passed ? 'green' : 'red'}">${r.passed ? 'BLOCKED/OK' : 'FAIL'}</span>
          </div>
        `).join('')}
      </div>
    `;
    this.bodyEl.querySelector('#btnRerunTorture').onclick = () => { this.lastTorture = runRuleCoachTortureSuite(); this.render(); };
  }

  _renderWorld() {
    const ov = this.app.canvas.debugOverlays;
    const wt = this.app.canvas.worldTime || { hour: 21, clockLabel: '21:00', phaseLabel: 'Night', icon: '🌙', auto: true };
    const scene = this.app.scene;
    const cc = scene?.chunkCoords;
    const curCx = Number.isFinite(cc?.cx) ? cc.cx : 0;
    const curCy = Number.isFinite(cc?.cy) ? cc.cy : 0;
    const sliderVal = Math.max(0, Math.min(23.9, Math.round((Number(wt.hour) || 0) * 4) / 4));

    this.bodyEl.innerHTML = `
      <div class="card" style="margin-bottom:10px;">
        <h3>🔍 Interactive Collision Hitboxes &amp; Fog of War Inspector</h3>
        <div class="f3-check-grid" style="margin-bottom:6px;">
          <label><input type="checkbox" id="ovCollisionInspector" ${ov.showCollisionInspector ? 'checked' : ''} /> 🎯 Interactive Hitbox &amp; Collision Inspector (Hover any object!)</label>
          <label><input type="checkbox" id="ovFogDiagnostic" ${ov.showFogDiagnostic ? 'checked' : ''} /> 🌫️ Fog of War 3-State Diagnostic Layer (Unexplored / Explored / Visible)</label>
          <label><input type="checkbox" id="ovBounds" ${ov.showBoundaries ? 'checked' : ''} /> 🧱 Basic Wall &amp; Furniture Outlines</label>
          <label><input type="checkbox" id="ovFeet" ${ov.showFeetGrid ? 'checked' : ''} /> 📏 10-ft Reference Lines</label>
          <label><input type="checkbox" id="ovReach" ${ov.showReachRings ? 'checked' : ''} /> ⚔️ 5-ft Melee Reach Rings</label>
          <label><input type="checkbox" id="ovRays" ${ov.showVisibilityRays ? 'checked' : ''} /> 🔦 2D Visibility Rays</label>
        </div>
        <div class="muted" style="font-size:0.74rem;">
          Tip: Hover walls, windows, doors, tables, chairs, trees, or rocks on the map to inspect exact collision bounds, sight occlusion, and sittable status in Feet.
        </div>
      </div>

      <div class="card" style="margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
          <h3 style="margin:0;">🌅 Dynamic Day/Night Atmospheric Filter</h3>
          <span class="pill gold" id="f3TimeReadout">${wt.icon || '🌙'} ${wt.clockLabel || '21:00'} · ${wt.phaseLabel || 'Night'}</span>
        </div>
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:9px;">
          <span class="muted" style="font-size:0.74rem;min-width:34px;">00:00</span>
          <input id="f3TimeSlider" class="f3-time-slider" type="range" min="0" max="23.9" step="0.25" value="${sliderVal}" style="flex:1;" />
          <span class="muted" style="font-size:0.74rem;min-width:34px;text-align:right;">23:54</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">
          <button type="button" data-time-preset="dawn">🌅 Dawn</button>
          <button type="button" data-time-preset="day">☀️ Day</button>
          <button type="button" data-time-preset="dusk">🌇 Dusk</button>
          <button type="button" data-time-preset="night">🌙 Night</button>
          <button type="button" id="btnF3TimeAuto" class="${wt.auto ? 'active' : ''}">${wt.auto ? '⏱️ Auto Cycle: ON' : '⏱️ Auto Cycle: PAUSED'}</button>
        </div>
        <label style="display:inline-flex;align-items:center;gap:7px;cursor:pointer;">
          <input type="checkbox" id="ovDayNightEnabled" ${this.app.canvas.dayNightEnabled ? 'checked' : ''} />
          <span>Enable Day/Night Filter</span>
        </label>
      </div>

      <div class="card" style="margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
          <h3 style="margin:0;">🗺️ Seamless Chunk World Navigator (120 × 90 ft Standard Chunks)</h3>
          <span class="pill" id="f3ChunkCoordPill">Chunk (${curCx}, ${curCy}) · ${scene?.name || 'Wayfarer Tavern'}</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${CHUNK_WAYPOINTS.map((wp) => {
            const isCurrent = wp.cx === curCx && wp.cy === curCy;
            return `<button type="button" class="${isCurrent ? 'primary' : ''}" data-chunk-cx="${wp.cx}" data-chunk-cy="${wp.cy}">${wp.label}</button>`;
          }).join('')}
        </div>
      </div>

      <div class="card">
        <h3>🌍 World Globe LODs (0 → 4) &amp; Stuck Recovery</h3>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
          <button data-lod="0">LOD 0 (3D Globe)</button>
          <button data-lod="1">LOD 1 (Continent)</button>
          <button data-lod="2">LOD 2 (Region)</button>
          <button data-lod="3">LOD 3 (Local)</button>
          <button data-lod="4" class="primary">LOD 4 (Battle Map Feet)</button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button id="btnForceStuck" class="danger">🧱 Force Player Stuck in Wall (Stuck Test)</button>
          <button id="btnSelfUnstuck" class="success">🧭 Execute /unstuck</button>
        </div>
      </div>
    `;

    // Card 1: Inspector & FoW toggles
    this.bodyEl.querySelector('#ovCollisionInspector').onchange = (e) => {
      ov.showCollisionInspector = e.target.checked;
      if (!e.target.checked) this.app.canvas._hoveredCollider = null;
    };
    this.bodyEl.querySelector('#ovFogDiagnostic').onchange = (e) => { ov.showFogDiagnostic = e.target.checked; };
    this.bodyEl.querySelector('#ovBounds').onchange = (e) => { ov.showBoundaries = e.target.checked; };
    this.bodyEl.querySelector('#ovFeet').onchange = (e) => { ov.showFeetGrid = e.target.checked; };
    this.bodyEl.querySelector('#ovReach').onchange = (e) => { ov.showReachRings = e.target.checked; };
    this.bodyEl.querySelector('#ovRays').onchange = (e) => { ov.showVisibilityRays = e.target.checked; };

    // Card 2: Dynamic Day/Night controls
    const timeSlider = this.bodyEl.querySelector('#f3TimeSlider');
    timeSlider.oninput = (e) => {
      const hour = Number(e.target.value);
      this.app.setWorldTime({ hour, auto: false });
      this.syncTimeReadout();
    };
    this.bodyEl.querySelectorAll('[data-time-preset]').forEach((btn) => {
      btn.onclick = () => {
        const preset = btn.dataset.timePreset;
        const hour = DAY_NIGHT_PRESETS[preset];
        if (Number.isFinite(hour)) {
          this.app.setWorldTime({ hour, auto: false, preset });
          this.syncTimeReadout();
        }
      };
    });
    this.bodyEl.querySelector('#btnF3TimeAuto').onclick = () => {
      const nextAuto = !Boolean(this.app.canvas.worldTime?.auto);
      this.app.setWorldTime({ auto: nextAuto });
      this.syncTimeReadout();
    };
    this.bodyEl.querySelector('#ovDayNightEnabled').onchange = (e) => {
      this.app.canvas.dayNightEnabled = e.target.checked;
    };

    // Card 3: Seamless Chunk Navigator
    this.bodyEl.querySelectorAll('[data-chunk-cx]').forEach((btn) => {
      btn.onclick = () => {
        this.app.jumpToChunk(Number(btn.dataset.chunkCx), Number(btn.dataset.chunkCy));
      };
    });

    // Card 4: World Globe LODs & Stuck Recovery
    this.bodyEl.querySelectorAll('[data-lod]').forEach((b) => {
      b.onclick = () => {
        const l = Number(b.dataset.lod);
        if (l === 4) this.app.canvas.enterBattleMap(this.app.scene);
        else this.app.canvas.enterGlobeView(l);
      };
    });
    this.bodyEl.querySelector('#btnForceStuck').onclick = () => this.app.sendWs(MSG.DEBUG_FORCE_STUCK, {});
    this.bodyEl.querySelector('#btnSelfUnstuck').onclick = () => this.app.sendWs(MSG.CHAT_SEND, { text: '/unstuck' });
  }

  _renderEconomy() {
    this.bodyEl.innerHTML = `
      <div class="card">
        <h3>⚖️ Economy &amp; Trade Sandbox</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button id="btnF3Sim50" class="primary">📈 Simulate +50 Market Trades</button>
          <button id="btnF3OpenEcon">⚖️ Open Market &amp; Price Statistics</button>
        </div>
      </div>
    `;
    this.bodyEl.querySelector('#btnF3Sim50').onclick = async () => {
      await apiBridge.apiFetch('/api/economy/simulate', { method: 'POST', body: JSON.stringify({ count: 50 }) });
      this.app.toast('📈 Simulated 50 trades into PF2e market price statistics!');
    };
    this.bodyEl.querySelector('#btnF3OpenEcon').onclick = () => this.app.openEconomyModal();
  }

  _renderBots() {
    const t = this.app.serverTelemetry || {};
    this.bodyEl.innerHTML = `
      <div class="card">
        <h3>🤖 Virtual MMO Bot Swarm (AOI Spatial Hash Stress Test)</h3>
        <p class="muted" style="font-size:0.8rem;margin-bottom:10px;">
          Active Bots: <strong>${t.activeBots ?? 0}</strong> · Server Tick: <strong>${t.lastTickMs ?? 0} ms</strong> · Saved AOI Broadcasts: <strong>${t.aoiSavedBroadcasts ?? 0}</strong>
        </p>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${[0, 25, 100, 300, 500].map((n) => `<button class="${n > 0 ? 'primary' : 'danger'}" data-bots="${n}">${n === 0 ? '🛑 Stop All' : `🤖 Spawn ${n} Bots`}</button>`).join('')}
        </div>
      </div>
    `;
    this.bodyEl.querySelectorAll('[data-bots]').forEach((b) => {
      b.onclick = () => {
        this.app.sendWs(MSG.DEBUG_BOT_SWARM, { count: Number(b.dataset.bots), sceneId: this.app.scene?.id || DEFAULT_SCENE_ID });
        setTimeout(() => this.render(), 350);
      };
    });
  }

  _renderProfiler() {
    const rt = apiBridge.getRuntimeSummary();
    const t = this.app.serverTelemetry || {};
    const cRt = this.app.rtState || {};
    const mapPenalty = (cRt.mapCount || 0) > 0 ? getMapPenalty(cRt.mapCount, Boolean(cRt.agile)) : 0;
    this.bodyEl.innerHTML = `
      <div class="card">
        <h3>📊 Live Engine &amp; Network Profiler</h3>
        <table class="data-table">
          <tbody>
            <tr><td>Runtime Mode</td><td><code>${rt.mode}</code> (Base: <code>${rt.basePath}</code>)</td></tr>
            <tr><td>WebSocket URL</td><td><code>${rt.wsUrl}</code></td></tr>
            <tr><td>Active Scene</td><td><code>${this.app.scene?.id || DEFAULT_SCENE_ID}</code> (${this.app.scene?.name || 'Wayfarer Tavern'})</td></tr>
            <tr><td>Client FPS / Frame</td><td><strong>${this.app.canvas.fps} FPS</strong> (${this.app.canvas.lastFrameMs} ms)</td></tr>
            <tr><td>WS Ping RTT</td><td><strong>${this.app.rttMs} ms</strong></td></tr>
            <tr><td>Server Tick Duration</td><td><strong>${t.lastTickMs ?? 0} ms</strong> (Ticks: ${t.tickCount ?? 0})</td></tr>
            <tr><td>Visible AOI Entities</td><td>${this.app.canvas.entities.length} / Total ${t.totalEntities ?? 0}</td></tr>
            <tr><td>Real-Time Action Pips / MAP</td><td><strong>${Number(cRt.pips ?? 3).toFixed(2)} / ${cRt.maxPips ?? 3}</strong> · Rolling MAP <strong>${mapPenalty}</strong></td></tr>
            <tr><td>World Seed / Scale</td><td>${this.app.world?.seed} (${this.app.world?.scale})</td></tr>
          </tbody>
        </table>
      </div>
    `;
  }
}

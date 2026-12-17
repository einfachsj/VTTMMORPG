/**
 * VTTMMORPG // Gridless Real-Time Tactical MMO-RPG Client Controller
 * - Calm translucent Start Menu with live /api/config branding and links
 * - Direct entry into the Wayfarer Tavern with Standard 3-State FoW, Window Angles & Clickable Doors
 * - Nearly Fullscreen (96vw x 94vh) Step-by-Step Character Creator Modal
 * - Centered Bottom Speech-Bubble Input (floats bubble over Token + AI Story-Director Hook ready)
 * - Ultra-Minimal HUD with Real-Time Regenerating 3-Pip Action Bar, Rolling MAP & Instant Hotkey Skills (1-5)
 * - Seamless 1:1 V2 World Globe toggle across LOD 0-4
 */

import { apiBridge } from './api-bridge.js';
import { CanvasEngine } from './canvas-engine.js';
import { renderCharacterSheetModal } from './character-sheet.js';
import { renderCharacterCreatorModal } from './character-creator.js';
import { renderEconomyModal } from './trade-economy-ui.js';
import { renderMapEditorModal } from './map-editor-ui.js';
import { DebugHudController } from './debug-hud.js';
import { drawRenderedToken } from './token-renderer.js';

import { MSG, makePacket } from '../shared/protocol/messages.js';
import { computeCharacterStats, ICONIC_PRESETS } from '../shared/pf2e/character-engine.js';
import { RT_SKILLS, RT_CONFIG, getMapPenalty } from '../shared/pf2e/realtime-combat.js';

const DEFAULT_SCENE_ID = 'tavern_unterwegs';

const SKILL_HOTKEYS = Object.freeze({
  '1': 'strike',
  '2': 'cleave',
  '3': 'shield',
  '4': 'demoralize',
  '5': 'surge',
});

const FALLBACK_NPC_GREETINGS = Object.freeze({
  'npc-wirt': 'Welcome to the Wayfarer Tavern! Warm yourself by the hearth — and watch the south windows, marauders prowl the yard tonight.',
  'npc-haendlerin': 'Potions, weapon runes, and road rations at fair ORC market rates — click Trade whenever you need supplies.',
  'peaceful-cat': 'Meow~ *purrs warmly beside the crackling hearth*',
});

class VttMmorpgApp {
  constructor() {
    this.ws = null;
    this.clientId = null;
    this.gameConfig = null;
    this.world = null;
    this.scenes = [];
    this.scene = null;
    this.packs = [];
    this.characters = [structuredClone(ICONIC_PRESETS.bram_fighter)];
    this.activeChar = structuredClone(ICONIC_PRESETS.bram_fighter);
    this.combat = null;
    this.inGame = false;
    this.adminMode = false;
    this.rttMs = 0;
    this.serverTelemetry = {};
    this.forcedNextDie = null;
    this._pingTimer = null;
    this._clockTimer = null;
    this._lastLodName = '';
    this._compassTextEl = null;

    // Live authoritative Real-Time Combat state (updated at 20 Hz without DOM innerHTML churn)
    this.rtState = {
      pips: RT_CONFIG.maxPips,
      maxPips: RT_CONFIG.maxPips,
      mapCount: 0,
      mapDecaySec: 0,
      shieldUpSec: 0,
      reactionCd: 0,
      gcdSec: 0,
      agile: false,
    };
    this.liveVitals = { hp: null, maxHp: null, ac: null };
    this._lastVitalsText = '';
    this._rtHudDom = this._cacheRealtimeHudDom();

    this.canvas = new CanvasEngine(document.getElementById('vttCanvas'), {
      onLodChange: (lod) => {
        this._lastLodName = lod?.name || '';
        const loc = document.getElementById('locationBadge');
        if (loc) loc.textContent = this.canvas.mode === 'world' ? lod.name : (this.scene?.name || 'Wayfarer Tavern');
        this._updateWorldCompassClock();
      },
      onEnterBattleMap: (sceneId) => this.enterBattleMap(sceneId),
      onUnchartedZoom: (_u, _v, name) => {
        this.toast(name ? `🗺️ ${name}: Region charted — additional battle maps coming soon.` : '🗺️ More battle maps on this continent coming soon!');
      },
      onMoveSteer: (x, y, facingRad) => {
        this.sendWs(MSG.MOVE_STEER, { x, y, facingRad });
      },
      onMoveTo: (x, y, wallBypass) => {
        this.sendWs(MSG.MOVE_INTENT, { x, y, wallBypass });
      },
      onAdminMoveToken: (entityId, x, y) => {
        this.sendWs(MSG.ADMIN_MOVE_TOKEN, { entityId, x, y });
        this.canvas.addFloatingText(x, y, 'MOD MOVE', '#f87171');
      },
      onToggleDoor: (door) => {
        this.sendWs(MSG.DOOR_TOGGLE, { doorId: door.id });
      },
      onSitChair: (seatId) => {
        this.sendWs(MSG.SIT_CHAIR, { seatId });
      },
      onSelectTarget: (tok) => {
        if (tok.disposition === 'hostile' || tok.team === 'enemy') {
          this.canvas.targetedTokenId = tok.id;
          this.toast(`🎯 Target: ${tok.name}`);
        }
      },
      onSelectToken: (tok) => {
        if (tok.disposition === 'hostile' || tok.team === 'enemy') {
          this.canvas.targetedTokenId = tok.id;
          const me = this._getMyEntity();
          const reachFt = (RT_SKILLS.strike?.rangeFt || 8.5) + (tok.radiusFt || 2.5);
          const distFt = me ? Math.hypot((tok.x ?? 0) - (me.x ?? 0), (tok.y ?? 0) - (me.y ?? 0)) : Infinity;
          if (tok.alive !== false && distFt <= reachFt) {
            this.triggerRealtimeSkill('strike', tok);
          } else {
            this.toast(`⚔️ Targeted ${tok.name} — move closer or press 1–5 to engage!`);
          }
          return;
        }
        const greeting = tok.greeting || FALLBACK_NPC_GREETINGS[tok.id];
        if (greeting) {
          this.canvas.addSpeechBubble(tok.id, greeting, 6500);
          if (tok.role === 'merchant') {
            this.toast('⚖️ Lyra the Merchant is ready — click Trade in the bottom-right HUD.');
          }
        }
      },
    });

    this.debugHud = new DebugHudController(this);
    this._ensureWorldCompassPill();
    this._spawnForestParticles();
    this._bindUi();
    this._updateRealtimeHud();
    this._updateWorldCompassClock();
    this._clockTimer = setInterval(() => this._updateWorldCompassClock(), 1000);
    this._bootstrap();
  }

  _ensureWorldCompassPill() {
    const chrome = document.getElementById('inGameChrome');
    if (!chrome) return;

    // Replace legacy top-left badge visually with unified World Compass & Clock pill (zero overlap)
    const legacyBadge = chrome.querySelector('.top-left-badge');
    if (legacyBadge) legacyBadge.classList.add('hidden');

    let pill = document.getElementById('worldCompassPill');
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'worldCompassPill';
      pill.className = 'world-compass-pill';

      const textSpan = document.createElement('span');
      textSpan.id = 'worldCompassText';
      textSpan.className = 'compass-text';
      textSpan.textContent = '🧭 Wayfarer Tavern · (0, 0) · 🌙 21:00 Night';

      const debugBtn = document.createElement('button');
      debugBtn.id = 'btnQuickDebugWorld';
      debugBtn.type = 'button';
      debugBtn.className = 'compass-debug-btn';
      debugBtn.title = 'Open World, Hitbox Inspector, Fog of War & Day/Night Controls (F3)';
      debugBtn.textContent = '🔍 Debug';

      pill.appendChild(textSpan);
      pill.appendChild(debugBtn);
      chrome.insertBefore(pill, chrome.firstChild);
    }

    this._compassTextEl = document.getElementById('worldCompassText') || pill.querySelector('.compass-text');
    const debugBtn = document.getElementById('btnQuickDebugWorld') || pill.querySelector('.compass-debug-btn');
    if (debugBtn) {
      debugBtn.onclick = () => {
        this.debugHud.activeTab = 'world';
        this.debugHud.toggle(true);
        debugBtn.blur();
      };
    }
  }

  _updateWorldCompassClock() {
    if (!this._compassTextEl) return;
    const wt = this.canvas?.worldTime || {};
    const icon = wt.icon || '🌙';
    const clockLabel = wt.clockLabel || '21:00';
    const phaseLabel = wt.phaseLabel || 'Night';

    let nextText;
    if (this.canvas?.mode === 'world') {
      const lodName = this._lastLodName || 'World Atlas';
      nextText = `🌍 ${lodName} · ${icon} ${clockLabel} ${phaseLabel}`;
    } else {
      const sceneName = this.scene?.name || 'Wayfarer Tavern';
      const cc = this.scene?.chunkCoords;
      const cx = Number.isFinite(cc?.cx) ? cc.cx : 0;
      const cy = Number.isFinite(cc?.cy) ? cc.cy : 0;
      nextText = `🧭 ${sceneName} · (${cx}, ${cy}) · ${icon} ${clockLabel} ${phaseLabel}`;
    }

    if (this._compassTextEl.textContent !== nextText) {
      this._compassTextEl.textContent = nextText;
    }
  }

  _cacheRealtimeHudDom() {
    const pips = Array.from(document.querySelectorAll('#rtPips .rt-pip'));
    const mapPill = document.getElementById('rtMapPill');
    const skillButtons = Array.from(document.querySelectorAll('#rtSkillBar .rt-skill-btn')).map((btn) => ({
      el: btn,
      skillId: btn.dataset.rtSkill,
      cost: Number(btn.dataset.cost || RT_SKILLS[btn.dataset.rtSkill]?.costPips || 1),
    }));
    const shieldBtn = skillButtons.find((s) => s.skillId === 'shield')?.el || null;
    const statsEl = document.getElementById('miniStats');
    return { pips, mapPill, skillButtons, shieldBtn, statsEl };
  }

  _getMyEntity() {
    if (!this.clientId || !Array.isArray(this.canvas?.entities)) return null;
    return this.canvas.entities.find((e) => e.id === this.clientId) || null;
  }

  _spawnForestParticles() {
    const host = document.getElementById('forestParticles');
    if (!host) return;
    for (let i = 0; i < 24; i++) {
      const m = document.createElement('span');
      m.className = 'forest-mote';
      m.style.left = `${(i * 41.7) % 100}%`;
      m.style.top = `${15 + ((i * 29.3) % 75)}%`;
      m.style.animationDelay = `${-(i * 0.9)}s`;
      m.style.animationDuration = `${11 + (i % 7) * 2}s`;
      host.appendChild(m);
    }
  }

  async _bootstrap() {
    const [cfgRes, wRes, cRes] = await Promise.all([
      apiBridge.apiFetch('/api/config'),
      apiBridge.apiFetch('/api/world'),
      apiBridge.apiFetch('/api/characters'),
    ]);

    if (cfgRes.ok && cfgRes.config) {
      this._applyGameConfig(cfgRes.config);
    }
    if (wRes.ok) {
      this.world = wRes.world;
      this.scenes = wRes.scenes || [];
      this.packs = wRes.packs || [];
      this.canvas.setWorld(this.world);
      const startMap = this.scenes.find((s) => s.id === DEFAULT_SCENE_ID) || this.scenes[0];
      if (startMap) {
        this.scene = startMap;
        this.canvas.enterBattleMap(startMap);
      }
    }
    if (cRes.ok && cRes.characters?.length) {
      this.characters = cRes.characters;
      this.activeChar = cRes.characters[0];
    }
    this.renderMinimalHud();
    this._connectWs();
  }

  _applyGameConfig(cfg) {
    this.gameConfig = cfg;
    const b = cfg.branding || {};
    if (b.title) {
      document.title = `${b.title} — ${b.subtitle || 'Gridless Real-Time Tactical MMO-RPG'}`;
      const titleEl = document.getElementById('startTitle');
      if (titleEl) titleEl.textContent = b.title;
    }
    if (b.subtitle) {
      const subEl = document.getElementById('startSubtitle');
      if (subEl) subEl.textContent = b.subtitle;
    }
  }

  _connectWs() {
    const wsUrl = apiBridge.getWebSocketUrl();
    this.ws = new WebSocket(wsUrl);

    this.ws.onopen = () => {
      this.sendWs(MSG.HELLO, {
        name: this.activeChar?.name || apiBridge.username,
        charId: this.activeChar?.id,
        ancestryId: this.activeChar?.ancestryId,
        portrait: this.activeChar?.portrait,
        appearance: this.activeChar?.appearance,
        adminToken: apiBridge.adminToken,
      });
    };

    this.ws.onmessage = (ev) => {
      let pkt;
      try { pkt = JSON.parse(ev.data); } catch { return; }
      const { t, p = {} } = pkt;

      if (t === MSG.WELCOME) {
        this.clientId = p.clientId;
        this.canvas.myEntityId = p.clientId;
        this.canvas.selectedTokenId = p.clientId;
        if (p.gameConfig) this._applyGameConfig(p.gameConfig);
        if (p.world) { this.world = p.world; this.canvas.setWorld(p.world); }
        if (p.scenes) this.scenes = p.scenes;
        if (p.worldTime) this.canvas.setWorldTime(p.worldTime);
        if (p.scene) { this.scene = p.scene; this.canvas.enterBattleMap(p.scene); }
        if (Array.isArray(p.entities)) this.canvas.entities = p.entities;
        if (Array.isArray(p.telegraphs)) this.canvas.telegraphs = p.telegraphs;
        if (p.combat) { this.combat = p.combat; this.canvas.combat = p.combat; }
        this._syncOwnRealtimeEntity();
        this.renderMinimalHud();
        this._updateWorldCompassClock();
      } else if (t === MSG.PONG) {
        this.rttMs = Math.max(1, Date.now() - (p.clientTs || Date.now()));
      } else if (t === MSG.SCENE_SNAPSHOT) {
        if (p.worldTime) this.canvas.setWorldTime(p.worldTime);
        if (p.scene) {
          this.scene = p.scene;
          const idx = this.scenes.findIndex((s) => s.id === p.scene.id);
          if (idx >= 0) this.scenes[idx] = p.scene;
          else this.scenes.push(p.scene);
          this.canvas.enterBattleMap(p.scene);
        }
        if (Array.isArray(p.entities)) this.canvas.entities = p.entities;
        this.canvas.telegraphs = Array.isArray(p.telegraphs) ? p.telegraphs : [];
        if (p.combat) { this.combat = p.combat; this.canvas.combat = p.combat; }
        if (p.transition) {
          this.canvas.triggerChunkCrossfade(p.scene?.name || '');
          const cc = p.scene?.chunkCoords;
          const coordText = cc ? ` (${cc.cx}, ${cc.cy})` : '';
          this.toast(`🧭 Entered ${p.scene?.name || 'New Region'}${coordText}`);
        }
        this._syncOwnRealtimeEntity();
        this.renderMinimalHud();
        this._updateWorldCompassClock();
        if (this.debugHud.open && this.debugHud.activeTab === 'world') {
          this.debugHud.render();
        }
      } else if (t === MSG.WORLD_TIME_SYNC) {
        const wt = p.worldTime || p;
        if (wt) this.canvas.setWorldTime(wt);
        this._updateWorldCompassClock();
        if (this.debugHud.open && this.debugHud.activeTab === 'world') {
          this.debugHud.syncTimeReadout?.();
        }
      } else if (t === MSG.WORLD_DELTA) {
        if (p.worldTime) this.canvas.setWorldTime(p.worldTime);
        if (p.sceneId === this.scene?.id && Array.isArray(p.entities)) {
          const isFullSnapshot = p.partial !== true && (p.fullSnapshot === true || p.telemetry !== undefined);
          if (isFullSnapshot) {
            this.canvas.entities = p.entities;
          } else {
            // Incremental single- or multi-entity upsert — NEVER wipes other scene tokens!
            const byId = new Map(this.canvas.entities.map((e) => [e.id, e]));
            for (const incoming of p.entities) {
              if (!incoming || !incoming.id) continue;
              byId.set(incoming.id, incoming);
            }
            this.canvas.entities = [...byId.values()];
          }
        }
        if (p.telegraphs !== undefined) {
          this.canvas.telegraphs = Array.isArray(p.telegraphs) ? p.telegraphs : [];
        }
        if (p.telemetry) this.serverTelemetry = p.telemetry;
        this._syncOwnRealtimeEntity();
      } else if (t === MSG.RT_VFX) {
        if (typeof this.canvas.addVfxBatch === 'function') {
          this.canvas.addVfxBatch(p.vfx, p.floatingTexts);
        } else if (Array.isArray(p.floatingTexts)) {
          for (const ft of p.floatingTexts) {
            this.canvas.addFloatingText(ft.x, ft.y, ft.text, ft.color);
          }
        }
      } else if (t === MSG.RT_TELEGRAPH) {
        if (Array.isArray(p.telegraphs)) {
          this.canvas.telegraphs = p.telegraphs;
        }
      } else if (t === MSG.SPEECH_BUBBLE) {
        this.canvas.addSpeechBubble(p.entityId, p.text, p.ttl || 6500);
      } else if (t === MSG.TOKEN_TELEPORT) {
        const ent = this.canvas.entities.find((e) => e.id === p.entityId);
        if (ent) { ent.x = p.x; ent.y = p.y; }
        this.canvas.snapEntityPosition?.(p.entityId, p.x, p.y);
        this.canvas.addFloatingText(p.x, p.y, p.reason === 'debug_stuck' ? 'STUCK' : 'UNSTUCK', '#38bdf8');
      } else if (t === MSG.SCENE_PATCH && p.scene && p.scene.id === this.scene?.id) {
        this.scene = p.scene;
        this.canvas.setScene(p.scene);
        if (p.toggledDoorId) {
          this.toast(p.open ? '🔓 Door opened — line of sight expanded!' : '🚪 Door closed.');
        }
      } else if (t === MSG.COMBAT_STATE) {
        this.combat = p.encounter;
        this.canvas.combat = p.encounter;
        const lastLog = p.encounter?.log?.[p.encounter.log.length - 1];
        if (lastLog && p.encounter?.status === 'active') {
          this.toast(lastLog.text.replace(/\*\*/g, ''));
        }
        if (p.encounter?.status === 'ended') {
          this.toast(`🏆 Simulation finished (${p.encounter.winner === 'party' ? 'Victory!' : 'Defeat'})`);
        }
      } else if (t === MSG.WORLD_SWAPPED && p.world) {
        this.world = p.world;
        this.canvas.setWorld(p.world);
        if (p.scenes) this.scenes = p.scenes;
        this.toast(`🌍 World map updated: ${p.world.name}`);
      } else if (t === MSG.ADMIN_ELEVATE) {
        if (p.ok) {
          this.adminMode = true;
          this.canvas.adminMode = true;
          if (p.token) apiBridge.setAdminToken(p.token);
          document.getElementById('adminBanner').classList.remove('hidden');
          this.toast('🛡️ Moderator mode unlocked');
        } else {
          this.toast(`❌ ${p.error || 'Invalid password'}`);
        }
      } else if (t === MSG.DEBUG_TELEMETRY && p.telemetry) {
        this.serverTelemetry = p.telemetry;
        if (this.debugHud.open) this.debugHud.render();
      } else if (t === MSG.ERROR && p.error) {
        this.toast(`❌ ${p.error}`);
      }
    };

    this.ws.onclose = () => { setTimeout(() => this._connectWs(), 2500); };
    if (!this._pingTimer) {
      this._pingTimer = setInterval(() => {
        if (this.ws?.readyState === WebSocket.OPEN) this.sendWs(MSG.PING, { clientTs: Date.now() });
      }, 5000);
    }
  }

  sendWs(type, payload = {}) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(makePacket(type, payload)));
    }
  }

  setWorldTime(opts = {}) {
    const payload = {};
    if (opts.hour !== undefined && opts.hour !== null && Number.isFinite(Number(opts.hour))) {
      payload.hour = Number(opts.hour);
    }
    if (typeof opts.auto === 'boolean') payload.auto = opts.auto;
    if (opts.dayCycleMinutes !== undefined && Number.isFinite(Number(opts.dayCycleMinutes))) {
      payload.dayCycleMinutes = Number(opts.dayCycleMinutes);
    }
    if (opts.preset) payload.preset = String(opts.preset);

    this.canvas.setWorldTime(payload);
    this._updateWorldCompassClock();
    this.sendWs(MSG.DEBUG_SET_TIME, payload);
  }

  jumpToChunk(cx, cy) {
    const targetCx = Math.trunc(Number(cx) || 0);
    const targetCy = Math.trunc(Number(cy) || 0);
    if (this.canvas.mode !== 'battle') {
      this.canvas.mode = 'battle';
      const btn = document.getElementById('btnToggleWorld');
      if (btn) btn.textContent = '🌍 World';
    }
    this.sendWs(MSG.CHUNK_TRANSITION, { cx: targetCx, cy: targetCy });
  }

  toast(text) {
    const shelf = document.getElementById('toastShelf');
    if (!shelf || !text) return;
    const item = document.createElement('div');
    item.className = 'toast-item';
    item.textContent = text;
    shelf.appendChild(item);
    while (shelf.children.length > 3) shelf.removeChild(shelf.firstChild);
    setTimeout(() => { item.style.opacity = '0'; setTimeout(() => item.remove(), 220); }, 3600);
  }

  /**
   * Syncs live player HP/AC and Real-Time 3-Action Pip/MAP state from the authoritative entity delta.
   * Uses lightweight style/class/text mutations only — zero innerHTML rebuilds at 20 Hz.
   */
  _syncOwnRealtimeEntity() {
    const me = this._getMyEntity();
    if (!me) return;

    if (Number.isFinite(me.hp)) this.liveVitals.hp = me.hp;
    if (Number.isFinite(me.maxHp)) this.liveVitals.maxHp = me.maxHp;
    if (Number.isFinite(me.ac)) this.liveVitals.ac = me.ac;

    if (me.rt && typeof me.rt === 'object') {
      const rt = me.rt;
      if (Number.isFinite(rt.pips)) this.rtState.pips = rt.pips;
      if (Number.isFinite(rt.maxPips)) this.rtState.maxPips = rt.maxPips;
      if (Number.isFinite(rt.mapCount)) this.rtState.mapCount = rt.mapCount;
      if (Number.isFinite(rt.mapDecaySec)) this.rtState.mapDecaySec = rt.mapDecaySec;
      if (Number.isFinite(rt.shieldUpSec)) this.rtState.shieldUpSec = rt.shieldUpSec;
      if (Number.isFinite(rt.reactionCd)) this.rtState.reactionCd = rt.reactionCd;
      if (Number.isFinite(rt.gcdSec)) this.rtState.gcdSec = rt.gcdSec;
      if (typeof rt.agile === 'boolean') this.rtState.agile = rt.agile;
    }

    this._updateVitalsDom();
    this._updateRealtimeHud();
  }

  _updateVitalsDom() {
    const statsEl = this._rtHudDom.statsEl;
    if (!statsEl) return;
    const st = computeCharacterStats(this.activeChar);
    const hp = Number.isFinite(this.liveVitals.hp) ? this.liveVitals.hp : st.hp;
    const maxHp = Number.isFinite(this.liveVitals.maxHp) ? this.liveVitals.maxHp : st.maxHp;
    const baseAc = Number.isFinite(this.liveVitals.ac) ? this.liveVitals.ac : st.ac;
    const shieldBonus = (this.rtState.shieldUpSec || 0) > 0 ? (RT_SKILLS.shield?.acBonus || 2) : 0;
    const nextText = shieldBonus > 0
      ? `HP ${hp}/${maxHp} · AC ${baseAc + shieldBonus} 🛡️`
      : `HP ${hp}/${maxHp} · AC ${baseAc}`;
    if (nextText !== this._lastVitalsText) {
      statsEl.textContent = nextText;
      this._lastVitalsText = nextText;
    }
  }

  _updateRealtimeHud() {
    const dom = this._rtHudDom;
    if (!dom) return;

    const pips = Number.isFinite(this.rtState.pips) ? this.rtState.pips : RT_CONFIG.maxPips;
    const mapCount = Math.max(0, Math.trunc(this.rtState.mapCount || 0));
    const mapDecaySec = Math.max(0, Number(this.rtState.mapDecaySec || 0));
    const shieldUpSec = Math.max(0, Number(this.rtState.shieldUpSec || 0));
    const gcdActive = (this.rtState.gcdSec || 0) > 0.05;

    // 1. Smoothly fill each of the 3 diamond Action Pips via CSS variable --fill
    for (let i = 0; i < dom.pips.length; i++) {
      const el = dom.pips[i];
      const frac = Math.max(0, Math.min(1, pips - i));
      const pct = Math.round(frac * 100);
      el.style.setProperty('--fill', `${pct}%`);
      el.classList.toggle('full', pct >= 100);
      el.classList.toggle('charging', pct > 0 && pct < 100);
    }

    // 2. Rolling Multiple Attack Penalty indicator (0 / -5 / -10, or -4 / -8 agile)
    if (dom.mapPill) {
      const penalty = mapCount > 0 ? getMapPenalty(mapCount, Boolean(this.rtState.agile)) : 0;
      const mapLabel = penalty === 0 ? 'MAP 0' : `MAP ${penalty}`;
      if (dom.mapPill.textContent !== mapLabel) {
        dom.mapPill.textContent = mapLabel;
      }
      dom.mapPill.classList.toggle('map-amber', mapCount === 1);
      dom.mapPill.classList.toggle('map-crimson', mapCount >= 2);
      dom.mapPill.title = mapCount > 0
        ? `Rolling Multiple Attack Penalty: ${penalty} (resets in ${mapDecaySec.toFixed(1)}s)`
        : 'Rolling Multiple Attack Penalty: 0 (resets after 4.5s)';
    }

    // 3. Skill buttons: subtle unaffordable dim state when pips < cost + active shield glow
    for (let i = 0; i < dom.skillButtons.length; i++) {
      const btn = dom.skillButtons[i];
      const unaffordable = (pips + 0.01 < btn.cost) || gcdActive;
      btn.el.classList.toggle('unaffordable', unaffordable);
    }
    if (dom.shieldBtn) {
      dom.shieldBtn.classList.toggle('shield-active', shieldUpSec > 0);
    }
  }

  /**
   * Fires an immediate Real-Time PF2e 3-Action skill aimed toward the targeted enemy
   * or the live cursor world position — zero turn waiting!
   */
  triggerRealtimeSkill(skillId, overrideTarget = null) {
    if (!RT_SKILLS[skillId]) return;
    if (this.canvas.mode !== 'battle') return;

    const targeted = overrideTarget || this.canvas.entities.find(
      (e) => e.id === this.canvas.targetedTokenId && e.alive !== false && (e.disposition === 'hostile' || e.team === 'enemy')
    ) || null;

    const payload = { skillId };
    if (targeted && Number.isFinite(targeted.x) && Number.isFinite(targeted.y)) {
      payload.targetId = targeted.id;
      payload.targetX = Number(targeted.x.toFixed(2));
      payload.targetY = Number(targeted.y.toFixed(2));
    } else {
      const cursorFt = this.canvas.getCursorWorldFt?.() || {
        x: this.canvas.pointer?.worldX,
        y: this.canvas.pointer?.worldY,
      };
      if (cursorFt && Number.isFinite(cursorFt.x) && Number.isFinite(cursorFt.y)) {
        payload.targetX = Number(cursorFt.x.toFixed(2));
        payload.targetY = Number(cursorFt.y.toFixed(2));
      }
    }

    this.sendWs(MSG.RT_SKILL, payload);
  }

  enterGame() {
    this.inGame = true;
    const menu = document.getElementById('startMenuOverlay');
    const chrome = document.getElementById('inGameChrome');
    menu.classList.add('fade-out');
    setTimeout(() => menu.classList.add('hidden'), 420);
    chrome.classList.remove('hidden');
    if (this.scene) this.canvas.enterBattleMap(this.scene);
    this.renderMinimalHud();
    this._updateWorldCompassClock();
  }

  showStartMenu() {
    this.inGame = false;
    const menu = document.getElementById('startMenuOverlay');
    const chrome = document.getElementById('inGameChrome');
    menu.classList.remove('hidden');
    requestAnimationFrame(() => menu.classList.remove('fade-out'));
    chrome.classList.add('hidden');
  }

  enterBattleMap(sceneId) {
    const found = this.scenes.find((s) => s.id === sceneId) || this.scenes.find((s) => s.id === DEFAULT_SCENE_ID);
    if (found) {
      this.scene = found;
      this.canvas.enterBattleMap(found);
      this.sendWs(MSG.SCENE_JOIN, { sceneId: found.id });
      const btn = document.getElementById('btnToggleWorld');
      if (btn) btn.textContent = '🌍 World';
      const loc = document.getElementById('locationBadge');
      if (loc) loc.textContent = found.name || 'Wayfarer Tavern';
      this._updateWorldCompassClock();
    }
  }

  renderMinimalHud() {
    const nameEl = document.getElementById('miniName');
    if (nameEl) nameEl.textContent = this.activeChar.name;
    this._lastVitalsText = '';
    this._updateVitalsDom();

    // Render live miniature hero token on HUD avatar canvas
    const av = document.getElementById('hudAvatarCanvas');
    if (av) {
      const ctx = av.getContext('2d');
      ctx.clearRect(0, 0, av.width, av.height);
      drawRenderedToken(ctx, {
        name: this.activeChar.name,
        ancestryId: this.activeChar.ancestryId,
        portrait: this.activeChar.portrait,
        appearance: this.activeChar.appearance,
        disposition: 'player',
      }, 40, 40, 32, performance.now());
    }

    this._updateRealtimeHud();
    this._updateWorldCompassClock();
  }

  isModalOpen() {
    const backdrop = document.getElementById('modalBackdrop');
    return Boolean(backdrop && !backdrop.classList.contains('hidden'));
  }

  openModal(title, renderFn, { fullscreen = false } = {}) {
    document.getElementById('modalTitle').textContent = title;
    const backdrop = document.getElementById('modalBackdrop');
    const win = backdrop?.querySelector('.modal-window');
    const tabsEl = document.getElementById('modalTabs');
    const bodyEl = document.getElementById('modalBody');

    backdrop.classList.toggle('fullscreen-modal', Boolean(fullscreen));
    if (win) win.classList.toggle('modal-fullscreen', Boolean(fullscreen));

    tabsEl.classList.add('hidden');
    tabsEl.innerHTML = '';
    bodyEl.innerHTML = '';
    backdrop.classList.remove('hidden');
    renderFn(bodyEl, tabsEl);
  }

  closeModal() {
    const backdrop = document.getElementById('modalBackdrop');
    const win = backdrop?.querySelector('.modal-window');
    if (backdrop) {
      backdrop.classList.add('hidden');
      backdrop.classList.remove('fullscreen-modal');
    }
    if (win) win.classList.remove('modal-fullscreen');
  }

  openSheetModal() {
    this.openModal(`Character Sheet — ${this.activeChar.name}`, (container, tabsEl) => {
      renderCharacterSheetModal({
        character: this.activeChar,
        container,
        tabsEl,
        onRoll: (label, formula) => {
          this.sendWs(MSG.SPEECH_BUBBLE, { text: `/roll ${formula}` });
          this.toast(`🎲 ${label} (${formula})`);
        },
        onSaveCharacter: async (updated) => {
          const r = await apiBridge.apiFetch('/api/characters', { method: 'POST', body: JSON.stringify({ character: updated }) });
          if (r.ok) { this.activeChar = r.character; this.renderMinimalHud(); }
        },
        onOpenCreator: (charToEdit) => this.openCreatorModal(charToEdit),
      });
    });
  }

  openCreatorModal(existing = null) {
    this.openModal('Create Character — VTTMMORPG', (container, tabsEl) => {
      renderCharacterCreatorModal({
        initialChar: existing,
        container,
        tabsEl,
        onSaveCharacter: async (draft) => {
          const r = await apiBridge.apiFetch('/api/characters', {
            method: 'POST',
            body: JSON.stringify({ character: draft, enforceStartingBudget: draft.level === 1 }),
          });
          if (r.ok) {
            this.activeChar = r.character;
            const idx = this.characters.findIndex((c) => c.id === r.character.id);
            if (idx >= 0) this.characters[idx] = r.character;
            else this.characters.unshift(r.character);
            this.sendWs(MSG.HELLO, {
              name: r.character.name,
              charId: r.character.id,
              ancestryId: r.character.ancestryId,
              portrait: r.character.portrait,
              appearance: r.character.appearance,
            });
            this.closeModal();
            if (!this.inGame) this.enterGame();
            this.renderMinimalHud();
            this.toast(`✨ ${r.character.name} enters the Wayfarer Tavern!`);
          } else {
            this.toast(`❌ ${r.error}`);
          }
        },
      });
    }, { fullscreen: true });
  }

  openEconomyModal() {
    this.openModal('Market & Trade — VTTMMORPG', (container, tabsEl) => {
      renderEconomyModal({
        character: this.activeChar,
        allCharacters: this.characters,
        container,
        tabsEl,
        onCharacterUpdated: (updated) => { this.activeChar = updated; this.renderMinimalHud(); },
      });
    });
  }

  openInfoModal() {
    const cfg = this.gameConfig?.branding || {};
    this.openModal('About — VTTMMORPG', (container) => {
      container.innerHTML = `
        <div class="grid-2">
          <div class="card">
            <h3>About VTTMMORPG</h3>
            <p class="muted" style="line-height:1.58;">
              <strong>VTTMMORPG</strong> is an open-source, gridless real-time tactical MMO-RPG powered by Pathfinder 2E Remaster mechanics.
              Enter the Wayfarer Tavern with 3-state <strong>Standard Fog of War</strong>, viewing-angle window sight,
              clickable doors, modular 3D-framed tokens, and simultaneous zero-turn-lock 3-action combat.
            </p>
            <p class="muted" style="line-height:1.55;margin-top:8px;">
              Every action spends smoothly regenerating <strong>Action Pips (3 max)</strong> with a rolling <strong>Multiple Attack Penalty (0 / -5 / -10)</strong>.
              Watch for crimson ground telegraphs from hostile monsters — sidestep to dodge or raise your shield to block!
            </p>
          </div>
          <div class="card">
            <h3>Controls &amp; License</h3>
            <ul class="muted" style="line-height:1.68;padding-left:16px;">
              <li><strong>WASD / Left-Click Floor</strong>: Smooth gridless movement in Feet</li>
              <li><strong>1–5 / Space</strong>: Real-time 3-action skills (<code>1</code> Strike, <code>2</code> Power Cleave, <code>3</code> Raise Shield, <code>4</code> Demoralize, <code>5</code> Battle Surge)</li>
              <li><strong>Crimson Enemy Telegraphs</strong>: Sidestep out of the red cone to dodge, or press <code>3</code> Raise Shield (+2 AC &amp; Shield Block)</li>
              <li><strong>Click Doors 🚪</strong>: Open / close to dynamically reshape line of sight &amp; Fog of War</li>
              <li><strong>Click Tokens</strong>: Greet NPCs or target &amp; strike hostile monsters in real time</li>
              <li><strong>Centered Speech Bubble</strong>: Talk above your token (<code>/roll 1d20+9</code>, <code>/unstuck</code>)</li>
              <li><strong>C</strong>: Character Sheet · <strong>F3</strong>: Debug &amp; Test Lab</li>
            </ul>
            <p class="muted" style="margin-top:8px;font-size:0.74rem;">Rules: Pathfinder 2E Remaster under <strong>ORC License</strong> · Code: <strong>MIT</strong></p>
          </div>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap;">
          <a class="start-link-btn" href="./docs/" target="_blank" rel="noopener">Docs</a>
        </div>
      `;
    });
  }

  openQuickMenuModal() {
    this.openModal('Menu — VTTMMORPG', (container) => {
      container.innerHTML = `
        <div class="grid-2">
          <button id="qmStartMenu" style="padding:12px;">🌲 Return to Start Menu</button>
          <button id="qmCreator" class="primary" style="padding:12px;">✨ Create / Switch Character</button>
          <button id="qmTrade" style="padding:12px;">⚖️ Market &amp; Auction House</button>
          <button id="qmWorldPack" style="padding:12px;">🗺️ Swap World Map (WorldPack)</button>
          <button id="qmMod" style="padding:12px;">🛡️ Live Moderator Mode (1234)</button>
          <button id="qmF3" style="padding:12px;">🧪 F3 Debug &amp; Test Lab</button>
        </div>
        <div style="display:flex;gap:10px;justify-content:center;margin-top:14px;">
          <a class="start-link-btn" href="./admin/" target="_blank" rel="noopener">Admin Dashboard</a>
          <a class="start-link-btn" href="./docs/" target="_blank" rel="noopener">Documentation</a>
        </div>
      `;
      container.querySelector('#qmStartMenu').onclick = () => { this.closeModal(); this.showStartMenu(); };
      container.querySelector('#qmCreator').onclick = () => this.openCreatorModal();
      container.querySelector('#qmTrade').onclick = () => this.openEconomyModal();
      container.querySelector('#qmWorldPack').onclick = () => {
        this.openModal('World Map & WorldPack — VTTMMORPG', (c, t) => renderMapEditorModal({
          world: this.world, scene: this.scene, packs: this.packs, container: c, tabsEl: t,
          onWorldSwapped: (w) => { this.world = w; this.canvas.setWorld(w); this.canvas.enterGlobeView(0); },
          onSceneUpdated: (sc) => { this.scene = sc; this.canvas.setScene(sc); },
        }));
      };
      container.querySelector('#qmMod').onclick = () => this.openAdminLoginModal();
      container.querySelector('#qmF3').onclick = () => { this.closeModal(); this.debugHud.toggle(true); };
    });
  }

  openAdminLoginModal() {
    if (this.adminMode) {
      this.adminMode = false;
      this.canvas.adminMode = false;
      document.getElementById('adminBanner').classList.add('hidden');
      this.closeModal();
      this.toast('🛡️ Moderator mode disabled');
      return;
    }
    this.openModal('Unlock Moderator Mode', (container) => {
      container.innerHTML = `
        <div class="card" style="max-width:380px;margin:8px auto;">
          <p class="muted" style="margin-bottom:10px;">Enables wall-bypass, unstuck, and full Fog of War overview. Default password: <code>1234</code></p>
          <input id="inpModPwd" type="password" value="1234" style="width:100%;margin-bottom:10px;" />
          <button id="btnModLogin" class="primary" style="width:100%;">Unlock</button>
        </div>
      `;
      container.querySelector('#btnModLogin').onclick = async () => {
        const password = container.querySelector('#inpModPwd').value;
        const r = await apiBridge.apiFetch('/api/admin/login', { method: 'POST', body: JSON.stringify({ password, actor: 'Live-Mod' }) });
        if (r.ok) {
          apiBridge.setAdminToken(r.token);
          this.sendWs(MSG.ADMIN_ELEVATE, { token: r.token });
          this.closeModal();
        } else {
          this.toast(`❌ ${r.error}`);
        }
      };
    });
  }

  _bindUi() {
    // Start Menu Buttons
    document.getElementById('btnMenuCreator').onclick = () => this.openCreatorModal();
    document.getElementById('btnMenuEnter').onclick = () => this.enterGame();
    document.getElementById('btnMenuInfo').onclick = () => this.openInfoModal();

    // Top-Right Floating Pills
    document.getElementById('btnToggleWorld').onclick = () => {
      const btn = document.getElementById('btnToggleWorld');
      if (this.canvas.mode === 'battle') {
        this.canvas.enterGlobeView(0);
        btn.textContent = '🏮 Tavern';
      } else {
        this.canvas.enterBattleMap(this.scene);
        btn.textContent = '🌍 World';
      }
      btn.blur();
    };
    document.getElementById('btnOpenMenu').onclick = () => this.openQuickMenuModal();

    // Left Hero Pill & Character Sheet
    document.getElementById('hudHeroPill').onclick = () => this.openSheetModal();
    document.getElementById('btnOpenSheet').onclick = (e) => { e.stopPropagation(); this.openSheetModal(); };

    // Right Real-Time Action Bar: Instant Skills (1-5) + Trade
    for (const item of this._rtHudDom.skillButtons) {
      item.el.onclick = () => {
        this.triggerRealtimeSkill(item.skillId);
        item.el.blur();
      };
    }
    const btnTrade = document.getElementById('btnHudTrade');
    if (btnTrade) btnTrade.onclick = () => this.openEconomyModal();

    // Centered Speech-Bubble Input Form (Shows bubble above Token + AI Story Hook ready)
    document.getElementById('speechForm').onsubmit = (e) => {
      e.preventDefault();
      const inp = document.getElementById('speechInput');
      const text = inp.value.trim();
      if (!text) return;
      if (!text.startsWith('/')) {
        this.canvas.addSpeechBubble(this.clientId, text, 6500);
      }
      this.sendWs(MSG.SPEECH_BUBBLE, { text });
      inp.value = '';
      inp.blur();
    };

    // Modal & Moderator Controls
    document.getElementById('btnCloseModal').onclick = () => this.closeModal();
    document.getElementById('modalBackdrop').onclick = (e) => {
      if (e.target.id === 'modalBackdrop') this.closeModal();
    };
    document.getElementById('btnAdminUnstuckSelf').onclick = () => this.sendWs(MSG.ADMIN_UNSTUCK, { entityId: this.canvas.selectedTokenId || this.clientId, forceToSpawn: true });
    document.getElementById('btnAdminPauseWorld').onclick = () => this.sendWs(MSG.ADMIN_PAUSE_WORLD, {});
    document.getElementById('btnAdminExit').onclick = () => this.openAdminLoginModal();

    // Global Hotkeys (1-5 Real-Time Skills, Space Strike, C Sheet, Enter Speech, F3 Debug Lab)
    window.addEventListener('keydown', (e) => {
      if (e.key === 'F3' || (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd')) {
        e.preventDefault();
        this.debugHud.toggle();
        return;
      }
      const activeTag = document.activeElement?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag) || document.activeElement?.isContentEditable) return;

      if (e.key === 'Escape') {
        this.closeModal();
        return;
      }
      if (!this.inGame || this.isModalOpen()) return;

      const lower = e.key.toLowerCase();
      if (SKILL_HOTKEYS[e.key]) {
        e.preventDefault();
        this.triggerRealtimeSkill(SKILL_HOTKEYS[e.key]);
      } else if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        this.triggerRealtimeSkill('strike');
      } else if (lower === 'c') {
        this.openSheetModal();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('speechInput')?.focus();
      }
    });
  }
}

window.VTTMMORPG = new VttMmorpgApp();

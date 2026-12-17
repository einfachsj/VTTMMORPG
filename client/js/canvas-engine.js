/**
 * VTTMMORPG // Full-Bleed 60–144 FPS Tactical MMO Canvas Engine
 * - Illustrated Single-Level & Seamless Multi-Chunk Battle Maps (120x90 ft Gridless)
 * - Multi-Pass Offscreen Day/Night Atmospheric Filter with Dynamic Flickering Light Pools
 * - Ultra-Smooth Exponential Interpolation (`1 - Math.exp(-22 * dtSec)`) for Remote Players & AI Monsters
 * - Zero-Latency Client-Side Prediction (WASD / Arrow Keys at 34 ft/sec + Click & Hold-to-Move Steering)
 * - Gentle Damped Camera Follow + Full Zoom & Right-Drag Pan Control
 * - Interactive Sittable Chairs/Benches, Clickable Doors & Seamless Chunk Border Transitions
 * - Realtime Enemy Ground Telegraphs (Under Tokens) + Crisp Combat Slash / Shield / Demoralize / Surge VFX (Above Tokens)
 * - True 3-State Standard Fog of War (Unexplored / Explored Dim / Active Visible) & Window Viewing Angles
 * - Interactive Debug Collision Hitbox Inspector & 3-State FoW Diagnostic Layer
 * - Strict Boundary Collision, Unified Blender 3D Tokens & World Map V2 1:1 LOD 0–4 Continuity
 */

import { resolveLodFromZoom, findNearestBattleMapAnchor, getZoomForLod } from '../shared/world/lod-system.js';
import { distanceFt } from '../shared/world/gridless-geometry.js';
import {
  computeAccurateVisibilityPolygon,
  isPointVisible,
  resolveBoundaryCollision,
  createFogExplorationGrid,
  updateFogExploration,
  FOG_STATE,
  getSceneCollisionBoxes,
  hitTestCollisionBox,
  findNearestSeat,
} from '../shared/world/fog-of-war.js';
import {
  getDayNightState,
  advanceWorldHour,
  DEFAULT_DAY_CYCLE_MINUTES,
} from '../shared/world/day-night.js';
import {
  preloadCoreTokenAssets,
  getCachedImage,
  drawRenderedToken,
  drawTokenNameplate,
  drawTokenSpeechBubble,
} from './token-renderer.js';

const PLAYER_MOVE_SPEED_FT_PER_SEC = 34;
const MOVE_STEER_THROTTLE_MS = 50; // ~20 Hz sync while moving
const RECONCILE_SNAP_DRIFT_FT = 6.0;
const RECONCILE_BLEND_RATE = 10;
const REMOTE_LERP_RATE = 22;
const CAMERA_FOLLOW_RATE = 5.8;

const MOVE_KEYS = new Set([
  'w', 'a', 's', 'd',
  'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
]);

function hexToRgba(hex, alpha) {
  if (typeof hex !== 'string') return `rgba(245, 207, 123, ${alpha})`;
  if (hex.startsWith('rgba') || hex.startsWith('rgb')) return hex;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(245, 207, 123, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    return `rgba(245, 207, 123, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function defaultVfxDurationMs(kind) {
  switch (kind) {
    case 'slash': return 260;
    case 'cleave': return 300;
    case 'shield': return 380;
    case 'demoralize': return 420;
    case 'heal': return 550;
    case 'surge': return 550;
    case 'hit': return 260;
    default: return 320;
  }
}

export class CanvasEngine {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cb = callbacks;

    this.world = null;
    this.scene = null;
    this.entities = [];
    this.combat = null;
    this.myEntityId = null;
    this.selectedTokenId = null;
    this.targetedTokenId = null;
    this.visionEnabled = true;
    this.adminMode = false;

    // Debug overlay flags (F3 Debug HUD only — invisible during normal immersive play)
    this.debugOverlays = {
      showFeetGrid: false,
      showReachRings: false,
      showWallNormals: false,
      showAoiCells: false,
      showVisibilityRays: false,
      showBoundaries: false,
      showCollisionInspector: false,
      showFogDiagnostic: false,
      lockedLod: null,
    };

    // Camera state — focused 1:1 on World Map V2's Eastern Continent (Tavern anchor: u=0.742, v=0.365)
    this.mode = 'battle'; // 'battle' | 'world'
    this.zoom = 16.0;
    this.worldCamU = 0.742;
    this.worldCamV = 0.365;
    this.globeLon = (this.worldCamU - 0.5) * Math.PI * 2;
    this.globeLat = (0.5 - this.worldCamV) * Math.PI;
    this.battleCamX = 52;
    this.battleCamY = 44;
    this.pxPerFt = 10.5;

    // 3-State Fog of War Memory Grid & Offscreen Compositor
    this._fogGrid = null;
    this._fogSceneId = '';
    this._fogCanvas = document.createElement('canvas');
    this._fogCtx = this._fogCanvas.getContext('2d');

    // Multi-Pass Offscreen Day/Night Atmospheric Lighting Compositor & Clock State
    this._lightCanvas = document.createElement('canvas');
    this._lightCtx = this._lightCanvas.getContext('2d');
    this.worldTime = {
      ...getDayNightState(21.0),
      auto: true,
      dayCycleMinutes: DEFAULT_DAY_CYCLE_MINUTES,
    };
    this.dayNightEnabled = true;

    // Interactive Hover Inspection & Chunk Transition Crossfade State
    this._hoveredCollider = null;
    this._hoveredSeat = null;
    this._chunkFadeAlpha = 0;
    this._lastTransitionLabel = '';

    // Smooth 60-144 FPS Token Interpolation, Local Prediction & Steering State
    this._renderPos = new Map(); // entityId -> { rx, ry, facingRad, movingUntilMs, swingUntilMs }
    this.keysHeld = new Set();
    this._moveTarget = null; // { x, y, bornMs }
    this._clickRipple = null; // { x, y, bornMs }
    this._isHoldSteering = false;
    this._isPanning = false;
    this._hasPointerMoved = false;
    this._localPred = {
      entityId: null,
      x: 0,
      y: 0,
      facingRad: 0,
      initialized: false,
      isMoving: false,
      wasMoving: false,
      lastMoveEndMs: 0,
      lastSentMs: 0,
      lastSentX: 0,
      lastSentY: 0,
      lastSentFacing: 0,
      blockedAccumSec: 0,
    };

    // Realtime Enemy Telegraphs & Combat VFX Queues
    this.telegraphs = [];
    this._telegraphSmooth = new Map(); // id -> { serverProgress, seenMs }
    this.vfxList = [];
    this._vfxSeenIds = new Map(); // id -> seenMs

    // Interactive Pointer, Speech Bubbles & Floating Combat Numbers
    this.pointer = {
      down: false,
      button: 0,
      startX: 0,
      startY: 0,
      x: 0,
      y: 0,
      worldX: 0,
      worldY: 0,
      draggingTokenId: null,
      moved: false,
    };
    this.speechBubbles = new Map(); // entityId -> { text, ts, ttl }
    this.floatingTexts = [];
    this._lastDoorScreenPts = [];
    this._lastAnchorScreenPts = [];
    this.fps = 60;
    this._frameCount = 0;
    this._fpsTimer = performance.now();
    this._lastLoopNowMs = performance.now();
    this.lastFrameMs = 0;

    preloadCoreTokenAssets();
    // Preload all 5 seamless chunk battlemap artworks + World Map V2 atlas for instant transitions
    getCachedImage('./assets/maps/tavern_battlemap.png');
    getCachedImage('./assets/maps/chunk_south_road.png');
    getCachedImage('./assets/maps/chunk_east_glade.png');
    getCachedImage('./assets/maps/chunk_west_brook.png');
    getCachedImage('./assets/maps/chunk_north_ridge.png');
    getCachedImage('./assets/maps/world_globe_albedo.png');

    this._bindEvents();
    this._resize();
    this._loop();
  }

  _resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const wPx = Math.max(1, Math.floor(this.width));
    const hPx = Math.max(1, Math.floor(this.height));
    this._fogCanvas.width = wPx;
    this._fogCanvas.height = hPx;
    this._lightCanvas.width = wPx;
    this._lightCanvas.height = hPx;
  }

  setWorldTime(wt) {
    if (!wt || typeof wt !== 'object') return;
    const nextHour = Number.isFinite(Number(wt.hour)) ? Number(wt.hour) : this.worldTime.hour;
    const state = getDayNightState(nextHour);
    const auto = typeof wt.auto === 'boolean' ? wt.auto : this.worldTime.auto;
    const dayCycleMinutes = Number.isFinite(Number(wt.dayCycleMinutes)) && Number(wt.dayCycleMinutes) > 0
      ? Number(wt.dayCycleMinutes)
      : (this.worldTime.dayCycleMinutes || DEFAULT_DAY_CYCLE_MINUTES);
    Object.assign(this.worldTime, state, { auto, dayCycleMinutes });
  }

  triggerChunkCrossfade(label = '') {
    this._chunkFadeAlpha = 0.85;
    this._lastTransitionLabel = String(label || '');
  }

  setWorld(world) {
    this.world = world;
    if (world?.worldTextureUrl) getCachedImage(world.worldTextureUrl);
    if (world?.imageUrl) getCachedImage(world.imageUrl);
    if (world?.imageDataUrl) getCachedImage(world.imageDataUrl);
    const primary = world?.battleMapAnchors?.find((a) => a.isPrimary) || world?.battleMapAnchors?.[0];
    if (primary) {
      this.worldCamU = primary.u;
      this.worldCamV = primary.v;
      this._syncGlobeFromUV();
    }
  }

  setScene(scene) {
    const changed = scene?.id !== this._fogSceneId;
    this.scene = scene;
    if (scene?.backgroundImage || scene?.imageUrl) {
      getCachedImage(scene.backgroundImage || scene.imageUrl);
    }
    if (scene && changed) {
      this._fogSceneId = scene.id;
      this._fogGrid = createFogExplorationGrid(scene.widthFt || 120, scene.heightFt || 90, 2.5);
      this.battleCamX = scene.safeSpawn?.x || (scene.widthFt || 120) / 2;
      this.battleCamY = scene.safeSpawn?.y || (scene.heightFt || 90) / 2;
      this._renderPos.clear();
      this._localPred.initialized = false;
      this._moveTarget = null;
      this._clickRipple = null;
      this._hoveredCollider = null;
      this._hoveredSeat = null;
      this.telegraphs = [];
      this._telegraphSmooth.clear();
      this.vfxList = [];
    }
  }

  setTelegraphs(list) {
    this.telegraphs = Array.isArray(list) ? list : [];
  }

  /**
   * Immediately snaps a token's smooth render & local prediction coordinates (used on teleport/unstuck).
   */
  snapEntityPosition(entityId, x, y) {
    if (!entityId || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const prev = this._renderPos.get(entityId);
    this._renderPos.set(entityId, {
      rx: x,
      ry: y,
      facingRad: prev?.facingRad || 0,
      movingUntilMs: 0,
      swingUntilMs: prev?.swingUntilMs || 0,
    });
    if (entityId === this.myEntityId) {
      this._localPred.x = x;
      this._localPred.y = y;
      this._localPred.lastSentX = x;
      this._localPred.lastSentY = y;
      this._moveTarget = null;
      this._localPred.isMoving = false;
      this._localPred.wasMoving = false;
    }
  }

  /**
   * Ingests a batch of realtime combat VFX events and floating combat numbers from the server (`RT_VFX`).
   * Stamps local monotonic timestamps (`performance.now()`) to avoid client/server clock skew.
   */
  addVfxBatch(vfxList = [], floatingList = []) {
    const nowMs = performance.now();

    // Prune stale dedupe records
    for (const [id, seenMs] of this._vfxSeenIds) {
      if (nowMs - seenMs > 3000) this._vfxSeenIds.delete(id);
    }

    if (Array.isArray(vfxList)) {
      for (const raw of vfxList) {
        if (!raw || typeof raw !== 'object') continue;
        if (raw.id && this._vfxSeenIds.has(raw.id)) continue;
        if (raw.id) this._vfxSeenIds.set(raw.id, nowMs);

        const kind = raw.kind || 'slash';
        const durationMs = Math.max(120, Number(raw.durationMs) || defaultVfxDurationMs(kind));
        this.vfxList.push({
          ...raw,
          kind,
          durationMs,
          localBornMs: nowMs,
        });

        // Flash crisp directional facing chevron on swinging actors
        if ((kind === 'slash' || kind === 'cleave') && raw.actorId) {
          const rp = this._renderPos.get(raw.actorId);
          if (rp) {
            rp.swingUntilMs = Math.max(rp.swingUntilMs || 0, nowMs + Math.max(320, durationMs));
            if (Number.isFinite(raw.angleRad)) rp.facingRad = raw.angleRad;
          }
          if (raw.actorId === this.myEntityId && Number.isFinite(raw.angleRad)) {
            this._localPred.facingRad = raw.angleRad;
          }
        }
      }
    }

    if (Array.isArray(floatingList)) {
      for (const f of floatingList) {
        if (!f || !f.text) continue;
        this.addFloatingText(f.x, f.y, String(f.text), f.color || '#ebd096', f.ttl);
      }
    }
  }

  /**
   * Returns the live cursor position in Battle Map Feet so `main.js` can aim keyboard skills (1–5)
   * directly toward the mouse cursor (falling back to targeted hostile monster or facing direction).
   */
  getCursorWorldFt() {
    if (this.mode === 'battle' && this._hasPointerMoved) {
      const ft = this.screenToBattleFt(this.pointer.x, this.pointer.y);
      return {
        x: Number(ft.x.toFixed(2)),
        y: Number(ft.y.toFixed(2)),
      };
    }

    const tokens = this._allBattleTokens();
    if (this.targetedTokenId) {
      const target = tokens.find((t) => t.id === this.targetedTokenId && t.alive !== false);
      if (target) {
        const rp = this._renderPos.get(target.id);
        return {
          x: Number((rp?.rx ?? target.x).toFixed(2)),
          y: Number((rp?.ry ?? target.y).toFixed(2)),
        };
      }
    }

    const viewer = this._getViewerToken(tokens);
    const vx = this._localPred.initialized ? this._localPred.x : (viewer?.x || 0);
    const vy = this._localPred.initialized ? this._localPred.y : (viewer?.y || 0);
    const facing = this._localPred.initialized
      ? this._localPred.facingRad
      : (Number.isFinite(viewer?.rt?.facingRad) ? viewer.rt.facingRad : 0);

    return {
      x: Number((vx + Math.cos(facing) * 8).toFixed(2)),
      y: Number((vy + Math.sin(facing) * 8).toFixed(2)),
    };
  }

  _syncGlobeFromUV() {
    this.globeLon = (this.worldCamU - 0.5) * Math.PI * 2;
    this.globeLat = Math.max(-1.25, Math.min(1.25, (0.5 - this.worldCamV) * Math.PI));
  }

  _syncUVFromGlobe() {
    this.worldCamU = ((((this.globeLon / (Math.PI * 2)) + 0.5) % 1) + 1) % 1;
    this.worldCamV = Math.max(0.06, Math.min(0.94, 0.5 - this.globeLat / Math.PI));
  }

  enterGlobeView(lod = 0) {
    this.mode = 'world';
    this.keysHeld.clear();
    this._moveTarget = null;
    this._isHoldSteering = false;
    this.zoom = getZoomForLod(lod);
    this._syncGlobeFromUV();
    this.cb.onLodChange?.(resolveLodFromZoom(this.zoom, { lockedLod: this.debugOverlays.lockedLod, inBattleMap: false }));
  }

  enterBattleMap(scene) {
    if (scene) this.setScene(scene);
    this.mode = 'battle';
    this.zoom = 16.0;
    const wFt = this.scene?.widthFt || 120;
    const hFt = this.scene?.heightFt || 90;
    this.pxPerFt = Math.max(7.2, Math.min(13.5, Math.min((this.width * 0.92) / wFt, (this.height * 0.88) / hFt)));
    this.battleCamX = wFt / 2;
    this.battleCamY = hFt / 2;
    this.cb.onLodChange?.(resolveLodFromZoom(this.zoom, { inBattleMap: true }));
  }

  addSpeechBubble(entityId, text, ttl = 6500) {
    if (!entityId || !text) return;
    this.speechBubbles.set(entityId, { text: String(text), ts: performance.now(), ttl });
  }

  addFloatingText(x, y, text, color = '#ebd096', ttl = 1480) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !text) return;
    const nowMs = performance.now();
    const label = String(text);
    let nearbyCount = 0;
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const prev = this.floatingTexts[i];
      if (nowMs - prev.born > 280) break;
      if (Math.hypot(prev.x - x, prev.y - y) <= 2.6) nearbyCount += 1;
    }
    const isCrit = /CRIT/i.test(label);
    const isSpecial = isCrit || /DODGED|SHIELD BLOCK|DEFEATED|DOWNED|FRIGHTENED|\+\d+\s*HP/i.test(label);
    this.floatingTexts.push({
      x,
      y,
      text: label,
      color,
      born: nowMs,
      ttl: Number.isFinite(ttl) ? ttl : (isCrit ? 1750 : 1480),
      staggerPxY: nearbyCount * 16,
      staggerPxX: nearbyCount > 0 ? ((nearbyCount % 2 === 0 ? 1 : -1) * 7) : 0,
      isCrit,
      isSpecial,
    });
  }

  screenToBattleFt(sx, sy) {
    const cx = this.width / 2;
    const cy = this.height / 2;
    return {
      x: this.battleCamX + (sx - cx) / this.pxPerFt,
      y: this.battleCamY + (sy - cy) / this.pxPerFt,
    };
  }

  battleFtToScreen(fx, fy) {
    const cx = this.width / 2;
    const cy = this.height / 2;
    return {
      x: cx + (fx - this.battleCamX) * this.pxPerFt,
      y: cy + (fy - this.battleCamY) * this.pxPerFt,
    };
  }

  _allBattleTokens() {
    if (this.combat && this.combat.status === 'active') {
      // Blend active turn-based combat tokens with peaceful/NPC tavern tokens
      const combatIds = new Set(this.combat.combatants.map((c) => c.id));
      const neutrals = this.entities.filter((e) => !combatIds.has(e.id) && e.disposition !== 'hostile' && e.kind !== 'player');
      return [...neutrals, ...this.combat.combatants.map((c) => ({ ...c, isCombatant: true }))];
    }
    return this.entities;
  }

  _getTokenDisplayPos(tok) {
    if (!tok) return { x: 0, y: 0, facingRad: 0, isMoving: false, swingUntilMs: 0 };
    const rp = this._renderPos.get(tok.id);
    if (rp) {
      return {
        x: rp.rx,
        y: rp.ry,
        facingRad: rp.facingRad,
        isMoving: rp.movingUntilMs > this._lastLoopNowMs,
        swingUntilMs: rp.swingUntilMs || 0,
      };
    }
    return {
      x: Number.isFinite(tok.x) ? tok.x : 0,
      y: Number.isFinite(tok.y) ? tok.y : 0,
      facingRad: Number.isFinite(tok.rt?.facingRad) ? tok.rt.facingRad : (tok.facingRad || 0),
      isMoving: false,
      swingUntilMs: 0,
    };
  }

  _getViewerToken(tokens) {
    if (this.combat && this.combat.status === 'active') {
      const hero = tokens.find((t) => t.team === 'party' && t.alive !== false);
      if (hero) return hero;
    }
    return tokens.find((t) => t.id === this.myEntityId)
      || tokens.find((t) => t.kind === 'player')
      || { x: this.scene?.safeSpawn?.x || 49.5, y: this.scene?.safeSpawn?.y || 51.5 };
  }

  _getViewerCoords(viewer) {
    if (!viewer) {
      return {
        x: this.scene?.safeSpawn?.x || 49.5,
        y: this.scene?.safeSpawn?.y || 51.5,
      };
    }
    if (viewer.id && viewer.id === this.myEntityId && this._localPred.initialized) {
      return { x: this._localPred.x, y: this._localPred.y };
    }
    const rp = viewer.id ? this._renderPos.get(viewer.id) : null;
    return {
      x: rp ? rp.rx : (viewer.x ?? 49.5),
      y: rp ? rp.ry : (viewer.y ?? 51.5),
    };
  }

  _isTypingElement(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
  }

  _isMovementBlockedByUi() {
    if (this._isTypingElement(document.activeElement)) return true;
    const modal = document.getElementById('modalBackdrop');
    if (modal && !modal.classList.contains('hidden')) return true;
    const startMenu = document.getElementById('startMenuOverlay');
    if (startMenu && !startMenu.classList.contains('hidden')) return true;
    return false;
  }

  _emitMoveSteer(px, py, facingRad, nowMs) {
    const sx = Number(px.toFixed(2));
    const sy = Number(py.toFixed(2));
    const sf = Number(facingRad.toFixed(3));
    this._localPred.lastSentMs = nowMs;
    this._localPred.lastSentX = sx;
    this._localPred.lastSentY = sy;
    this._localPred.lastSentFacing = sf;

    if (typeof this.cb.onMoveSteer === 'function') {
      this.cb.onMoveSteer(sx, sy, sf, this.adminMode);
    } else if (typeof this.cb.onMoveTo === 'function') {
      this.cb.onMoveTo(sx, sy, this.adminMode);
    }
  }

  _stepRealtimeMotion(nowMs, dtSec) {
    const tokens = this._allBattleTokens();
    const myTok = tokens.find((t) => t.id === this.myEntityId);
    const lerpFactor = 1 - Math.exp(-REMOTE_LERP_RATE * dtSec);
    const pred = this._localPred;

    // 1. Instant Client-Side Prediction & Smooth Server Reconciliation for Local Hero
    if (myTok) {
      if (!pred.initialized || pred.entityId !== myTok.id) {
        pred.entityId = myTok.id;
        pred.x = Number.isFinite(myTok.x) ? myTok.x : (this.scene?.safeSpawn?.x || 50);
        pred.y = Number.isFinite(myTok.y) ? myTok.y : (this.scene?.safeSpawn?.y || 50);
        pred.facingRad = Number.isFinite(myTok.rt?.facingRad) ? myTok.rt.facingRad : 0;
        pred.initialized = true;
        pred.isMoving = false;
        pred.wasMoving = false;
        pred.lastSentX = pred.x;
        pred.lastSentY = pred.y;
        pred.lastSentFacing = pred.facingRad;
        pred.blockedAccumSec = 0;
      }

      const authX = Number.isFinite(myTok.x) ? myTok.x : pred.x;
      const authY = Number.isFinite(myTok.y) ? myTok.y : pred.y;

      if (this.pointer.draggingTokenId === myTok.id) {
        pred.isMoving = false;
      } else if (myTok.alive === false) {
        this._moveTarget = null;
        pred.isMoving = false;
        const deadDrift = Math.hypot(authX - pred.x, authY - pred.y);
        if (deadDrift > RECONCILE_SNAP_DRIFT_FT) {
          pred.x = authX;
          pred.y = authY;
        } else if (deadDrift > 0.02) {
          const blend = Math.min(1, RECONCILE_BLEND_RATE * dtSec);
          pred.x += (authX - pred.x) * blend;
          pred.y += (authY - pred.y) * blend;
        }
      } else {
        // Check for hard authoritative teleport/respawn/rejection snap (> 6 ft drift)
        const preDrift = Math.hypot(authX - pred.x, authY - pred.y);
        if (preDrift > RECONCILE_SNAP_DRIFT_FT) {
          pred.x = authX;
          pred.y = authY;
          this._moveTarget = null;
          pred.blockedAccumSec = 0;
        }

        // Gather directional intent: WASD/Arrows first, else Click / Hold-to-Move target
        let wantsMove = false;
        let nx = pred.x;
        let ny = pred.y;
        let desiredFacing = pred.facingRad;

        const uiBlocked = this._isMovementBlockedByUi();
        let kx = 0;
        let ky = 0;
        if (!uiBlocked) {
          if (this.keysHeld.has('d') || this.keysHeld.has('arrowright')) kx += 1;
          if (this.keysHeld.has('a') || this.keysHeld.has('arrowleft')) kx -= 1;
          if (this.keysHeld.has('s') || this.keysHeld.has('arrowdown')) ky += 1;
          if (this.keysHeld.has('w') || this.keysHeld.has('arrowup')) ky -= 1;
        } else if (this.keysHeld.size > 0) {
          this.keysHeld.clear();
        }

        if (kx !== 0 || ky !== 0) {
          // Continuous 360-degree normalized keyboard movement at 34 ft/sec
          this._moveTarget = null;
          pred.blockedAccumSec = 0;
          const kLen = Math.hypot(kx, ky);
          const ux = kx / kLen;
          const uy = ky / kLen;
          const step = PLAYER_MOVE_SPEED_FT_PER_SEC * dtSec;
          nx = pred.x + ux * step;
          ny = pred.y + uy * step;
          desiredFacing = Math.atan2(uy, ux);
          wantsMove = true;
        } else if (this._moveTarget) {
          // Refresh hold-steering target live against camera position
          if (this._isHoldSteering && this.pointer.down && this.pointer.button === 0 && !this._isPanning) {
            const liveFt = this.screenToBattleFt(this.pointer.x, this.pointer.y);
            this._moveTarget.x = liveFt.x;
            this._moveTarget.y = liveFt.y;
          }

          const dx = this._moveTarget.x - pred.x;
          const dy = this._moveTarget.y - pred.y;
          const dist = Math.hypot(dx, dy);

          if (dist <= 0.35) {
            if (!this._isHoldSteering) this._moveTarget = null;
            wantsMove = false;
          } else {
            const step = Math.min(dist, PLAYER_MOVE_SPEED_FT_PER_SEC * dtSec);
            const ux = dx / dist;
            const uy = dy / dist;
            nx = pred.x + ux * step;
            ny = pred.y + uy * step;
            desiredFacing = Math.atan2(uy, ux);
            wantsMove = true;
          }
        }

        if (wantsMove) {
          const bounds = { widthFt: this.scene.widthFt || 120, heightFt: this.scene.heightFt || 90 };
          const resolved = resolveBoundaryCollision(
            pred.x,
            pred.y,
            nx,
            ny,
            myTok.radiusFt || 2.5,
            this.scene.walls || [],
            this.scene.obstacles || [],
            bounds,
            this.adminMode,
          );
          const movedDist = Math.hypot(resolved.x - pred.x, resolved.y - pred.y);
          pred.x = resolved.x;
          pred.y = resolved.y;
          pred.facingRad = desiredFacing;
          pred.isMoving = movedDist > 0.004;

          // Auto-clear click target when sliding stops against a wall or table
          if (this._moveTarget && !this._isHoldSteering) {
            if (movedDist < 0.02) {
              pred.blockedAccumSec += dtSec;
              if (pred.blockedAccumSec >= 0.18) {
                this._moveTarget = null;
                pred.isMoving = false;
                pred.blockedAccumSec = 0;
              }
            } else {
              pred.blockedAccumSec = 0;
            }
          }

          // Subtle reconciliation only when drift grows beyond typical RTT lag without rubber-banding
          const postDrift = Math.hypot(authX - pred.x, authY - pred.y);
          if (postDrift > RECONCILE_SNAP_DRIFT_FT) {
            pred.x = authX;
            pred.y = authY;
          } else if (postDrift > 3.8) {
            const softBlend = Math.min(0.25, RECONCILE_BLEND_RATE * dtSec * 0.25);
            pred.x += (authX - pred.x) * softBlend;
            pred.y += (authY - pred.y) * softBlend;
          }
        } else {
          pred.isMoving = false;
          // Smoothly blend any residual drift toward authoritative server coordinates at 10 * dtSec
          const idleDrift = Math.hypot(authX - pred.x, authY - pred.y);
          if (idleDrift > RECONCILE_SNAP_DRIFT_FT) {
            pred.x = authX;
            pred.y = authY;
          } else if (idleDrift > 0.02) {
            const blend = Math.min(1, RECONCILE_BLEND_RATE * dtSec);
            pred.x += (authX - pred.x) * blend;
            pred.y += (authY - pred.y) * blend;
          }
        }

        // Throttled 20 Hz server steer updates while moving + guaranteed final sync on stop
        const movedSinceSend = Math.hypot(pred.x - pred.lastSentX, pred.y - pred.lastSentY);
        const facingDelta = Math.abs(Math.atan2(
          Math.sin(pred.facingRad - pred.lastSentFacing),
          Math.cos(pred.facingRad - pred.lastSentFacing),
        ));
        if (pred.isMoving) {
          pred.lastMoveEndMs = nowMs;
          if (nowMs - pred.lastSentMs >= MOVE_STEER_THROTTLE_MS && (movedSinceSend > 0.015 || facingDelta > 0.06)) {
            this._emitMoveSteer(pred.x, pred.y, pred.facingRad, nowMs);
          }
        } else if (pred.wasMoving) {
          this._emitMoveSteer(pred.x, pred.y, pred.facingRad, nowMs);
        }
        pred.wasMoving = pred.isMoving;

        // Gentle damped camera follow toward local hero while moving (preserving zoom & right-drag pan)
        const userPanning = this._isPanning || (this.pointer.down && (this.pointer.button === 1 || this.pointer.button === 2));
        if (!userPanning && (pred.isMoving || (nowMs - pred.lastMoveEndMs < 360))) {
          const camLerp = 1 - Math.exp(-CAMERA_FOLLOW_RATE * dtSec);
          this.battleCamX += (pred.x - this.battleCamX) * camLerp;
          this.battleCamY += (pred.y - this.battleCamY) * camLerp;
        }
      }

      const prevRp = this._renderPos.get(myTok.id);
      this._renderPos.set(myTok.id, {
        rx: pred.x,
        ry: pred.y,
        facingRad: pred.facingRad,
        movingUntilMs: pred.isMoving ? nowMs + 140 : (prevRp?.movingUntilMs || 0),
        swingUntilMs: prevRp?.swingUntilMs || 0,
        lastSeenMs: nowMs,
      });
    }

    // 2. Silky Exponential Interpolation for ALL Remote Players, NPCs & Autonomous AI Monsters
    const activeIds = new Set();
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (!tok || !tok.id) continue;
      activeIds.add(tok.id);
      if (tok.id === this.myEntityId && pred.initialized) continue;

      const tx = Number.isFinite(tok.x) ? tok.x : 0;
      const ty = Number.isFinite(tok.y) ? tok.y : 0;
      let rp = this._renderPos.get(tok.id);
      if (!rp) {
        rp = {
          rx: tx,
          ry: ty,
          facingRad: Number.isFinite(tok.rt?.facingRad) ? tok.rt.facingRad : (tok.facingRad || 0),
          movingUntilMs: 0,
          swingUntilMs: 0,
          lastSeenMs: nowMs,
        };
        this._renderPos.set(tok.id, rp);
      } else {
        rp.lastSeenMs = nowMs;
        const dx = tx - rp.rx;
        const dy = ty - rp.ry;
        const dist = Math.hypot(dx, dy);
        if (dist > 25) {
          // Instant snap on teleports or respawns
          rp.rx = tx;
          rp.ry = ty;
        } else {
          rp.rx += dx * lerpFactor;
          rp.ry += dy * lerpFactor;
          if (dist > 0.14) {
            rp.facingRad = Math.atan2(dy, dx);
            rp.movingUntilMs = nowMs + 180;
          } else if (Number.isFinite(tok.rt?.facingRad)) {
            rp.facingRad = tok.rt.facingRad;
          }
        }
      }
    }

    // Clean up truly departed entity render caches after a 500ms grace TTL (prevents edge-flicker resets)
    if (this._renderPos.size > activeIds.size + 8) {
      for (const [id, rp] of this._renderPos.entries()) {
        if (!activeIds.has(id) && (nowMs - (rp.lastSeenMs || 0)) > 500) {
          this._renderPos.delete(id);
        }
      }
    }
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._resize());
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Keyboard WASD / Arrow Keys for instant 360-degree movement + 'E' to sit on nearby seats
    window.addEventListener('keydown', (e) => {
      if (this._isTypingElement(e.target) || this._isTypingElement(document.activeElement)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = String(e.key || '').toLowerCase();
      if (key === 'e') {
        if (e.repeat || this.mode !== 'battle' || this._isMovementBlockedByUi() || !this.scene) return;
        e.preventDefault();
        const viewer = this._getViewerToken(this._allBattleTokens());
        const vp = this._getViewerCoords(viewer);
        const seat = findNearestSeat(this.scene, vp.x, vp.y, 8);
        this._moveTarget = null;
        this._isHoldSteering = false;
        this.cb.onSitChair?.(seat ? seat.id : 'nearest');
        return;
      }
      if (!MOVE_KEYS.has(key)) return;
      if (this.mode !== 'battle' || this._isMovementBlockedByUi()) return;
      if (key.startsWith('arrow')) e.preventDefault();
      this.keysHeld.add(key);
    });

    window.addEventListener('keyup', (e) => {
      const key = String(e.key || '').toLowerCase();
      if (MOVE_KEYS.has(key)) this.keysHeld.delete(key);
    });

    window.addEventListener('blur', () => {
      this.keysHeld.clear();
      this._isHoldSteering = false;
      this._isPanning = false;
      this.pointer.down = false;
      this.pointer.draggingTokenId = null;
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.keysHeld.clear();
        this._isHoldSteering = false;
      }
    });

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.16 : 0.86;
      if (this.mode === 'battle') {
        const nextPx = this.pxPerFt * factor;
        this.pxPerFt = Math.max(5.5, Math.min(26, nextPx));
      } else {
        const prevLod = resolveLodFromZoom(this.zoom, { lockedLod: this.debugOverlays.lockedLod });
        this.zoom = Math.max(0.24, Math.min(14.5, this.zoom * factor));
        const lod = resolveLodFromZoom(this.zoom, { lockedLod: this.debugOverlays.lockedLod });
        // 1:1 Continuity between LOD 0 Globe and LOD 1-3 Planar V2 World Map
        if (prevLod.level === 0 && lod.level >= 1) this._syncUVFromGlobe();
        if (prevLod.level >= 1 && lod.level === 0) this._syncGlobeFromUV();
        this.cb.onLodChange?.(lod);

        // Seamless deep zoom LOD 3 -> LOD 4 straight into the Tavern Battle Map (or future anchors)
        if (this.zoom >= 11.8 && this.world) {
          const anchor = findNearestBattleMapAnchor(this.world, this.worldCamU, this.worldCamV, 0.08);
          if (anchor && anchor.available !== false) {
            this.cb.onEnterBattleMap?.(anchor.battleMapId);
          } else {
            this.zoom = 11.4;
            this.cb.onUnchartedZoom?.(this.worldCamU, this.worldCamV);
          }
        }
      }
    }, { passive: false });

    this.canvas.addEventListener('pointerdown', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      this._hasPointerMoved = true;
      this.pointer.down = true;
      this.pointer.button = e.button;
      this.pointer.startX = sx;
      this.pointer.startY = sy;
      this.pointer.x = sx;
      this.pointer.y = sy;
      this.pointer.moved = false;
      this._isPanning = false;
      this._isHoldSteering = false;

      if (this.mode === 'world') {
        const hitAnchor = this._hitTestWorldAnchor(sx, sy);
        if (hitAnchor && e.button === 0) {
          if (hitAnchor.available !== false) {
            this.cb.onEnterBattleMap?.(hitAnchor.battleMapId);
          } else {
            this.worldCamU = hitAnchor.u;
            this.worldCamV = hitAnchor.v;
            this._syncGlobeFromUV();
            this.cb.onUnchartedZoom?.(hitAnchor.u, hitAnchor.v, hitAnchor.name);
          }
          this.pointer.down = false;
        }
        return;
      }

      const ft = this.screenToBattleFt(sx, sy);
      this.pointer.worldX = ft.x;
      this.pointer.worldY = ft.y;

      // Clickable Door Badge: open/close immediately (updates Fog of War live)
      if (e.button === 0 && !e.shiftKey) {
        const hitDoor = this._hitTestDoor(sx, sy);
        if (hitDoor) {
          this.cb.onToggleDoor?.(hitDoor);
          this.pointer.down = false;
          return;
        }
      }

      // Middle click or Shift+Left click = pan camera
      if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
        this._isPanning = true;
        return;
      }

      // Right click = target monster or right-drag pan camera
      if (e.button === 2) {
        const tok = this._hitTestBattleToken(ft.x, ft.y);
        if (tok) {
          this.targetedTokenId = tok.id;
          this.cb.onSelectTarget?.(tok);
        }
        return;
      }

      // Left click on a visible Token
      const hitTok = this._hitTestBattleToken(ft.x, ft.y);
      if (hitTok) {
        this.selectedTokenId = hitTok.id;
        this.cb.onSelectToken?.(hitTok);
        if (hitTok.disposition === 'hostile' || hitTok.team === 'enemy') {
          this.targetedTokenId = hitTok.id;
        }
        if (this.adminMode) {
          this.pointer.draggingTokenId = hitTok.id;
        }
        return;
      }

      // Left click on a nearby sittable chair / stool / bench / log -> sit directly instead of walking onto it
      if (e.button === 0 && this.scene) {
        const seat = findNearestSeat(this.scene, ft.x, ft.y, 2.4);
        if (seat) {
          const viewer = this._getViewerToken(this._allBattleTokens());
          const vp = this._getViewerCoords(viewer);
          const sp = seat.seatPos || { x: seat.x, y: seat.y };
          if (distanceFt(vp.x, vp.y, sp.x, sp.y) <= 16) {
            this._moveTarget = null;
            this._isHoldSteering = false;
            this.cb.onSitChair?.(seat.id);
            this.pointer.down = false;
            return;
          }
        }
      }

      // Left click empty floor -> instant client-predicted click & hold-to-move steering
      if (e.button === 0) {
        const nowMs = performance.now();
        this._clickRipple = { x: ft.x, y: ft.y, bornMs: nowMs };
        if (this.combat && this.combat.status === 'active') {
          this.cb.onMoveTo?.(Number(ft.x.toFixed(1)), Number(ft.y.toFixed(1)), this.adminMode);
        } else {
          this._moveTarget = { x: ft.x, y: ft.y, bornMs: nowMs };
          this._localPred.blockedAccumSec = 0;
          this._isHoldSteering = true;
        }
      }
    });

    window.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const dx = sx - this.pointer.x;
      const dy = sy - this.pointer.y;
      if (Math.hypot(sx - this.pointer.startX, sy - this.pointer.startY) > 4) this.pointer.moved = true;
      this._hasPointerMoved = true;
      this.pointer.x = sx;
      this.pointer.y = sy;

      if (this.mode === 'battle') {
        const ft = this.screenToBattleFt(sx, sy);
        this.pointer.worldX = ft.x;
        this.pointer.worldY = ft.y;

        // Live seat & debug collision hitbox hover tracking
        this._hoveredSeat = this.scene ? findNearestSeat(this.scene, ft.x, ft.y, 2.4) : null;
        this._hoveredCollider = (this.scene && this.debugOverlays.showCollisionInspector)
          ? hitTestCollisionBox(this.scene, ft.x, ft.y, 0.9)
          : null;

        if (!this.pointer.down) {
          const overDoor = Boolean(this._hitTestDoor(sx, sy));
          const overTok = Boolean(this._hitTestBattleToken(ft.x, ft.y));
          let overReachableSeat = false;
          if (this._hoveredSeat) {
            const viewer = this._getViewerToken(this._allBattleTokens());
            const vp = this._getViewerCoords(viewer);
            const sp = this._hoveredSeat.seatPos || { x: this._hoveredSeat.x, y: this._hoveredSeat.y };
            overReachableSeat = distanceFt(vp.x, vp.y, sp.x, sp.y) <= 16;
          }
          if (overDoor || overTok || overReachableSeat) {
            this.canvas.style.cursor = 'pointer';
          } else if (this.debugOverlays.showCollisionInspector && this._hoveredCollider) {
            this.canvas.style.cursor = 'crosshair';
          } else {
            this.canvas.style.cursor = 'default';
          }
          return;
        }

        if (this.pointer.draggingTokenId) {
          const tok = this._allBattleTokens().find((t) => t.id === this.pointer.draggingTokenId);
          if (tok && this.scene) {
            const cur = this._getTokenDisplayPos(tok);
            const next = resolveBoundaryCollision(
              cur.x,
              cur.y,
              ft.x,
              ft.y,
              tok.radiusFt || 2.5,
              this.scene.walls || [],
              this.scene.obstacles || [],
              { widthFt: this.scene.widthFt || 120, heightFt: this.scene.heightFt || 90 },
              this.adminMode,
            );
            tok.x = Number(next.x.toFixed(2));
            tok.y = Number(next.y.toFixed(2));
            this.snapEntityPosition(tok.id, tok.x, tok.y);
          }
          return;
        }

        if (this._isHoldSteering && this.pointer.button === 0 && !e.shiftKey) {
          const nowMs = performance.now();
          this._moveTarget = { x: ft.x, y: ft.y, bornMs: this._moveTarget?.bornMs || nowMs };
          if (!this._clickRipple || nowMs - this._clickRipple.bornMs > 240) {
            this._clickRipple = { x: ft.x, y: ft.y, bornMs: nowMs };
          }
          return;
        }

        if (this.pointer.button === 1 || this.pointer.button === 2 || e.shiftKey || this._isPanning) {
          this._isPanning = true;
          this.battleCamX -= dx / this.pxPerFt;
          this.battleCamY -= dy / this.pxPerFt;
        }
      } else if (this.pointer.down) {
        const lod = resolveLodFromZoom(this.zoom, { lockedLod: this.debugOverlays.lockedLod });
        if (lod.level === 0) {
          this.globeLon -= dx * 0.0065;
          this.globeLat = Math.max(-1.25, Math.min(1.25, this.globeLat + dy * 0.0065));
          this._syncUVFromGlobe();
        } else {
          const mapW = this.width * 0.96 * this.zoom;
          const mapH = mapW * 0.5;
          this.worldCamU = (((this.worldCamU - dx / mapW) % 1) + 1) % 1;
          this.worldCamV = Math.max(0.05, Math.min(0.95, this.worldCamV - dy / mapH));
          this._syncGlobeFromUV();
        }
      }
    });

    window.addEventListener('pointerup', () => {
      if (this.pointer.draggingTokenId && this.pointer.moved) {
        const tok = this._allBattleTokens().find((t) => t.id === this.pointer.draggingTokenId);
        if (tok) {
          if (this.adminMode) this.cb.onAdminMoveToken?.(tok.id, tok.x, tok.y);
          else this._emitMoveSteer(tok.x, tok.y, this._localPred.facingRad, performance.now());
        }
      }
      this.pointer.draggingTokenId = null;
      this.pointer.down = false;
      this._isHoldSteering = false;
      this._isPanning = false;
    });
  }

  _hitTestDoor(sx, sy) {
    for (const d of this._lastDoorScreenPts) {
      if (Math.hypot(sx - d.sx, sy - d.sy) <= 18) return d.door;
    }
    return null;
  }

  _hitTestBattleToken(fx, fy) {
    const list = this._allBattleTokens();
    const viewer = this._getViewerToken(list);
    for (let i = list.length - 1; i >= 0; i--) {
      const t = list[i];
      if (!this._isTokenVisibleToViewer(t, viewer)) continue;
      const pos = this._getTokenDisplayPos(t);
      if (distanceFt(fx, fy, pos.x, pos.y) <= Math.max(3.2, (t.radiusFt || 2.5) + 0.9)) return t;
    }
    return null;
  }

  _isTokenVisibleToViewer(tok, viewer) {
    if (!this.visionEnabled || this.adminMode || !this.scene?.fogOfWar) return true;
    if (!viewer || tok.id === viewer.id || tok.kind === 'player' || tok.team === 'party') return true;
    const range = this.scene.visionRangeFt || 72;
    const vp = this._getViewerCoords(viewer);
    const tp = this._getTokenDisplayPos(tok);
    return isPointVisible(vp.x, vp.y, tp.x, tp.y, range, this.scene.walls || []);
  }

  _hitTestWorldAnchor(sx, sy) {
    for (const pt of this._lastAnchorScreenPts) {
      if (Math.hypot(sx - pt.sx, sy - pt.sy) <= 24) return pt.anchor;
    }
    return null;
  }

  _loop() {
    const nowMs = performance.now();
    const dtSec = Math.min(0.05, Math.max(0.0001, (nowMs - this._lastLoopNowMs) / 1000));
    this._lastLoopNowMs = nowMs;

    // Smoothly decay chunk arrival crossfade vignette
    if (this._chunkFadeAlpha > 0) {
      this._chunkFadeAlpha = Math.max(0, this._chunkFadeAlpha - dtSec * 3.4);
    }

    // Gently advance local world clock between server sync pulses when auto cycle is active
    if (this.worldTime && this.worldTime.auto) {
      this.worldTime.hour = advanceWorldHour(
        this.worldTime.hour,
        dtSec,
        this.worldTime.dayCycleMinutes || DEFAULT_DAY_CYCLE_MINUTES,
      );
      Object.assign(this.worldTime, getDayNightState(this.worldTime.hour));
    }

    if (this.mode === 'battle' && this.scene) {
      this._stepRealtimeMotion(nowMs, dtSec);
    }

    this._render(nowMs);
    this.lastFrameMs = Number((performance.now() - nowMs).toFixed(2));
    this._frameCount += 1;
    if (nowMs - this._fpsTimer >= 500) {
      this.fps = Math.round((this._frameCount * 1000) / (nowMs - this._fpsTimer));
      this._frameCount = 0;
      this._fpsTimer = nowMs;
    }
    requestAnimationFrame(() => this._loop());
  }

  _render(nowMs) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    if (this.mode === 'world' && this.world) {
      const lod = resolveLodFromZoom(this.zoom, { lockedLod: this.debugOverlays.lockedLod });
      if (lod.level === 0) this._renderGlobeLod0(ctx, nowMs);
      else this._renderPlanarWorldLod13(ctx, lod, nowMs);
    } else if (this.scene) {
      this._renderBattleMapLod4(ctx, nowMs);
    }
  }

  _getWorldMapImage() {
    if (!this.world) return null;
    if (this.world.mode === 'custom-image' && (this.world.imageDataUrl || this.world.imageUrl)) {
      return getCachedImage(this.world.imageDataUrl || this.world.imageUrl);
    }
    return getCachedImage(this.world.worldTextureUrl || './assets/maps/world_globe_albedo.png');
  }

  // ===========================================================================
  // LOD 0: 3D Orthographic World Map V2 Globe (1:1 UV Continuity into LOD 1-3)
  // ===========================================================================
  _renderGlobeLod0(ctx, nowMs) {
    const cx = this.width / 2;
    const cy = this.height / 2;
    const radius = Math.min(this.width, this.height) * 0.37;

    // Deep starry twilight cosmos
    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.fillStyle = 'rgba(255, 250, 235, 0.38)';
    for (let i = 0; i < 80; i++) {
      ctx.fillRect((i * 197.3) % this.width, (i * 131.7) % this.height, (i % 2) + 1, (i % 2) + 1);
    }

    // Subtle Atmosphere Halo
    const glow = ctx.createRadialGradient(cx, cy, radius * 0.92, cx, cy, radius * 1.18);
    glow.addColorStop(0, 'rgba(90, 175, 225, 0.28)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, radius * 1.18, 0, Math.PI * 2); ctx.fill();

    // Clipped World Map V2 Sphere (1:1 texture projection)
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#0a2039';
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    const tex = this._getWorldMapImage();
    if (tex) {
      // Map center UV (worldCamU, worldCamV) directly to sphere center (cx, cy)
      const drawW = radius * Math.PI * 2;
      const drawH = radius * Math.PI;
      const xBase = cx - this.worldCamU * drawW;
      const yBase = cy - this.worldCamV * drawH;
      ctx.imageSmoothingEnabled = true;
      for (let rep = -1; rep <= 1; rep++) {
        ctx.drawImage(tex, xBase + rep * drawW, yBase, drawW, drawH);
      }
    }

    // Spherical shading for tactile 3D volume
    const shade = ctx.createRadialGradient(cx - radius * 0.32, cy - radius * 0.28, radius * 0.14, cx, cy, radius);
    shade.addColorStop(0, 'rgba(255, 246, 224, 0.08)');
    shade.addColorStop(0.68, 'rgba(0, 0, 0, 0.06)');
    shade.addColorStop(1, 'rgba(3, 6, 14, 0.78)');
    ctx.fillStyle = shade;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.restore();

    // Delicate antique-gold compass rim around the globe
    ctx.strokeStyle = 'rgba(204, 163, 90, 0.48)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.stroke();

    // Project Battle Map V2 Anchors onto visible hemisphere
    this._lastAnchorScreenPts = [];
    const pulse = 1 + Math.sin(nowMs * 0.004) * 0.16;
    for (const anchor of this.world.battleMapAnchors || []) {
      const lon = (anchor.u - 0.5) * Math.PI * 2 - this.globeLon;
      const lat = (0.5 - anchor.v) * Math.PI;
      const cosC = Math.sin(this.globeLat) * Math.sin(lat) + Math.cos(this.globeLat) * Math.cos(lat) * Math.cos(lon);
      if (cosC < 0.08) continue;
      const px = cx + radius * Math.cos(lat) * Math.sin(lon);
      const py = cy - radius * (Math.cos(this.globeLat) * Math.sin(lat) - Math.sin(this.globeLat) * Math.cos(lat) * Math.cos(lon));
      this._lastAnchorScreenPts.push({ sx: px, sy: py, anchor });

      if (anchor.isPrimary) {
        ctx.strokeStyle = 'rgba(235, 208, 150, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(px, py, 13 * pulse, 0, Math.PI * 2); ctx.stroke();

        ctx.fillStyle = '#ebd096';
        ctx.beginPath(); ctx.arc(px, py, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#080b12'; ctx.lineWidth = 2; ctx.stroke();

        ctx.font = '600 12px Inter, sans-serif';
        ctx.fillStyle = '#fef3c7';
        ctx.fillText(`🏮 ${anchor.name}`, px + 14, py + 4);
      } else {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.beginPath(); ctx.arc(px, py, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // ===========================================================================
  // LOD 1–3: 1:1 Continuous World Map V2 Continent -> Region -> Local Zoom
  // ===========================================================================
  _renderPlanarWorldLod13(ctx, lod, nowMs) {
    const cx = this.width / 2;
    const cy = this.height / 2;
    const mapW = this.width * 0.96 * this.zoom;
    const mapH = mapW * 0.5;
    const left = cx - this.worldCamU * mapW;
    const top = cy - this.worldCamV * mapH;

    ctx.fillStyle = '#071525';
    ctx.fillRect(0, 0, this.width, this.height);

    // 1:1 World Map V2 seamless horizontal wrap (zero texture swap across LOD 0 -> 1 -> 2 -> 3)
    const tex = this._getWorldMapImage();
    if (tex) {
      ctx.imageSmoothingEnabled = true;
      for (let rep = -1; rep <= 1; rep++) {
        ctx.drawImage(tex, left + rep * mapW, top, mapW, mapH);
      }
    }

    // Subtle cartographic region labels (LOD 1-2)
    if (lod.level <= 2) {
      ctx.font = '600 11px Georgia, serif';
      ctx.textAlign = 'center';
      for (const reg of this.world.regions || []) {
        const rx = left + reg.u * mapW;
        const ry = top + reg.v * mapH - 18;
        ctx.fillStyle = 'rgba(6, 10, 16, 0.72)';
        ctx.fillText(reg.name, rx + 1, ry + 1);
        ctx.fillStyle = 'rgba(235, 208, 150, 0.78)';
        ctx.fillText(reg.name, rx, ry);
      }
      ctx.textAlign = 'left';
    }

    // Primary Tavern Battle Map Portal (1:1 exact V2 continent spot)
    this._lastAnchorScreenPts = [];
    const pulse = 1 + Math.sin(nowMs * 0.004) * 0.14;
    for (const anchor of this.world.battleMapAnchors || []) {
      const sx = left + anchor.u * mapW;
      const sy = top + anchor.v * mapH;
      this._lastAnchorScreenPts.push({ sx, sy, anchor });

      if (anchor.isPrimary) {
        const ringR = (lod.level >= 3 ? 22 : 14) * pulse;
        ctx.strokeStyle = 'rgba(235, 208, 150, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(sx, sy, ringR, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(204, 163, 90, 0.22)';
        ctx.fill();

        ctx.fillStyle = '#ebd096';
        ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.fill();

        ctx.font = '700 12px Inter, sans-serif';
        ctx.fillStyle = '#080b12';
        ctx.fillText(`🏮 ${anchor.name}`, sx + ringR + 8, sy + 5);
        ctx.fillStyle = '#fef3c7';
        ctx.fillText(`🏮 ${anchor.name}`, sx + ringR + 7, sy + 4);
      } else if (lod.level >= 2) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(sx, sy, 6, 0, Math.PI * 2); ctx.stroke();
        ctx.font = '500 10px Inter, sans-serif';
        ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
        ctx.fillText(`${anchor.name}`, sx + 10, sy + 3);
      }
    }
  }

  // ===========================================================================
  // LOD 4: Illustrated Battle Map + Day/Night Filter + Combat VFX + 3-State FoW
  // ===========================================================================
  _renderBattleMapLod4(ctx, nowMs) {
    const s = this.scene;
    const wFt = s.widthFt || 120;
    const hFt = s.heightFt || 90;
    const tl = this.battleFtToScreen(0, 0);
    const mapPxW = wFt * this.pxPerFt;
    const mapPxH = hFt * this.pxPerFt;

    ctx.fillStyle = '#05080c';
    ctx.fillRect(0, 0, this.width, this.height);

    // Layer 0: Illustrated Battle Map Artwork (100% Gridless)
    const bgImg = getCachedImage(s.backgroundImage || s.imageUrl);
    if (bgImg) {
      ctx.drawImage(bgImg, tl.x, tl.y, mapPxW, mapPxH);
    } else {
      ctx.fillStyle = s.backgroundColor || '#131917';
      ctx.fillRect(tl.x, tl.y, mapPxW, mapPxH);
    }

    // Layer 0.25: Multi-Pass Offscreen Day/Night Atmospheric Filter + Dynamic Light Pools
    this._renderDayNightFilter(ctx, tl, mapPxW, mapPxH, nowMs);

    // Optional F3 10-ft Reference Lines
    if (this.debugOverlays.showFeetGrid) {
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      for (let fx = 10; fx < wFt; fx += 10) {
        const p = this.battleFtToScreen(fx, 0);
        ctx.beginPath(); ctx.moveTo(p.x, tl.y); ctx.lineTo(p.x, tl.y + mapPxH); ctx.stroke();
      }
      for (let fy = 10; fy < hFt; fy += 10) {
        const p = this.battleFtToScreen(0, fy);
        ctx.beginPath(); ctx.moveTo(tl.x, p.y); ctx.lineTo(tl.x + mapPxW, p.y); ctx.stroke();
      }
    }

    // Compute Live 2D Visibility Polygon from Smooth Predicted Viewer Position
    const tokens = this._allBattleTokens();
    const viewer = this._getViewerToken(tokens);
    const viewerPos = this._getViewerCoords(viewer);
    let visPoly = null;
    if (this.visionEnabled && !this.adminMode && (s.fogOfWar || s.ambientLight === 'dark')) {
      const rangeFt = s.visionRangeFt || 72;
      visPoly = computeAccurateVisibilityPolygon(viewerPos.x, viewerPos.y, rangeFt, s.walls || [], 120);
      if (this._fogGrid && visPoly.length >= 3) {
        updateFogExploration(this._fogGrid, viewerPos.x, viewerPos.y, visPoly);
      }
    }

    // Layer 0.6: Subtle Inviting Highlight Ring for Hovered Sittable Chairs & Benches (Under Tokens)
    this._renderHoveredSeatHighlight(ctx, viewerPos, nowMs);

    // Layer 0.7: Delicate Animated Golden Floor Ripple Ring for Click-to-Move Destination
    this._renderClickMoveRipple(ctx, nowMs);

    // Layer 0.8: Enemy Ground Telegraphs (STRICTLY UNDER Tokens!)
    this._renderEnemyTelegraphs(ctx, nowMs, viewerPos);

    // Layer 1: Rendered Tokens at Silky-Smooth Interpolated / Predicted Coordinates (Deterministically Y-Sorted!)
    const activeTurnId = this.combat?.status === 'active' ? this.combat.combatants[this.combat.turnIndex]?.id : null;
    const visibleEntries = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (!tok || !tok.id) continue;
      if (!this._isTokenVisibleToViewer(tok, viewer)) continue;
      const dispPos = this._getTokenDisplayPos(tok);
      const p = this.battleFtToScreen(dispPos.x, dispPos.y);
      const rPx = Math.max(12, (tok.radiusFt || 2.5) * this.pxPerFt * 1.12);
      visibleEntries.push({ tok, dispPos, p, rPx });
    }
    visibleEntries.sort((a, b) => {
      const dy = a.dispPos.y - b.dispPos.y;
      if (Math.abs(dy) > 0.01) return dy;
      return String(a.tok.id).localeCompare(String(b.tok.id));
    });

    for (let i = 0; i < visibleEntries.length; i++) {
      const { tok, dispPos, p, rPx } = visibleEntries[i];

      if (this.debugOverlays.showReachRings) {
        ctx.strokeStyle = 'rgba(204, 163, 90, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, ((tok.radiusFt || 2.5) + 5) * this.pxPerFt, 0, Math.PI * 2); ctx.stroke();
      }

      if (tok.id === activeTurnId) {
        ctx.strokeStyle = '#ebd096';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, rPx + 6, 0, Math.PI * 2); ctx.stroke();
      }
      if (tok.id === this.targetedTokenId) {
        const targetPulse = 1 + Math.sin(nowMs * 0.008) * 0.05;
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.92)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.arc(p.x, p.y, (rPx + 7) * targetPulse, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.save();
      if (tok.alive === false) ctx.globalAlpha = 0.35;
      drawRenderedToken(ctx, tok, p.x, p.y, rPx, nowMs, {
        facingRad: dispPos.facingRad,
        showFacing: dispPos.isMoving || dispPos.swingUntilMs > nowMs,
      });

      // Small crisp Seated Badge on top-right of token rim when seated on a chair/bench
      if (tok.seatedOn) {
        const bx = p.x + rPx * 0.72;
        const by = p.y - rPx * 0.72;
        const br = Math.max(8, Math.min(11, rPx * 0.38));
        ctx.fillStyle = 'rgba(10, 18, 28, 0.92)';
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.88)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = `${Math.round(br * 1.12)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🪑', bx, by + 0.5);
      }
      ctx.restore();
    }

    // Layer 1.5: Crisp Combat Swing & Skill Animations (ABOVE Tokens!)
    this._renderCombatVfx(ctx, nowMs);

    // Layer 2: True 3-State Standard Fog of War Compositing (Unexplored / Explored Dim / Active Visible)
    if (visPoly && visPoly.length >= 3) {
      this._renderStandardFogOfWar(ctx, tl, mapPxW, mapPxH, visPoly);
    }

    // Layer 2.4: Optional 3-State FoW Diagnostic Overlay (ABOVE Fog of War)
    if (this.debugOverlays.showFogDiagnostic) {
      const diagPoly = visPoly || computeAccurateVisibilityPolygon(
        viewerPos.x,
        viewerPos.y,
        s.visionRangeFt || 72,
        s.walls || [],
        120,
      );
      this._renderFogDiagnosticLayer(ctx, tl, diagPoly);
    }

    // Layer 2.6: Interactive Debug Collision Hitbox & Boundary Outlines
    if (
      this.debugOverlays.showCollisionInspector
      || this.debugOverlays.showBoundaries
      || this.debugOverlays.showWallNormals
    ) {
      this._renderCollisionInspector(ctx, s);
    }

    // Layer 2.8: Seamless Chunk Edge-Portal Directional Hints (within 14 ft of open borders)
    if (s.chunkCoords) {
      this._renderChunkEdgeHints(ctx, s, viewerPos, nowMs);
    }

    // Layer 3: Interactive Clickable Door Badges (Always crisp above FoW)
    this._lastDoorScreenPts = [];
    for (const w of s.walls || []) {
      if (w.type !== 'door') continue;
      const mx = (w.x1 + w.x2) / 2;
      const my = (w.y1 + w.y2) / 2;
      const dp = this.battleFtToScreen(mx, my);
      this._lastDoorScreenPts.push({ sx: dp.x, sy: dp.y, door: w });

      // Only show door badge when within explored/nearby area or in GM mode
      if (!this.adminMode && distanceFt(viewerPos.x, viewerPos.y, mx, my) > 58) continue;
      ctx.save();
      ctx.fillStyle = w.open ? 'rgba(20, 60, 38, 0.88)' : 'rgba(18, 22, 32, 0.90)';
      ctx.strokeStyle = w.open ? 'rgba(74, 222, 128, 0.78)' : 'rgba(235, 208, 150, 0.75)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(dp.x, dp.y, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(w.open ? '🔓' : '🚪', dp.x, dp.y + 0.5);
      ctx.restore();
    }

    // Layer 4: Crisp Readable Nameplates + HP Bars + Lobby Speech Bubbles ABOVE Fog of War
    for (let i = 0; i < visibleEntries.length; i++) {
      const { tok, p, rPx } = visibleEntries[i];
      if (visibleEntries.length < 80 || tok.kind !== 'bot') {
        drawTokenNameplate(ctx, tok, p.x, p.y, rPx);
      }
      const bubble = this.speechBubbles.get(tok.id);
      if (bubble) {
        if (nowMs - bubble.ts > bubble.ttl) this.speechBubbles.delete(tok.id);
        else drawTokenSpeechBubble(ctx, bubble, p.x, p.y, rPx, nowMs);
      }
    }

    // Optional F3 Visibility Rays Debug
    if (this.debugOverlays.showVisibilityRays && visPoly) {
      const vp = this.battleFtToScreen(viewerPos.x, viewerPos.y);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 1;
      for (const pt of visPoly) {
        const sp = this.battleFtToScreen(pt.x, pt.y);
        ctx.beginPath(); ctx.moveTo(vp.x, vp.y); ctx.lineTo(sp.x, sp.y); ctx.stroke();
      }
    }

    // Layer 5: Crisp Floating Combat & Damage Numbers
    this._renderFloatingTexts(ctx, nowMs);

    // Layer 5.5: Interactive Hitbox Inspector Hover Card (Topmost above UI markers)
    if (this.debugOverlays.showCollisionInspector && this._hoveredCollider) {
      this._renderInspectorTooltip(ctx, this._hoveredCollider);
    }

    // Layer 6: Smooth Brief Chunk Arrival Crossfade Vignette & Arrival Banner
    if (this._chunkFadeAlpha > 0.005) {
      this._renderChunkCrossfade(ctx);
    }
  }

  // ===========================================================================
  // Click-to-Move Golden Floor Ripple Ring
  // ===========================================================================
  _renderClickMoveRipple(ctx, nowMs) {
    if (this._clickRipple) {
      const age = (nowMs - this._clickRipple.bornMs) / 620;
      if (age >= 1) {
        this._clickRipple = null;
      } else {
        const p = this.battleFtToScreen(this._clickRipple.x, this._clickRipple.y);
        const ease = 1 - Math.pow(1 - age, 2.2);
        const alpha = (1 - age) * 0.85;
        const outerR = (0.6 + ease * 2.1) * this.pxPerFt;
        const innerR = (0.3 + ease * 1.1) * this.pxPerFt;

        ctx.save();
        ctx.strokeStyle = `rgba(245, 207, 123, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.8 * (1 - age * 0.45);
        ctx.beginPath();
        ctx.arc(p.x, p.y, outerR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(254, 243, 199, ${(alpha * 0.65).toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, innerR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Delicate persistent destination beacon while gliding to a click waypoint
    if (this._moveTarget && !this._isHoldSteering) {
      const p = this.battleFtToScreen(this._moveTarget.x, this._moveTarget.y);
      const pulse = 0.85 + Math.sin(nowMs * 0.01) * 0.15;
      const r = 0.65 * this.pxPerFt * pulse;

      ctx.save();
      ctx.strokeStyle = 'rgba(245, 207, 123, 0.52)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(245, 207, 123, 0.72)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // ===========================================================================
  // Enemy Ground Telegraphs (Razor-Clear Crimson Attack Radii Under Tokens)
  // ===========================================================================
  _renderEnemyTelegraphs(ctx, nowMs, viewerPos) {
    if (!Array.isArray(this.telegraphs) || this.telegraphs.length === 0) {
      if (this._telegraphSmooth.size > 0) this._telegraphSmooth.clear();
      return;
    }

    const activeTeleIds = new Set();
    const walls = this.scene?.walls || [];
    const rangeCheck = this.scene?.visionRangeFt || 72;

    for (let i = 0; i < this.telegraphs.length; i++) {
      const t = this.telegraphs[i];
      if (!t || !Number.isFinite(t.x) || !Number.isFinite(t.y)) continue;

      // Anchor smoothly to interpolated entity position when close
      let ox = t.x;
      let oy = t.y;
      if (t.entityId) {
        const rp = this._renderPos.get(t.entityId);
        if (rp && Math.hypot(rp.rx - t.x, rp.ry - t.y) <= 4.0) {
          ox = rp.rx;
          oy = rp.ry;
        }
      }

      if (this.visionEnabled && !this.adminMode && this.scene?.fogOfWar) {
        if (!isPointVisible(viewerPos.x, viewerPos.y, ox, oy, rangeCheck, walls)) continue;
      }

      // Smooth 60-144 FPS progress interpolation between 20 Hz server ticks
      const rawProg = Math.max(0, Math.min(1, Number(t.progress) || 0));
      let prog = rawProg;
      if (t.id) {
        activeTeleIds.add(t.id);
        let rec = this._telegraphSmooth.get(t.id);
        if (!rec || Math.abs(rawProg - rec.serverProgress) > 0.0005) {
          rec = { serverProgress: rawProg, seenMs: nowMs };
          this._telegraphSmooth.set(t.id, rec);
        } else {
          const extraSec = Math.min(0.06, Math.max(0, (nowMs - rec.seenMs) / 1000));
          prog = Math.min(1, rawProg + extraSec / 0.85);
        }
      }

      const p = this.battleFtToScreen(ox, oy);
      const rangePx = Math.max(12, (Number(t.rangeFt) || 8.5) * this.pxPerFt);
      const arcDeg = Math.max(10, Math.min(360, Number(t.arcDeg) || 110));
      const isFullCircle = arcDeg >= 359;
      const halfArc = ((arcDeg * Math.PI) / 180) * 0.5;
      const angle = Number(t.angleRad) || 0;
      const startA = angle - halfArc;
      const endA = angle + halfArc;
      const innerR = Math.max(2, rangePx * prog);

      ctx.save();

      // 1. Outer translucent crimson attack radius wedge
      ctx.beginPath();
      if (isFullCircle) {
        ctx.arc(p.x, p.y, rangePx, 0, Math.PI * 2);
      } else {
        ctx.moveTo(p.x, p.y);
        ctx.arc(p.x, p.y, rangePx, startA, endA);
        ctx.closePath();
      }
      ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
      ctx.fill();

      // 2. Expanding inner fill wedge (radius = rangeFt * progress)
      ctx.beginPath();
      if (isFullCircle) {
        ctx.arc(p.x, p.y, innerR, 0, Math.PI * 2);
      } else {
        ctx.moveTo(p.x, p.y);
        ctx.arc(p.x, p.y, innerR, startA, endA);
        ctx.closePath();
      }
      ctx.fillStyle = 'rgba(239, 68, 68, 0.48)';
      ctx.fill();

      // Leading edge wavefront arc on the expanding inner wedge
      ctx.strokeStyle = 'rgba(254, 202, 202, 0.82)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (isFullCircle) ctx.arc(p.x, p.y, innerR, 0, Math.PI * 2);
      else ctx.arc(p.x, p.y, innerR, startA, endA);
      ctx.stroke();

      // 3. Crisp crimson perimeter arc & cone boundary rays (brightens right before strike impact)
      const imminent = prog >= 0.82;
      ctx.strokeStyle = imminent ? 'rgba(254, 226, 226, 0.96)' : 'rgba(239, 68, 68, 0.92)';
      ctx.lineWidth = imminent ? 2.4 : 1.9;
      ctx.beginPath();
      if (isFullCircle) {
        ctx.arc(p.x, p.y, rangePx, 0, Math.PI * 2);
      } else {
        ctx.moveTo(p.x, p.y);
        ctx.arc(p.x, p.y, rangePx, startA, endA);
        ctx.closePath();
      }
      ctx.stroke();

      ctx.restore();
    }

    for (const id of this._telegraphSmooth.keys()) {
      if (!activeTeleIds.has(id)) this._telegraphSmooth.delete(id);
    }
  }

  // ===========================================================================
  // Crisp Combat Swing & Skill VFX (Layer Above Tokens)
  // ===========================================================================
  _renderCombatVfx(ctx, nowMs) {
    if (!Array.isArray(this.vfxList) || this.vfxList.length === 0) return;

    const alive = [];
    for (let i = 0; i < this.vfxList.length; i++) {
      const v = this.vfxList[i];
      if (!v) continue;
      if (!Number.isFinite(v.localBornMs)) v.localBornMs = nowMs;
      const dur = Math.max(120, Number(v.durationMs) || defaultVfxDurationMs(v.kind));
      const elapsed = nowMs - v.localBornMs;
      if (elapsed >= dur) continue;
      alive.push(v);

      const t = Math.max(0, Math.min(1, elapsed / dur));
      const kind = v.kind || 'slash';

      if (kind === 'slash' || kind === 'cleave') {
        this._drawSlashVfx(ctx, v, t, kind === 'cleave');
      } else if (kind === 'shield') {
        this._drawShieldVfx(ctx, v, t);
      } else if (kind === 'demoralize') {
        this._drawDemoralizeVfx(ctx, v, t);
      } else if (kind === 'heal' || kind === 'surge') {
        this._drawHealVfx(ctx, v, t);
      } else if (kind === 'hit') {
        this._drawHitSparkVfx(ctx, v, t);
      }
    }
    this.vfxList = alive;
  }

  _resolveVfxOrigin(v, preferTarget = false) {
    let x = Number.isFinite(v.x) ? v.x : 0;
    let y = Number.isFinite(v.y) ? v.y : 0;
    const trackId = preferTarget ? (v.targetId || v.actorId) : v.actorId;
    if (trackId) {
      const rp = this._renderPos.get(trackId);
      if (rp && Math.hypot(rp.rx - x, rp.ry - y) <= 5.5) {
        x = rp.rx;
        y = rp.ry;
      }
    }
    return this.battleFtToScreen(x, y);
  }

  _drawSlashVfx(ctx, v, t, isCleave) {
    const p = this._resolveVfxOrigin(v, false);
    const rangePx = Math.max(14, (Number(v.rangeFt) || (isCleave ? 10.5 : 8.5)) * this.pxPerFt);
    const arcRad = ((Math.max(20, Math.min(350, Number(v.arcDeg) || (isCleave ? 170 : 115)))) * Math.PI) / 180;
    const centerA = Number(v.angleRad) || 0;
    const startA = centerA - arcRad * 0.5;
    const endA = centerA + arcRad * 0.5;

    const sweepPhase = Math.min(1, t / 0.72);
    const easeOut = 1 - Math.pow(1 - sweepPhase, 3);
    const currA = startA + arcRad * easeOut;
    const trailArc = arcRad * (isCleave ? 0.68 : 0.56) * (1 - t * 0.35);
    const trailStartA = Math.max(startA, currA - trailArc);
    const fade = t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.4);
    const baseHex = v.color || (isCleave ? '#fb923c' : '#f5cf7b');

    ctx.save();

    // 1. Translucent strike radius flash so the player immediately sees the exact hit cone
    const flashAlpha = (isCleave ? 0.24 : 0.19) * (1 - t);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.arc(p.x, p.y, rangePx, startA, endA);
    ctx.closePath();
    ctx.fillStyle = hexToRgba(baseHex, flashAlpha.toFixed(3));
    ctx.fill();

    ctx.strokeStyle = hexToRgba(baseHex, (0.58 * (1 - t)).toFixed(3));
    ctx.lineWidth = isCleave ? 2.0 : 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rangePx, startA, endA);
    ctx.stroke();

    // 2. Sweeping glowing crescent blade ribbon
    if (currA > trailStartA + 0.02 && fade > 0.01) {
      const innerR = rangePx * (isCleave ? 0.50 : 0.60);
      const outerR = rangePx * 1.03;

      ctx.beginPath();
      ctx.arc(p.x, p.y, outerR, trailStartA, currA);
      ctx.arc(p.x, p.y, innerR, currA, trailStartA, true);
      ctx.closePath();

      const grad = ctx.createRadialGradient(p.x, p.y, innerR * 0.85, p.x, p.y, outerR);
      grad.addColorStop(0, hexToRgba(baseHex, 0));
      grad.addColorStop(0.55, hexToRgba(baseHex, (0.48 * fade).toFixed(3)));
      grad.addColorStop(0.88, `rgba(255, 248, 225, ${(0.88 * fade).toFixed(3)})`);
      grad.addColorStop(1, hexToRgba(baseHex, (0.25 * fade).toFixed(3)));
      ctx.fillStyle = grad;
      ctx.fill();

      // Razor-sharp warm antique gold / white leading blade glint edge
      ctx.strokeStyle = `rgba(255, 253, 244, ${(0.96 * fade).toFixed(3)})`;
      ctx.lineWidth = isCleave ? 3.2 : 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(p.x, p.y, outerR * 0.99, Math.max(trailStartA, currA - arcRad * 0.34), currA);
      ctx.stroke();

      // Secondary inner shock arc for Power Cleave
      if (isCleave) {
        ctx.strokeStyle = hexToRgba(baseHex, (0.8 * fade).toFixed(3));
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rangePx * 0.76, trailStartA, currA);
        ctx.stroke();
      }

      // Bright blade-tip spark glint
      const tipX = p.x + Math.cos(currA) * outerR;
      const tipY = p.y + Math.sin(currA) * outerR;
      const glintR = (isCleave ? 9 : 7) * fade;
      const sparkGrad = ctx.createRadialGradient(tipX, tipY, 0.5, tipX, tipY, glintR);
      sparkGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.98 * fade).toFixed(3)})`);
      sparkGrad.addColorStop(0.5, hexToRgba(baseHex, (0.65 * fade).toFixed(3)));
      sparkGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sparkGrad;
      ctx.beginPath();
      ctx.arc(tipX, tipY, glintR, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawShieldVfx(ctx, v, t) {
    const p = this._resolveVfxOrigin(v, false);
    const ease = 1 - Math.pow(1 - t, 3);
    const fade = 1 - Math.pow(t, 1.8);
    const maxR = Math.max(26, (Number(v.rangeFt) || 4.2) * this.pxPerFt * 1.15);
    const curR = maxR * (0.45 + 0.55 * ease);

    ctx.save();
    // Translucent cyan dome fill
    const domeGrad = ctx.createRadialGradient(p.x, p.y, curR * 0.15, p.x, p.y, curR);
    domeGrad.addColorStop(0, `rgba(56, 189, 248, ${(0.05 * fade).toFixed(3)})`);
    domeGrad.addColorStop(0.7, `rgba(56, 189, 248, ${(0.22 * fade).toFixed(3)})`);
    domeGrad.addColorStop(1, `rgba(186, 230, 253, ${(0.48 * fade).toFixed(3)})`);
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, curR, 0, Math.PI * 2);
    ctx.fill();

    // Outer bright cyan protective rim
    ctx.strokeStyle = `rgba(125, 211, 252, ${(0.95 * fade).toFixed(3)})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, curR, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating hexagonal runic ring
    const rot = t * 1.6;
    const runeR = curR * 0.78;
    ctx.strokeStyle = `rgba(224, 242, 254, ${(0.82 * fade).toFixed(3)})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = rot + (i * Math.PI) / 3;
      const rx = p.x + Math.cos(a) * runeR;
      const ry = p.y + Math.sin(a) * runeR;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  _drawDemoralizeVfx(ctx, v, t) {
    const p = this._resolveVfxOrigin(v, Boolean(v.targetId));
    const ease = 1 - Math.pow(1 - t, 2.6);
    const fade = 1 - t;
    const maxFt = v.targetId ? 9.0 : Math.min(13.0, Number(v.rangeFt) || 12.0);
    const outerR = Math.max(18, (1.4 + ease * maxFt) * this.pxPerFt);
    const innerR = outerR * 0.68;

    ctx.save();
    // Optional brief violet intimidation pulse line from actor to target
    if (v.actorId && v.targetId && t < 0.55) {
      const arp = this._renderPos.get(v.actorId);
      if (arp) {
        const ap = this.battleFtToScreen(arp.rx, arp.ry);
        ctx.strokeStyle = `rgba(192, 132, 252, ${(0.62 * (1 - t / 0.55)).toFixed(3)})`;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(ap.x, ap.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Expanding violet shockwave halo
    const grad = ctx.createRadialGradient(p.x, p.y, innerR * 0.6, p.x, p.y, outerR);
    grad.addColorStop(0, 'rgba(192, 132, 252, 0)');
    grad.addColorStop(0.75, `rgba(168, 85, 247, ${(0.28 * fade).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(192, 132, 252, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, outerR, 0, Math.PI * 2);
    ctx.fill();

    // Primary outer shockwave ring
    ctx.strokeStyle = `rgba(192, 132, 252, ${(0.95 * fade).toFixed(3)})`;
    ctx.lineWidth = 2.6 * (1 - t * 0.4);
    ctx.beginPath();
    ctx.arc(p.x, p.y, outerR, 0, Math.PI * 2);
    ctx.stroke();

    // Secondary crisp lavender inner wave
    ctx.strokeStyle = `rgba(233, 213, 255, ${(0.78 * fade).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, innerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _drawHealVfx(ctx, v, t) {
    const p = this._resolveVfxOrigin(v, false);
    const ease = 1 - Math.pow(1 - t, 2.4);
    const fade = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);
    const maxR = Math.max(28, (Number(v.rangeFt) || 15) * this.pxPerFt);
    const curR = maxR * (0.2 + 0.8 * ease);

    ctx.save();
    // Soft expanding emerald aura floor glow
    const grad = ctx.createRadialGradient(p.x, p.y, curR * 0.2, p.x, p.y, curR);
    grad.addColorStop(0, `rgba(74, 222, 128, ${(0.04 * fade).toFixed(3)})`);
    grad.addColorStop(0.78, `rgba(74, 222, 128, ${(0.20 * fade).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(74, 222, 128, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, curR, 0, Math.PI * 2);
    ctx.fill();

    // Expanding crisp emerald perimeter ring
    ctx.strokeStyle = `rgba(134, 239, 172, ${(0.86 * (1 - t)).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, curR, 0, Math.PI * 2);
    ctx.stroke();

    // 12 deterministic rising emerald & warm-white sparkle motes
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12 + t * 0.4;
      const distRatio = 0.25 + ((i * 37) % 10) * 0.068;
      const dist = curR * distRatio;
      const rise = t * (20 + (i % 4) * 7);
      const sx = p.x + Math.cos(a) * dist;
      const sy = p.y + Math.sin(a) * dist - rise;
      const sparkleAlpha = fade * (0.6 + 0.4 * Math.sin(t * 14 + i));
      const sz = 2.6 + (i % 3) * 1.1;

      ctx.strokeStyle = i % 3 === 0
        ? `rgba(254, 249, 195, ${sparkleAlpha.toFixed(3)})`
        : `rgba(134, 239, 172, ${sparkleAlpha.toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sx - sz, sy);
      ctx.lineTo(sx + sz, sy);
      ctx.moveTo(sx, sy - sz);
      ctx.lineTo(sx, sy + sz);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawHitSparkVfx(ctx, v, t) {
    const p = this._resolveVfxOrigin(v, true);
    const fade = 1 - t;
    const baseHex = v.color || '#facc15';
    const isCrit = baseHex.toLowerCase() === '#facc15';
    const maxBurstPx = (isCrit ? 28 : 19) * (this.pxPerFt / 10.5);
    const angle = Number(v.angleRad) || 0;

    ctx.save();
    // Brief white-hot impact flash core
    if (t < 0.45) {
      const flashAlpha = (1 - t / 0.45) * 0.92;
      const coreR = (isCrit ? 12 : 8) * (1 - t * 0.5);
      const cg = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, coreR);
      cg.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha.toFixed(3)})`);
      cg.addColorStop(1, hexToRgba(baseHex, 0));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(p.x, p.y, coreR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Expanding tiny impact ring
    ctx.strokeStyle = hexToRgba(baseHex, (0.85 * fade).toFixed(3));
    ctx.lineWidth = isCrit ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4 + maxBurstPx * 0.72 * t, 0, Math.PI * 2);
    ctx.stroke();

    // Radial directional spark streaks
    const count = isCrit ? 10 : 7;
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const rayA = angle + (i * Math.PI * 2) / count + ((i % 2) * 0.16);
      const r0 = maxBurstPx * (0.22 + t * 0.55);
      const r1 = maxBurstPx * (0.48 + t * 0.95);
      ctx.strokeStyle = i % 2 === 0
        ? `rgba(255, 252, 240, ${(0.95 * fade).toFixed(3)})`
        : hexToRgba(baseHex, (0.9 * fade).toFixed(3));
      ctx.lineWidth = isCrit ? 2.1 : 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(rayA) * r0, p.y + Math.sin(rayA) * r0);
      ctx.lineTo(p.x + Math.cos(rayA) * r1, p.y + Math.sin(rayA) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ===========================================================================
  // Crisp Floating Damage & Combat Numbers (Topmost Layer)
  // ===========================================================================
  _renderFloatingTexts(ctx, nowMs) {
    this.floatingTexts = this.floatingTexts.filter((f) => nowMs - f.born < f.ttl);
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const f = this.floatingTexts[i];
      const age = Math.max(0, Math.min(1, (nowMs - f.born) / f.ttl));
      const easeRise = 1 - Math.pow(1 - age, 2);
      const sp = this.battleFtToScreen(f.x, f.y);
      const drawX = sp.x + (f.staggerPxX || 0);
      const drawY = sp.y - 18 - (f.staggerPxY || 0) - easeRise * 34;

      // Crisp pop-in scale on spawn (punchier on CRITs)
      const popPhase = Math.min(1, (nowMs - f.born) / 140);
      const popScale = f.isCrit
        ? (1.38 - 0.38 * popPhase)
        : (f.isSpecial ? (1.18 - 0.18 * popPhase) : (1.08 - 0.08 * popPhase));

      ctx.save();
      ctx.globalAlpha = age < 0.7 ? 1 : Math.max(0, 1 - Math.pow((age - 0.7) / 0.3, 1.5));
      ctx.translate(drawX, drawY);
      ctx.scale(popScale, popScale);
      ctx.font = f.isCrit
        ? '800 15px Inter, sans-serif'
        : (f.isSpecial ? '700 13px Inter, sans-serif' : '700 12.5px Inter, sans-serif');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(4, 7, 13, 0.94)';
      ctx.lineWidth = f.isCrit ? 3.8 : 3.0;
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color || '#ebd096';
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
  }

  _renderStandardFogOfWar(ctx, tl, mapPxW, mapPxH, visPoly) {
    const fctx = this._fogCtx;
    fctx.clearRect(0, 0, this._fogCanvas.width, this._fogCanvas.height);

    // 1. Fill full map area with deep Unexplored Night Fog
    fctx.globalCompositeOperation = 'source-over';
    fctx.fillStyle = 'rgba(4, 7, 11, 0.93)';
    fctx.fillRect(tl.x - 2, tl.y - 2, mapPxW + 4, mapPxH + 4);

    // 2. Carve Explored Memory cells partially so previously visited areas stay dimly visible
    if (this._fogGrid) {
      fctx.globalCompositeOperation = 'destination-out';
      fctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      const cs = this._fogGrid.cellSizeFt;
      const cellPx = cs * this.pxPerFt + 0.8;
      for (let r = 0; r < this._fogGrid.rows; r++) {
        const rowOff = r * this._fogGrid.cols;
        const sy = tl.y + r * cs * this.pxPerFt;
        for (let c = 0; c < this._fogGrid.cols; c++) {
          if (this._fogGrid.cells[rowOff + c] >= FOG_STATE.EXPLORED) {
            fctx.fillRect(tl.x + c * cs * this.pxPerFt, sy, cellPx, cellPx);
          }
        }
      }
    }

    // 3. Carve Active Visibility Polygon 100% clear (exact wall occlusion + oblique window cones)
    fctx.globalCompositeOperation = 'destination-out';
    fctx.fillStyle = 'rgba(0, 0, 0, 1)';
    fctx.beginPath();
    const first = this.battleFtToScreen(visPoly[0].x, visPoly[0].y);
    fctx.moveTo(first.x, first.y);
    for (let i = 1; i < visPoly.length; i++) {
      const pt = this.battleFtToScreen(visPoly[i].x, visPoly[i].y);
      fctx.lineTo(pt.x, pt.y);
    }
    fctx.closePath();
    fctx.fill();

    // Composite Fog Canvas onto main canvas
    ctx.drawImage(this._fogCanvas, 0, 0);
  }

  _roundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, rad);
    } else {
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      ctx.lineTo(x + rad, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.closePath();
    }
  }

  // ===========================================================================
  // Multi-Pass Offscreen Day/Night Atmospheric Filter & Dynamic Light Pools
  // ===========================================================================
  _renderDayNightFilter(ctx, tl, mapPxW, mapPxH, nowMs) {
    if (!this.dayNightEnabled || !this.worldTime || !this.scene) return;
    const lctx = this._lightCtx;
    const lw = this._lightCanvas.width;
    const lh = this._lightCanvas.height;
    if (!lctx || lw <= 0 || lh <= 0) return;

    const s = this.scene;
    const wt = this.worldTime;
    const lampIntensity = Number.isFinite(wt.lampIntensity) ? wt.lampIntensity : 0.85;
    const darknessAlpha = Number.isFinite(wt.darknessAlpha) ? wt.darknessAlpha : 0.4;
    const lights = Array.isArray(s.lights) ? s.lights : [];

    // Pass 1: Fill offscreen lightmap with ambient multiply color (Day warm white -> Dusk amber -> Night indigo)
    lctx.save();
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, lw, lh);
    lctx.fillStyle = wt.multiplyColor || 'rgb(122, 136, 186)';
    lctx.fillRect(0, 0, lw, lh);

    // Pass 2: Paint warm radial light pools additively so lamps & fires carve bright pools into night/twilight
    if (lights.length > 0 && lampIntensity > 0.02) {
      lctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        if (!l || !Number.isFinite(l.x) || !Number.isFinite(l.y)) continue;
        const p = this.battleFtToScreen(l.x, l.y);
        const flicker = l.flicker
          ? (0.94 + Math.sin(nowMs * 0.0073 + l.x * 0.9) * 0.042 + Math.sin(nowMs * 0.0171 + l.y * 1.3) * 0.024)
          : 1.0;
        const brightPx = Math.max(8, (Number(l.brightFt) || 20) * this.pxPerFt * flicker);
        const dimPx = Math.max(brightPx + 6, (Number(l.dimFt) || 40) * this.pxPerFt * flicker);
        const baseInt = Number.isFinite(l.intensity) ? l.intensity : 0.85;
        const coreAlpha = Math.min(1, 0.78 * baseInt * lampIntensity * flicker);
        const midAlpha = Math.min(0.85, 0.36 * baseInt * lampIntensity * flicker);
        const brightStop = Math.max(0.14, Math.min(0.75, brightPx / dimPx));
        const col = l.color || '#ffae42';

        const lg = lctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, dimPx);
        lg.addColorStop(0, hexToRgba(col, coreAlpha.toFixed(3)));
        lg.addColorStop(brightStop, hexToRgba(col, midAlpha.toFixed(3)));
        lg.addColorStop(1, hexToRgba(col, 0));
        lctx.fillStyle = lg;
        lctx.beginPath();
        lctx.arc(p.x, p.y, dimPx, 0, Math.PI * 2);
        lctx.fill();
      }
    }
    lctx.restore();

    // Pass 3: Multiply lightmap onto the battlemap artwork inside map bounds
    ctx.save();
    ctx.beginPath();
    ctx.rect(tl.x, tl.y, mapPxW, mapPxH);
    ctx.clip();

    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(this._lightCanvas, 0, 0);

    // Subtle sunlit lift during bright midday so the same artwork reads as crisp afternoon daylight
    if (darknessAlpha < 0.14) {
      const sunLift = Math.min(0.18, (0.14 - darknessAlpha) * 1.3);
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = `rgba(255, 246, 218, ${sunLift.toFixed(3)})`;
      ctx.fillRect(tl.x, tl.y, mapPxW, mapPxH);
    } else if (wt.phase === 'dawn' || wt.phase === 'dusk') {
      // Gentle golden-hour horizon glaze at Dawn and Dusk
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = wt.sunTintRgba || 'rgba(242, 136, 98, 0.14)';
      ctx.fillRect(tl.x, tl.y, mapPxW, mapPxH);
      ctx.globalAlpha = 1;
    }

    // Pass 4: Subtle warm additive glow blooms over flickering fire & lantern sources in twilight/night
    if (darknessAlpha > 0.12 && lights.length > 0) {
      ctx.globalCompositeOperation = 'screen';
      const bloomScale = Math.min(1, (darknessAlpha - 0.12) / 0.44) * lampIntensity;
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        if (!l || !Number.isFinite(l.x) || !Number.isFinite(l.y)) continue;
        const p = this.battleFtToScreen(l.x, l.y);
        const flicker = l.flicker
          ? (0.93 + Math.sin(nowMs * 0.0085 + l.x) * 0.045 + Math.sin(nowMs * 0.0191 + l.y * 1.1) * 0.025)
          : 1.0;
        const bloomR = Math.max(10, (Number(l.brightFt) || 20) * this.pxPerFt * (l.flicker ? 0.78 : 0.54) * flicker);
        const baseAlpha = (l.flicker ? 0.25 : 0.12) * (Number.isFinite(l.intensity) ? l.intensity : 0.85) * bloomScale * flicker;
        if (baseAlpha <= 0.005) continue;
        const col = l.color || '#ffae42';
        const bg = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, bloomR);
        bg.addColorStop(0, hexToRgba(col, Math.min(0.42, baseAlpha).toFixed(3)));
        bg.addColorStop(0.5, hexToRgba(col, Math.min(0.20, baseAlpha * 0.45).toFixed(3)));
        bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(p.x, p.y, bloomR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  // ===========================================================================
  // Sittable Chair / Bench Hover Highlight Ring (Under Tokens)
  // ===========================================================================
  _renderHoveredSeatHighlight(ctx, viewerPos, nowMs) {
    const seat = this._hoveredSeat;
    if (!seat || !this.scene) return;
    const sp = seat.seatPos || { x: seat.x, y: seat.y };
    if (!Number.isFinite(sp.x) || !Number.isFinite(sp.y)) return;
    if (distanceFt(viewerPos.x, viewerPos.y, sp.x, sp.y) > 16) return;

    if (this.visionEnabled && !this.adminMode && this.scene.fogOfWar) {
      if (!isPointVisible(viewerPos.x, viewerPos.y, sp.x, sp.y, this.scene.visionRangeFt || 72, this.scene.walls || [])) {
        return;
      }
    }

    const p = this.battleFtToScreen(sp.x, sp.y);
    const pulse = 1 + Math.sin(nowMs * 0.007) * 0.08;

    ctx.save();
    if (seat.shape === 'rect' && seat.w > 0 && seat.h > 0) {
      const rp = this.battleFtToScreen(seat.x, seat.y);
      const rw = seat.w * this.pxPerFt;
      const rh = seat.h * this.pxPerFt;
      ctx.fillStyle = 'rgba(52, 211, 153, 0.16)';
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.88)';
      ctx.lineWidth = 1.8;
      this._roundedRectPath(ctx, rp.x - 2, rp.y - 2, rw + 4, rh + 4, 6);
      ctx.fill();
      ctx.stroke();
    } else {
      const rPx = Math.max(11, (seat.r || 1.8) * this.pxPerFt) * pulse;
      ctx.fillStyle = 'rgba(52, 211, 153, 0.18)';
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.90)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Compact dark-glass "🪑 Sit" prompt chip above hovered seat
    const label = '🪑 Sit';
    ctx.font = '700 10.5px Inter, sans-serif';
    const textW = ctx.measureText(label).width;
    const pillW = textW + 14;
    const pillH = 20;
    const pillX = p.x - pillW * 0.5;
    const pillY = p.y - Math.max(18, (seat.r || 1.8) * this.pxPerFt) - 18;

    ctx.fillStyle = 'rgba(9, 14, 22, 0.88)';
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
    ctx.lineWidth = 1.2;
    this._roundedRectPath(ctx, pillX, pillY, pillW, pillH, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#d1fae5';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, p.x, pillY + pillH * 0.5 + 0.5);
    ctx.restore();
  }

  // ===========================================================================
  // Interactive Debug Collision Hitbox & Boundary Outlines
  // ===========================================================================
  _renderCollisionInspector(ctx, s) {
    const boxes = getSceneCollisionBoxes(s);
    if (!boxes.length) return;

    ctx.save();
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      this._drawCollisionBoxShape(ctx, box, false);
    }

    // Highlight hovered collider in glowing gold when Interactive Inspector is active
    if (this.debugOverlays.showCollisionInspector && this._hoveredCollider) {
      ctx.save();
      ctx.shadowColor = 'rgba(250, 204, 21, 0.85)';
      ctx.shadowBlur = 10;
      this._drawCollisionBoxShape(ctx, this._hoveredCollider, true);
      ctx.restore();
    }
    ctx.restore();
  }

  _drawCollisionBoxShape(ctx, box, isHovered) {
    const cat = String(box.category || '').toLowerCase();

    if (box.shape === 'segment') {
      const p1 = this.battleFtToScreen(box.x1, box.y1);
      const p2 = this.battleFtToScreen(box.x2, box.y2);
      ctx.save();
      ctx.lineCap = 'round';
      if (isHovered) {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 4.2;
        ctx.setLineDash([]);
      } else if (cat === 'window') {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3.0;
        ctx.setLineDash([7, 4]);
      } else if (cat === 'door') {
        ctx.strokeStyle = box.open ? '#4ade80' : '#f59e0b';
        ctx.lineWidth = 4.0;
        ctx.setLineDash(box.open ? [5, 4] : []);
      } else {
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Tiny sight-through diamond at midpoint of glass windows
      if (cat === 'window') {
        const mx = (p1.x + p2.x) * 0.5;
        const my = (p1.y + p2.y) * 0.5;
        const ds = isHovered ? 6 : 4.5;
        ctx.fillStyle = isHovered ? '#fef08a' : '#38bdf8';
        ctx.strokeStyle = '#08101c';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(mx, my - ds);
        ctx.lineTo(mx + ds, my);
        ctx.lineTo(mx, my + ds);
        ctx.lineTo(mx - ds, my);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // Resolve palette for rect & circle hitboxes
    let fillStyle = 'rgba(251, 146, 60, 0.24)';
    let strokeStyle = '#fb923c';
    let dashed = false;

    if (box.sittable || cat === 'chair' || cat === 'bench') {
      fillStyle = 'rgba(52, 211, 153, 0.16)';
      strokeStyle = '#34d399';
      dashed = true;
    } else if (cat === 'tree') {
      fillStyle = 'rgba(163, 230, 53, 0.16)';
      strokeStyle = '#a3e635';
    } else if (cat === 'rock' || cat === 'water') {
      fillStyle = 'rgba(96, 165, 250, 0.18)';
      strokeStyle = '#60a5fa';
    } else if (cat === 'counter' || cat === 'table' || cat === 'hearth' || cat === 'prop') {
      fillStyle = 'rgba(251, 146, 60, 0.24)';
      strokeStyle = '#fb923c';
    }

    ctx.save();
    ctx.fillStyle = isHovered ? 'rgba(254, 240, 138, 0.22)' : fillStyle;
    ctx.strokeStyle = isHovered ? '#fef08a' : strokeStyle;
    ctx.lineWidth = isHovered ? 3.2 : 1.9;
    ctx.setLineDash(!isHovered && dashed ? [5, 3] : []);

    if (box.shape === 'circle') {
      const p = this.battleFtToScreen(box.x, box.y);
      const rPx = Math.max(3, (box.r || 1.5) * this.pxPerFt);
      ctx.beginPath();
      ctx.arc(p.x, p.y, rPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      const p = this.battleFtToScreen(box.x, box.y);
      const wPx = Math.max(3, box.w * this.pxPerFt);
      const hPx = Math.max(3, box.h * this.pxPerFt);
      ctx.beginPath();
      ctx.rect(p.x, p.y, wPx, hPx);
      ctx.fill();
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Small crisp seat-center dot for sittable chairs & benches
    if (box.sittable && box.seatPos) {
      const sp = this.battleFtToScreen(box.seatPos.x, box.seatPos.y);
      ctx.fillStyle = isHovered ? '#fef08a' : '#34d399';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, isHovered ? 3.4 : 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ===========================================================================
  // Sleek Dark-Glass Interactive Hitbox Inspector Tooltip Card
  // ===========================================================================
  _renderInspectorTooltip(ctx, box) {
    if (!box) return;
    const pad = 11;
    const cardW = 286;
    const cardH = 98;
    const margin = 14;

    let cx = this.pointer.x + 18;
    let cy = this.pointer.y + 18;
    if (cx + cardW + margin > this.width) cx = this.pointer.x - cardW - 18;
    if (cy + cardH + margin > this.height) cy = this.pointer.y - cardH - 18;
    cx = Math.max(margin, Math.min(this.width - cardW - margin, cx));
    cy = Math.max(margin, Math.min(this.height - cardH - margin, cy));

    const doorSuffix = box.category === 'door' ? (box.open ? ' (Open)' : ' (Closed)') : '';
    const title = `${box.label || box.id}${doorSuffix}`;
    const subtitle = `ID: ${box.id} · Category: ${box.category}`;

    let geomText = '';
    if (box.shape === 'circle') {
      geomText = `Circle (${box.x.toFixed(1)}, ${box.y.toFixed(1)}) ft · r ${box.r.toFixed(1)} ft`;
    } else if (box.shape === 'segment') {
      const lenFt = Math.hypot(box.x2 - box.x1, box.y2 - box.y1);
      geomText = `(${box.x1.toFixed(1)}, ${box.y1.toFixed(1)}) → (${box.x2.toFixed(1)}, ${box.y2.toFixed(1)}) · len ${lenFt.toFixed(1)} ft`;
    } else {
      geomText = `Rect (${box.x.toFixed(1)}, ${box.y.toFixed(1)}) ft · ${box.w.toFixed(1)} × ${box.h.toFixed(1)} ft`;
    }

    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 20, 0.94)';
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 16;
    this._roundedRectPath(ctx, cx, cy, cardW, cardH, 10);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.stroke();

    // Title
    ctx.font = '700 12px Inter, sans-serif';
    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(title.slice(0, 36), cx + pad, cy + 9);

    // Subtitle
    ctx.font = '500 10px Inter, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(subtitle.slice(0, 44), cx + pad, cy + 26);

    // Pill row: Move | Sight | Sit
    const pills = [
      {
        text: box.blocksMovement ? 'Move: BLOCKED' : 'Move: OPEN',
        bg: box.blocksMovement ? 'rgba(239, 68, 68, 0.22)' : 'rgba(34, 197, 94, 0.20)',
        border: box.blocksMovement ? 'rgba(248, 113, 113, 0.65)' : 'rgba(74, 222, 128, 0.65)',
        fg: box.blocksMovement ? '#fecaca' : '#bbf7d0',
      },
      {
        text: box.blocksSight ? 'Sight: BLOCKED' : 'Sight: CLEAR',
        bg: box.blocksSight ? 'rgba(245, 158, 11, 0.22)' : 'rgba(56, 189, 248, 0.20)',
        border: box.blocksSight ? 'rgba(251, 191, 36, 0.65)' : 'rgba(56, 189, 248, 0.65)',
        fg: box.blocksSight ? '#fde68a' : '#bae6fd',
      },
      {
        text: box.sittable ? 'Sit: YES 🪑' : 'Sit: NO',
        bg: box.sittable ? 'rgba(52, 211, 153, 0.22)' : 'rgba(100, 116, 139, 0.20)',
        border: box.sittable ? 'rgba(52, 211, 153, 0.70)' : 'rgba(148, 163, 184, 0.35)',
        fg: box.sittable ? '#a7f3d0' : '#cbd5e1',
      },
    ];

    let px = cx + pad;
    const py = cy + 44;
    ctx.font = '700 9.5px Inter, sans-serif';
    for (let i = 0; i < pills.length; i++) {
      const pill = pills[i];
      const pw = Math.ceil(ctx.measureText(pill.text).width) + 12;
      ctx.fillStyle = pill.bg;
      ctx.strokeStyle = pill.border;
      ctx.lineWidth = 1;
      this._roundedRectPath(ctx, px, py, pw, 18, 999);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pill.fg;
      ctx.textBaseline = 'middle';
      ctx.fillText(pill.text, px + 6, py + 9.5);
      px += pw + 6;
    }

    // Exact Geometry in Feet
    ctx.font = '600 10px monospace';
    ctx.fillStyle = '#e2e8f0';
    ctx.textBaseline = 'top';
    ctx.fillText(geomText.slice(0, 44), cx + pad, cy + 72);
    ctx.restore();
  }

  // ===========================================================================
  // 3-State Fog of War Diagnostic Overlay (ABOVE Fog of War)
  // ===========================================================================
  _renderFogDiagnosticLayer(ctx, tl, visPoly) {
    ctx.save();

    // 1. Subtle translucent 3-state exploration cell tint grid
    if (this._fogGrid) {
      const cs = this._fogGrid.cellSizeFt;
      const cellPx = cs * this.pxPerFt;
      for (let r = 0; r < this._fogGrid.rows; r++) {
        const rowOff = r * this._fogGrid.cols;
        const sy = tl.y + r * cellPx;
        for (let c = 0; c < this._fogGrid.cols; c++) {
          const state = this._fogGrid.cells[rowOff + c];
          const sx = tl.x + c * cellPx;
          if (state === FOG_STATE.UNEXPLORED) {
            ctx.fillStyle = 'rgba(168, 85, 247, 0.14)';
          } else if (state === FOG_STATE.EXPLORED) {
            ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
          } else {
            ctx.fillStyle = 'rgba(52, 211, 153, 0.10)';
          }
          ctx.fillRect(sx, sy, cellPx, cellPx);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
          ctx.lineWidth = 0.6;
          ctx.strokeRect(sx, sy, cellPx, cellPx);
        }
      }
    }

    // 2. Bright cyan visibility polygon perimeter + crisp corner vertices
    if (Array.isArray(visPoly) && visPoly.length >= 3) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      const first = this.battleFtToScreen(visPoly[0].x, visPoly[0].y);
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < visPoly.length; i++) {
        const pt = this.battleFtToScreen(visPoly[i].x, visPoly[i].y);
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = '#e0f2fe';
      for (let i = 0; i < visPoly.length; i++) {
        const pt = this.battleFtToScreen(visPoly[i].x, visPoly[i].y);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Highlight active window sight portals (transparent glass segments)
    for (const w of this.scene?.walls || []) {
      if (w.type !== 'window') continue;
      const p1 = this.battleFtToScreen(w.x1, w.y1);
      const p2 = this.battleFtToScreen(w.x2, w.y2);
      const mx = (p1.x + p2.x) * 0.5;
      const my = (p1.y + p2.y) * 0.5;

      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 4.0;
      ctx.shadowColor = 'rgba(56, 189, 248, 0.85)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#082f49';
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(mx, my - 6);
      ctx.lineTo(mx + 6, my);
      ctx.lineTo(mx, my + 6);
      ctx.lineTo(mx - 6, my);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 4. Compact non-intrusive diagnostic legend chip below the top-left compass
    const legendText = 'FoW Diagnostic:  Violet Unexplored · Cyan Explored · Emerald Visible · ◇ Window Portal';
    ctx.font = '600 10.5px Inter, sans-serif';
    const lw = ctx.measureText(legendText).width + 20;
    const lx = 16;
    const ly = 56;
    ctx.fillStyle = 'rgba(8, 12, 20, 0.86)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.50)';
    ctx.lineWidth = 1;
    this._roundedRectPath(ctx, lx, ly, lw, 24, 999);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#bae6fd';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(legendText, lx + 10, ly + 12.5);

    ctx.restore();
  }

  // ===========================================================================
  // Seamless Chunk Edge-Portal Directional Hints (Within 14 ft of Open Border)
  // ===========================================================================
  _renderChunkEdgeHints(ctx, s, viewerPos, nowMs) {
    const wFt = s.widthFt || 120;
    const hFt = s.heightFt || 90;
    const thresholdFt = 14;

    const isBorderOpen = (dir) => {
      if (!s.openBorders) return true;
      if (Array.isArray(s.openBorders)) return s.openBorders.includes(dir);
      if (typeof s.openBorders === 'object') return s.openBorders[dir] !== false;
      return true;
    };

    const pulse = 0.72 + Math.sin(nowMs * 0.0065) * 0.28;
    const bob = Math.sin(nowMs * 0.0065) * 3.2;

    const hints = [];
    if (viewerPos.y <= thresholdFt && isBorderOpen('north')) {
      const dist = Math.max(0, viewerPos.y);
      hints.push({
        label: '↑ North',
        fx: Math.max(12, Math.min(wFt - 12, viewerPos.x)),
        fy: 3.4,
        ox: 0,
        oy: -bob,
        alpha: Math.min(1, Math.max(0.32, (thresholdFt - dist) / 10)) * pulse,
      });
    }
    if (viewerPos.y >= hFt - thresholdFt && isBorderOpen('south')) {
      const dist = Math.max(0, hFt - viewerPos.y);
      hints.push({
        label: '↓ South',
        fx: Math.max(12, Math.min(wFt - 12, viewerPos.x)),
        fy: hFt - 3.4,
        ox: 0,
        oy: bob,
        alpha: Math.min(1, Math.max(0.32, (thresholdFt - dist) / 10)) * pulse,
      });
    }
    if (viewerPos.x <= thresholdFt && isBorderOpen('west')) {
      const dist = Math.max(0, viewerPos.x);
      hints.push({
        label: '← West',
        fx: 5.0,
        fy: Math.max(10, Math.min(hFt - 10, viewerPos.y)),
        ox: -bob,
        oy: 0,
        alpha: Math.min(1, Math.max(0.32, (thresholdFt - dist) / 10)) * pulse,
      });
    }
    if (viewerPos.x >= wFt - thresholdFt && isBorderOpen('east')) {
      const dist = Math.max(0, wFt - viewerPos.x);
      hints.push({
        label: '→ East',
        fx: wFt - 5.0,
        fy: Math.max(10, Math.min(hFt - 10, viewerPos.y)),
        ox: bob,
        oy: 0,
        alpha: Math.min(1, Math.max(0.32, (thresholdFt - dist) / 10)) * pulse,
      });
    }

    if (hints.length === 0) return;

    ctx.save();
    ctx.font = '700 11.5px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < hints.length; i++) {
      const h = hints[i];
      const sp = this.battleFtToScreen(h.fx, h.fy);
      const sx = sp.x + h.ox;
      const sy = sp.y + h.oy;
      const pillW = ctx.measureText(h.label).width + 20;
      const pillH = 24;

      ctx.globalAlpha = h.alpha;
      ctx.fillStyle = 'rgba(10, 14, 22, 0.86)';
      ctx.strokeStyle = 'rgba(235, 208, 150, 0.88)';
      ctx.lineWidth = 1.4;
      this._roundedRectPath(ctx, sx - pillW * 0.5, sy - pillH * 0.5, pillW, pillH, 999);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef3c7';
      ctx.fillText(h.label, sx, sy + 0.5);
    }
    ctx.restore();
  }

  // ===========================================================================
  // Smooth Brief Chunk Arrival Crossfade Vignette & Banner
  // ===========================================================================
  _renderChunkCrossfade(ctx) {
    const alpha = Math.max(0, Math.min(1, this._chunkFadeAlpha));
    if (alpha <= 0.005) return;

    ctx.save();
    ctx.fillStyle = `rgba(5, 8, 14, ${(alpha * 0.88).toFixed(3)})`;
    ctx.fillRect(0, 0, this.width, this.height);

    const cx = this.width * 0.5;
    const cy = this.height * 0.48;
    const vg = ctx.createRadialGradient(cx, cy, this.width * 0.12, cx, cy, Math.max(this.width, this.height) * 0.65);
    vg.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vg.addColorStop(1, `rgba(2, 4, 8, ${(alpha * 0.65).toFixed(3)})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, this.width, this.height);

    if (this._lastTransitionLabel) {
      const textAlpha = Math.min(1, alpha * 1.45);
      ctx.globalAlpha = textAlpha;
      ctx.font = '700 20px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = this._lastTransitionLabel;
      const w = Math.max(200, ctx.measureText(label).width + 48);

      ctx.strokeStyle = 'rgba(235, 208, 150, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.5, cy - 22);
      ctx.lineTo(cx + w * 0.5, cy - 22);
      ctx.moveTo(cx - w * 0.5, cy + 22);
      ctx.lineTo(cx + w * 0.5, cy + 22);
      ctx.stroke();

      ctx.fillStyle = 'rgba(6, 9, 15, 0.85)';
      ctx.fillText(label, cx + 1, cy + 1);
      ctx.fillStyle = '#f5e6c4';
      ctx.fillText(label, cx, cy);
    }
    ctx.restore();
  }

  _renderDebugBoundaries(ctx, s) {
    this._renderCollisionInspector(ctx, s);
  }
}

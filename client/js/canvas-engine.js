/**
 * VTTMMORPG // Full-Bleed 60–144 FPS Tactical MMO Canvas Engine
 * - Illustrated Single-Level Tavern Battle Map (`tavern_battlemap.png`, 120x90 ft Gridless)
 * - Ultra-Smooth Exponential Interpolation (`1 - Math.exp(-22 * dtSec)`) for Remote Players & AI Monsters
 * - Zero-Latency Client-Side Prediction (WASD / Arrow Keys at 34 ft/sec + Click & Hold-to-Move Steering)
 * - Gentle Damped Camera Follow + Full Zoom & Right-Drag Pan Control
 * - Realtime Enemy Ground Telegraphs (Under Tokens) + Crisp Combat Slash / Shield / Demoralize / Surge VFX (Above Tokens)
 * - True 3-State Standard Fog of War (Unexplored / Explored Dim / Active Visible) & Window Viewing Angles
 * - Strict Boundary Collision, Clickable Doors, Unified Blender 3D Tokens & World Map V2 1:1 LOD 0–4 Continuity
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
} from '../shared/world/fog-of-war.js';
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
    getCachedImage('./assets/maps/tavern_battlemap.png');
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

    this._fogCanvas.width = Math.max(1, Math.floor(this.width));
    this._fogCanvas.height = Math.max(1, Math.floor(this.height));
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
        };
        this._renderPos.set(tok.id, rp);
      } else {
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
          if (dist > 0.08) {
            rp.facingRad = Math.atan2(dy, dx);
            rp.movingUntilMs = nowMs + 160;
          } else if (Number.isFinite(tok.rt?.facingRad)) {
            rp.facingRad = tok.rt.facingRad;
          }
        }
      }
    }

    // Clean up departed entity render caches
    if (this._renderPos.size > activeIds.size + 16) {
      for (const id of this._renderPos.keys()) {
        if (!activeIds.has(id)) this._renderPos.delete(id);
      }
    }
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._resize());
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Keyboard WASD / Arrow Keys for instant 360-degree movement
    window.addEventListener('keydown', (e) => {
      if (this._isTypingElement(e.target) || this._isTypingElement(document.activeElement)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = String(e.key || '').toLowerCase();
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

        if (!this.pointer.down) {
          const overDoor = Boolean(this._hitTestDoor(sx, sy));
          const overTok = Boolean(this._hitTestBattleToken(ft.x, ft.y));
          this.canvas.style.cursor = (overDoor || overTok) ? 'pointer' : 'default';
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
  // LOD 4: Illustrated Tavern Battle Map + Telegraphs + Combat VFX + 3-State FoW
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

    // Layer 0: Illustrated Tavern Battle Map Artwork (100% Gridless)
    const bgImg = getCachedImage(s.backgroundImage || s.imageUrl);
    if (bgImg) {
      ctx.drawImage(bgImg, tl.x, tl.y, mapPxW, mapPxH);
    } else {
      ctx.fillStyle = s.backgroundColor || '#131917';
      ctx.fillRect(tl.x, tl.y, mapPxW, mapPxH);
    }

    // Subtle atmospheric warm lantern & firelight glow on floor
    for (const l of s.lights || []) {
      const p = this.battleFtToScreen(l.x, l.y);
      const flicker = l.flicker ? (0.94 + Math.sin(nowMs * 0.008 + l.x) * 0.06) : 1;
      const rPx = (l.dimFt || 38) * this.pxPerFt * flicker;
      const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, rPx);
      g.addColorStop(0, `${l.color || '#ffae42'}2a`);
      g.addColorStop(0.55, `${l.color || '#ffae42'}10`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, rPx, 0, Math.PI * 2); ctx.fill();
    }

    // Optional F3 Debug Overlays ONLY when toggled inside F3 Lab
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

    if (this.debugOverlays.showBoundaries || this.debugOverlays.showWallNormals) {
      this._renderDebugBoundaries(ctx, s);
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

    // Layer 0.7: Delicate Animated Golden Floor Ripple Ring for Click-to-Move Destination
    this._renderClickMoveRipple(ctx, nowMs);

    // Layer 0.8: Enemy Ground Telegraphs (STRICTLY UNDER Tokens!)
    this._renderEnemyTelegraphs(ctx, nowMs, viewerPos);

    // Layer 1: Rendered Tokens at Silky-Smooth Interpolated / Predicted Coordinates
    const activeTurnId = this.combat?.status === 'active' ? this.combat.combatants[this.combat.turnIndex]?.id : null;

    for (const tok of tokens) {
      if (!this._isTokenVisibleToViewer(tok, viewer)) continue;
      const dispPos = this._getTokenDisplayPos(tok);
      const p = this.battleFtToScreen(dispPos.x, dispPos.y);
      const rPx = Math.max(12, (tok.radiusFt || 2.5) * this.pxPerFt * 1.12);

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
      ctx.restore();
    }

    // Layer 1.5: Crisp Combat Swing & Skill Animations (ABOVE Tokens!)
    this._renderCombatVfx(ctx, nowMs);

    // Layer 2: True 3-State Standard Fog of War Compositing (Unexplored / Explored Dim / Active Visible)
    if (visPoly && visPoly.length >= 3) {
      this._renderStandardFogOfWar(ctx, tl, mapPxW, mapPxH, visPoly);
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
    for (const tok of tokens) {
      if (!this._isTokenVisibleToViewer(tok, viewer)) continue;
      const dispPos = this._getTokenDisplayPos(tok);
      const p = this.battleFtToScreen(dispPos.x, dispPos.y);
      const rPx = Math.max(12, (tok.radiusFt || 2.5) * this.pxPerFt * 1.12);
      if (tokens.length < 80 || tok.kind !== 'bot') {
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

  _renderDebugBoundaries(ctx, s) {
    ctx.save();
    for (const w of s.walls || []) {
      const p1 = this.battleFtToScreen(w.x1, w.y1);
      const p2 = this.battleFtToScreen(w.x2, w.y2);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y);
      ctx.strokeStyle = w.type === 'window' ? '#38bdf8' : w.type === 'door' ? (w.open ? '#4ade80' : '#f59e0b') : '#f87171';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
    ctx.lineWidth = 1.5;
    for (const o of s.obstacles || []) {
      if (o.shape === 'circle') {
        const p = this.battleFtToScreen(o.x, o.y);
        ctx.beginPath(); ctx.arc(p.x, p.y, (o.r || o.radiusFt) * this.pxPerFt, 0, Math.PI * 2); ctx.stroke();
      } else if (o.shape === 'rect') {
        const p = this.battleFtToScreen(o.x, o.y);
        ctx.strokeRect(p.x, p.y, (o.w || o.width) * this.pxPerFt, (o.h || o.height) * this.pxPerFt);
      }
    }
    ctx.restore();
  }
}

/**
 * VTTMMORPG // MMO Spatial Hash Grid AOI, 20 Hz Realtime Combat Shard Manager & Virtual Bot Swarm
 * Scales cleanly to thousands of concurrent players by sending O(k) AOI entity deltas
 * instead of O(N^2) global broadcasts!
 */

import { findSafeUnstuckPosition, isTokenStuckInWall } from '../../shared/world/gridless-geometry.js';
import { resolveBoundaryCollision, findNearestSeat } from '../../shared/world/fog-of-war.js';
import {
  getChunkSceneById,
  listCoreChunkScenes,
  getNeighborChunkTransition,
  chunkKeyFromCoords,
  EDGE_TRIGGER_MARGIN_FT,
} from '../../shared/world/world-chunks.js';
import {
  advanceWorldHour,
  getDayNightState,
  normalizeWorldHour,
  DAY_NIGHT_PRESETS,
  DEFAULT_DAY_CYCLE_MINUTES,
} from '../../shared/world/day-night.js';
import {
  ensureCombatantRtState,
  triggerRealtimeSkill,
  stepRealtimeShard,
  RT_CONFIG,
} from '../../shared/pf2e/realtime-combat.js';
import { computeCharacterStats } from '../../shared/pf2e/character-engine.js';

const SKILL_ERROR_MESSAGES = Object.freeze({
  unknown_skill: 'Unknown realtime skill.',
  invalid_actor: 'Invalid combatant.',
  actor_defeated: 'Cannot act while defeated.',
  gcd_active: 'Action is on global cooldown.',
  insufficient_pips: 'Not enough Action Pips.',
});

/** Uniform Spatial Hash Grid in Feet (O(1) insert/remove, O(k) radius queries) */
export class SpatialHashGrid {
  constructor(cellSizeFt = 30) {
    this.cellSize = cellSizeFt;
    this.cells = new Map();
    this.entityCells = new Map();
  }

  _key(cx, cy) {
    return `${cx},${cy}`;
  }

  upsert(id, x, y) {
    const cx = Math.floor(x / this.cellSize);
    const cy = Math.floor(y / this.cellSize);
    const key = this._key(cx, cy);
    const prev = this.entityCells.get(id);
    if (prev === key) return;
    if (prev) {
      const set = this.cells.get(prev);
      if (set) {
        set.delete(id);
        if (set.size === 0) this.cells.delete(prev);
      }
    }
    let set = this.cells.get(key);
    if (!set) { set = new Set(); this.cells.set(key, set); }
    set.add(id);
    this.entityCells.set(id, key);
  }

  remove(id) {
    const prev = this.entityCells.get(id);
    if (!prev) return;
    const set = this.cells.get(prev);
    if (set) {
      set.delete(id);
      if (set.size === 0) this.cells.delete(prev);
    }
    this.entityCells.delete(id);
  }

  queryRadius(x, y, radiusFt = 120) {
    const minCx = Math.floor((x - radiusFt) / this.cellSize);
    const maxCx = Math.floor((x + radiusFt) / this.cellSize);
    const minCy = Math.floor((y - radiusFt) / this.cellSize);
    const maxCy = Math.floor((y + radiusFt) / this.cellSize);
    const out = [];
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const set = this.cells.get(this._key(cx, cy));
        if (!set) continue;
        for (const id of set) out.push(id);
      }
    }
    return out;
  }
}

export class ShardManager {
  constructor(store) {
    this.store = store;
    this.worldPaused = false;
    this.worldTimeHours = 21.0;
    this.worldTimeAuto = true;
    this.dayCycleMinutes = DEFAULT_DAY_CYCLE_MINUTES;
    /** @type {Map<string, { id: string, scene: object, entities: Map<string, object>, grid: SpatialHashGrid, lastTelegraphs: Array<object> }>} */
    this.shards = new Map();
    /** @type {Map<string, object>} virtual bots for MMO stress testing */
    this.bots = new Map();
    this.tickCount = 0;
    this.lastTickMs = 0;
    this.aoiSavedBroadcasts = 0;
    this.totalBroadcasts = 0;
    this.reloadScenes();
  }

  getWorldTimeState() {
    return {
      ...getDayNightState(this.worldTimeHours),
      auto: this.worldTimeAuto,
      dayCycleMinutes: this.dayCycleMinutes,
    };
  }

  setWorldTime({ hour, preset, auto, dayCycleMinutes } = {}) {
    if (typeof preset === 'string') {
      const key = preset.trim().toLowerCase();
      if (Object.prototype.hasOwnProperty.call(DAY_NIGHT_PRESETS, key)) {
        this.worldTimeHours = normalizeWorldHour(DAY_NIGHT_PRESETS[key]);
      }
    } else if (hour !== undefined && hour !== null && Number.isFinite(Number(hour))) {
      this.worldTimeHours = normalizeWorldHour(Number(hour));
    }
    if (typeof auto === 'boolean') {
      this.worldTimeAuto = auto;
    }
    if (
      dayCycleMinutes !== undefined &&
      dayCycleMinutes !== null &&
      Number.isFinite(Number(dayCycleMinutes)) &&
      Number(dayCycleMinutes) > 0
    ) {
      this.dayCycleMinutes = Math.max(0.25, Math.min(1440, Number(dayCycleMinutes)));
    }
    return this.getWorldTimeState();
  }

  reloadScenes() {
    for (const scene of this.store.listScenes()) {
      const existing = this.shards.get(scene.id);
      if (existing) {
        existing.scene = scene;
      } else {
        const shard = {
          id: scene.id,
          scene,
          entities: new Map(),
          grid: new SpatialHashGrid(30),
          lastTelegraphs: [],
        };
        this.seedSceneNpcs(shard);
        this.shards.set(scene.id, shard);
      }
    }

    for (const chunkScene of listCoreChunkScenes()) {
      if (this.shards.has(chunkScene.id)) continue;
      const shard = {
        id: chunkScene.id,
        scene: chunkScene,
        entities: new Map(),
        grid: new SpatialHashGrid(30),
        lastTelegraphs: [],
      };
      this.seedSceneNpcs(shard);
      this.shards.set(chunkScene.id, shard);
    }
  }

  seedSceneNpcs(shard) {
    for (const npc of shard.scene.npcs || []) {
      const disposition = npc.disposition || (npc.role === 'enemy' ? 'hostile' : npc.role === 'peaceful' ? 'peaceful' : 'npc');
      const ent = {
        id: npc.id,
        kind: npc.kind || (disposition === 'hostile' ? 'monster' : disposition === 'peaceful' ? 'peaceful' : 'npc'),
        disposition,
        team: npc.team || (disposition === 'hostile' ? 'enemy' : 'neutral'),
        name: npc.name,
        title: npc.title || '',
        icon: npc.icon || (disposition === 'hostile' ? '⚔️' : disposition === 'peaceful' ? '🌿' : '💬'),
        portrait: npc.portrait || null,
        avatar: npc.avatar || npc.portrait || null,
        image: npc.image || npc.portrait || null,
        greeting: npc.greeting || '',
        creatureId: npc.creatureId || null,
        role: npc.role || disposition,
        settlementLevel: npc.settlementLevel || null,
        x: npc.x,
        y: npc.y,
        radiusFt: npc.radiusFt || 2.5,
        color: npc.color || '#22d3ee',
        hp: npc.hp ?? 25,
        maxHp: npc.maxHp ?? 25,
        ac: npc.ac ?? 16,
        level: npc.level ?? 1,
        alive: true,
        seatedOn: null,
        seatedLabel: null,
        sceneId: shard.id,
      };
      ensureCombatantRtState(ent);
      shard.entities.set(ent.id, ent);
      shard.grid.upsert(ent.id, ent.x, ent.y);
    }
  }

  getShard(sceneId) {
    if (!this.shards.has(sceneId)) {
      const scene = this.store.getScene(sceneId) || getChunkSceneById(sceneId);
      if (!scene) return this.shards.get('tavern_unterwegs') || this.shards.get('oakhaven_square') || [...this.shards.values()][0];
      const shard = {
        id: scene.id,
        scene,
        entities: new Map(),
        grid: new SpatialHashGrid(30),
        lastTelegraphs: [],
      };
      this.seedSceneNpcs(shard);
      this.shards.set(scene.id, shard);
    }
    return this.shards.get(sceneId);
  }

  getTelegraphs(sceneId) {
    return this.shards.get(sceneId)?.lastTelegraphs || [];
  }

  joinEntity(sceneId, entity) {
    // Remove from any previous shard
    for (const s of this.shards.values()) {
      if (s.entities.has(entity.id)) {
        s.entities.delete(entity.id);
        s.grid.remove(entity.id);
      }
    }
    const shard = this.getShard(sceneId);
    const safe = shard.scene.safeSpawn || { x: 49.5, y: 51.5 };
    const disposition = entity.kind === 'player' ? 'player' : (entity.disposition || 'npc');
    const ent = {
      radiusFt: 2.5,
      disposition,
      team: entity.team || (entity.kind === 'player' ? 'player' : (disposition === 'hostile' ? 'enemy' : 'neutral')),
      conditions: [],
      seatedOn: null,
      seatedLabel: null,
      ...entity,
      sceneId: shard.id,
      x: Number.isFinite(entity.x) ? entity.x : safe.x,
      y: Number.isFinite(entity.y) ? entity.y : safe.y,
    };

    let charStats = null;
    if (ent.kind === 'player' && ent.charId && this.store?.getCharacter) {
      const charDoc = this.store.getCharacter(ent.charId);
      if (charDoc) {
        charStats = computeCharacterStats(charDoc);
        if (!entity.ancestryId && charDoc.ancestryId) ent.ancestryId = charDoc.ancestryId;
        if (!entity.classId && charDoc.classId) ent.classId = charDoc.classId;
        if (!entity.portrait && charDoc.portrait) ent.portrait = charDoc.portrait;
        if (!entity.appearance && charDoc.appearance) ent.appearance = charDoc.appearance;
        if (Number.isFinite(charStats.level)) ent.level = charStats.level;
        if (Number.isFinite(charStats.radiusFt)) ent.radiusFt = charStats.radiusFt;
        if (Number.isFinite(charStats.speedFt)) ent.speedFt = charStats.speedFt;
        if (entity.hp === undefined) ent.hp = charStats.hp;
      }
    }

    ensureCombatantRtState(ent, charStats);
    shard.entities.set(ent.id, ent);
    shard.grid.upsert(ent.id, ent.x, ent.y);
    return { shard, entity: ent };
  }

  /**
   * Immediately updates a live player token's HP/AC/Attack/Damage/Portrait/Appearance
   * whenever the player loads, switches, or saves a PF2e character sheet.
   */
  syncPlayerCharacterStats(entityId, charDoc = null) {
    const found = this.findEntity(entityId);
    if (!found) return null;
    const { shard, entity } = found;
    const resolvedDoc = charDoc || (entity.charId && this.store?.getCharacter ? this.store.getCharacter(entity.charId) : null);
    if (!resolvedDoc) {
      ensureCombatantRtState(entity);
      return { shard, entity, stats: null };
    }

    const stats = computeCharacterStats(resolvedDoc);
    const switchedChar = Boolean(resolvedDoc.id && entity.charId && resolvedDoc.id !== entity.charId);
    const wasAtFullHp = Number.isFinite(entity.hp) && Number.isFinite(entity.maxHp) && entity.hp >= entity.maxHp;

    if (resolvedDoc.id) entity.charId = resolvedDoc.id;
    if (resolvedDoc.ancestryId) entity.ancestryId = resolvedDoc.ancestryId;
    if (resolvedDoc.classId) entity.classId = resolvedDoc.classId;
    if (resolvedDoc.portrait) {
      entity.portrait = resolvedDoc.portrait;
      entity.avatar = resolvedDoc.portrait;
    }
    if (resolvedDoc.appearance) entity.appearance = resolvedDoc.appearance;
    if (Number.isFinite(stats.level)) entity.level = stats.level;
    if (Number.isFinite(stats.radiusFt)) entity.radiusFt = stats.radiusFt;
    if (Number.isFinite(stats.speedFt)) entity.speedFt = stats.speedFt;

    entity.maxHp = stats.maxHp;
    entity.ac = stats.ac;
    if (switchedChar || Number.isFinite(resolvedDoc.hp) || !Number.isFinite(entity.hp)) {
      const targetHp = Number.isFinite(resolvedDoc.hp) ? Math.trunc(resolvedDoc.hp) : stats.maxHp;
      entity.hp = Math.max(0, Math.min(stats.maxHp, targetHp));
    } else if (wasAtFullHp) {
      entity.hp = stats.maxHp;
    } else {
      entity.hp = Math.max(0, Math.min(stats.maxHp, Math.trunc(entity.hp)));
    }
    entity.alive = entity.hp > 0;

    ensureCombatantRtState(entity, stats);
    return { shard, entity, stats };
  }

  leaveEntity(entityId) {
    for (const s of this.shards.values()) {
      if (s.entities.has(entityId)) {
        s.entities.delete(entityId);
        s.grid.remove(entityId);
      }
    }
  }

  findEntity(entityId) {
    for (const s of this.shards.values()) {
      const ent = s.entities.get(entityId);
      if (ent) return { shard: s, entity: ent };
    }
    return null;
  }

  toggleDoor(sceneId, doorId) {
    const shard = this.getShard(sceneId);
    if (!shard?.scene?.walls) return null;
    const door = shard.scene.walls.find((w) => w.id === doorId && w.type === 'door');
    if (!door) return null;
    door.open = !door.open;
    this.store.saveScene(shard.scene);
    return { shard, door, scene: shard.scene };
  }

  moveEntity(entityId, targetX, targetY, { wallBypass = false, maxStepFt = null, facingRad = null } = {}) {
    const found = this.findEntity(entityId);
    if (!found) return null;
    const { shard, entity } = found;
    if (!Number.isFinite(targetX) || !Number.isFinite(targetY)) return null;
    if (this.worldPaused && !wallBypass) {
      return { shard, entity, collided: true, paused: true };
    }
    if (entity.alive === false && !wallBypass) {
      return { shard, entity, collided: true, defeated: true };
    }

    const prevX = entity.x;
    const prevY = entity.y;
    let stepX = targetX;
    let stepY = targetY;

    if (!wallBypass) {
      const stepCap = Number.isFinite(maxStepFt) && maxStepFt > 0
        ? maxStepFt
        : RT_CONFIG.playerSpeedFtPerSec;
      const dx = targetX - prevX;
      const dy = targetY - prevY;
      const dist = Math.hypot(dx, dy);
      if (dist > stepCap) {
        const scale = stepCap / dist;
        stepX = prevX + dx * scale;
        stepY = prevY + dy * scale;
      }
    }

    const res = resolveBoundaryCollision(
      prevX, prevY, stepX, stepY,
      entity.radiusFt || 2.5,
      shard.scene.walls || [],
      shard.scene.obstacles || [],
      { widthFt: shard.scene.widthFt || 120, heightFt: shard.scene.heightFt || 90 },
      wallBypass
    );
    entity.x = Number(res.x.toFixed(2));
    entity.y = Number(res.y.toFixed(2));
    const movedDist = Math.hypot(entity.x - prevX, entity.y - prevY);
    if (movedDist > 0.35) {
      entity.seatedOn = null;
      entity.seatedLabel = null;
    }
    const rt = ensureCombatantRtState(entity);
    if (Number.isFinite(facingRad)) {
      rt.facingRad = Number(facingRad.toFixed(4));
    } else if (movedDist > 0.05) {
      rt.facingRad = Number(Math.atan2(entity.y - prevY, entity.x - prevX).toFixed(4));
    }
    shard.grid.upsert(entity.id, entity.x, entity.y);
    return { shard, entity, collided: res.collided };
  }

  getShardByChunkCoords(cx, cy) {
    return this.getShard(chunkKeyFromCoords(cx, cy));
  }

  sitEntityOnSeat(entityId, seatId = null) {
    const found = this.findEntity(entityId);
    if (!found) {
      return { ok: false, error: 'Entity not found.' };
    }
    const { shard, entity } = found;

    if (seatId === null || seatId === 'stand') {
      entity.seatedOn = null;
      entity.seatedLabel = null;
      return { ok: true, stoodUp: true, shard, entity };
    }

    if (entity.alive === false) {
      return { ok: false, error: 'Cannot sit while defeated.', shard, entity };
    }

    let seat = null;
    if (seatId === 'nearest') {
      seat = findNearestSeat(shard.scene, entity.x, entity.y, 14);
    } else {
      const seats = shard.scene.seats || [];
      seat = seats.find((s) => s.id === seatId)
        || (shard.scene.interactables || []).find((s) => s.id === seatId && (s.sittable === true || s.kind === 'seat'))
        || null;
    }

    if (!seat) {
      return { ok: false, error: 'No nearby seat found.', shard, entity };
    }

    const seatPos = seat.seatPos || { x: seat.x, y: seat.y };
    const dist = Math.hypot(entity.x - seatPos.x, entity.y - seatPos.y);
    if (dist > 16) {
      return {
        ok: false,
        error: 'Seat is too far away (must be within 16 ft).',
        distanceFt: Number(dist.toFixed(2)),
        shard,
        entity,
      };
    }

    entity.x = Number(seatPos.x.toFixed(2));
    entity.y = Number(seatPos.y.toFixed(2));
    entity.seatedOn = seat.id;
    entity.seatedLabel = seat.label || 'Seat';
    const rt = ensureCombatantRtState(entity);
    rt.facingRad = Number((seat.seatFacingRad ?? 0).toFixed(4));
    shard.grid.upsert(entity.id, entity.x, entity.y);

    return { ok: true, seated: true, seat, shard, entity };
  }

  _findClearChunkSpawn(scene, desiredX, desiredY, radiusFt = 2.5) {
    const wFt = scene?.widthFt || 120;
    const hFt = scene?.heightFt || 90;
    const walls = scene?.walls || [];
    const obstacles = scene?.obstacles || [];
    const bounds = { widthFt: wFt, heightFt: hFt };

    const initialProbe = resolveBoundaryCollision(
      desiredX,
      desiredY,
      desiredX,
      desiredY,
      radiusFt,
      walls,
      obstacles,
      bounds,
      false
    );
    if (!initialProbe.collided) {
      return { x: Number(desiredX.toFixed(2)), y: Number(desiredY.toFixed(2)) };
    }

    const safeMargin = EDGE_TRIGGER_MARGIN_FT + radiusFt + 1.5;
    const minX = safeMargin;
    const maxX = wFt - safeMargin;
    const minY = safeMargin;
    const maxY = hFt - safeMargin;

    for (const ringFt of [2, 4, 6, 8, 10, 12, 16, 20]) {
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2;
        const cx = Math.max(minX, Math.min(maxX, desiredX + Math.cos(angle) * ringFt));
        const cy = Math.max(minY, Math.min(maxY, desiredY + Math.sin(angle) * ringFt));
        const probe = resolveBoundaryCollision(cx, cy, cx, cy, radiusFt, walls, obstacles, bounds, false);
        if (!probe.collided) {
          return { x: Number(cx.toFixed(2)), y: Number(cy.toFixed(2)) };
        }
      }
    }

    const fallback = scene?.safeSpawn || { x: wFt * 0.5, y: hFt * 0.5 };
    return { x: Number(fallback.x.toFixed(2)), y: Number(fallback.y.toFixed(2)) };
  }

  checkEdgeChunkTransition(entityId) {
    const found = this.findEntity(entityId);
    if (!found) return null;
    const { shard, entity } = found;
    if (entity.kind !== 'player' || entity.alive === false) return null;

    const r = entity.radiusFt || 2.5;
    const transition = getNeighborChunkTransition(shard.scene, entity.x, entity.y, r);
    if (!transition) return null;

    const destShard = this.getShard(transition.targetSceneId);
    const clearSpawn = this._findClearChunkSpawn(destShard?.scene, transition.spawnX, transition.spawnY, r);

    const nextRes = this.joinEntity(transition.targetSceneId, {
      ...entity,
      x: clearSpawn.x,
      y: clearSpawn.y,
      seatedOn: null,
      seatedLabel: null,
    });

    return {
      transitioned: true,
      transition: {
        ...transition,
        spawnX: nextRes.entity.x,
        spawnY: nextRes.entity.y,
      },
      shard: nextRes.shard,
      entity: nextRes.entity,
    };
  }

  /** Executes a live real-time PF2e-ORC skill against the shard's entities. */
  executeRealtimeSkill(entityId, payload = {}, nowMs = Date.now()) {
    const found = this.findEntity(entityId);
    if (!found) {
      return {
        ok: false,
        shard: null,
        vfx: [],
        floatingTexts: [],
        hits: [],
        error: 'Entity not found in active shard.',
      };
    }
    const { shard, entity } = found;
    if (this.worldPaused) {
      return {
        ok: false,
        shard,
        actor: entity,
        vfx: [],
        floatingTexts: [],
        hits: [],
        error: 'World simulation is paused.',
      };
    }

    const skillId = String(payload?.skillId || payload?.skill || 'strike').trim();
    const rawX = payload?.targetX ?? payload?.x;
    const rawY = payload?.targetY ?? payload?.y;
    const targetX = rawX !== undefined && rawX !== null && Number.isFinite(Number(rawX)) ? Number(rawX) : undefined;
    const targetY = rawY !== undefined && rawY !== null && Number.isFinite(Number(rawY)) ? Number(rawY) : undefined;
    const targetId = payload?.targetId ? String(payload.targetId) : undefined;

    if (payload?.facingRad !== undefined && payload?.facingRad !== null && Number.isFinite(Number(payload.facingRad))) {
      ensureCombatantRtState(entity).facingRad = Number(payload.facingRad);
    }

    const liveEntities = [];
    for (const ent of shard.entities.values()) {
      if (ent.kind !== 'bot') liveEntities.push(ent);
    }

    const res = triggerRealtimeSkill(entity, skillId, {
      targetX,
      targetY,
      targetId,
      entities: liveEntities,
      scene: shard.scene,
      nowMs,
    });

    if (!res.ok) {
      return {
        ok: false,
        shard,
        actor: entity,
        skillId,
        reason: res.reason,
        vfx: [],
        floatingTexts: [],
        hits: [],
        error: SKILL_ERROR_MESSAGES[res.reason] || `Skill failed (${res.reason || 'unknown'}).`,
      };
    }

    return {
      ok: true,
      shard,
      actor: entity,
      skillId: res.skillId,
      skillName: res.skillName,
      costPips: res.costPips,
      pipsRemaining: res.pipsRemaining,
      mapPenalty: res.mapPenalty,
      mapCount: res.mapCount,
      hits: res.hits || [],
      vfx: res.vfx || [],
      floatingTexts: res.floatingTexts || [],
      error: null,
    };
  }

  /** Moderator / Self Unstuck: frees any player stuck inside a wall or corner! */
  unstuckEntity(entityId, forceToSpawn = false) {
    const found = this.findEntity(entityId);
    if (!found) return null;
    const { shard, entity } = found;
    const safeSpawn = shard.scene.safeSpawn || { x: 49.5, y: 51.5 };
    const dest = forceToSpawn
      ? { x: safeSpawn.x, y: safeSpawn.y, usedFallback: true }
      : findSafeUnstuckPosition(
          entity.x, entity.y, entity.radiusFt || 2.5,
          shard.scene.walls || [], safeSpawn,
          { widthFt: shard.scene.widthFt || 120, heightFt: shard.scene.heightFt || 90 }
        );
    const prev = { x: entity.x, y: entity.y };
    entity.x = dest.x;
    entity.y = dest.y;
    shard.grid.upsert(entity.id, entity.x, entity.y);
    return { shard, entity, prev, dest };
  }

  /** Force a player into a wall deliberately (for F3 Debug HUD Unstuck testing!) */
  forceStuckEntity(entityId) {
    const found = this.findEntity(entityId);
    if (!found) return null;
    const { shard, entity } = found;
    const wall = (shard.scene.walls || []).find((w) => w.type === 'wall');
    if (wall) {
      entity.x = Number(((wall.x1 + wall.x2) / 2).toFixed(1));
      entity.y = Number(((wall.y1 + wall.y2) / 2).toFixed(1));
    } else {
      entity.x = 1;
      entity.y = 1;
    }
    shard.grid.upsert(entity.id, entity.x, entity.y);
    return { shard, entity, isStuck: isTokenStuckInWall(entity.x, entity.y, entity.radiusFt || 2.5, shard.scene.walls || []) };
  }

  getAoiEntities(sceneId, x, y, radiusFt = 110) {
    const shard = this.getShard(sceneId);
    const totalInShard = shard.entities.size;
    const ids = shard.grid.queryRadius(x, y, radiusFt);
    const visible = [];
    for (const id of ids) {
      const e = shard.entities.get(id);
      if (e) visible.push(e);
    }
    visible.sort((a, b) => String(a.id).localeCompare(String(b.id)));
    this.totalBroadcasts += 1;
    if (totalInShard > visible.length) {
      this.aoiSavedBroadcasts += (totalInShard - visible.length);
    }
    return visible;
  }

  /** Spawns N lightweight Virtual MMO Stress-Test Bots (10..2000) across scenes */
  setBotSwarm(count = 0, sceneId = 'oakhaven_square') {
    const target = Math.max(0, Math.min(2000, Math.floor(Number(count) || 0)));
    // Remove all existing bots
    for (const botId of this.bots.keys()) {
      this.leaveEntity(botId);
    }
    this.bots.clear();

    const shard = this.getShard(sceneId);
    const w = shard.scene.widthFt || 140;
    const h = shard.scene.heightFt || 100;
    const colors = ['#38bdf8', '#a855f7', '#22c55e', '#f59e0b', '#ec4899'];

    for (let i = 0; i < target; i++) {
      const id = `bot-${i + 1}`;
      const bx = 18 + ((i * 37) % Math.max(20, w - 36));
      const by = 18 + ((i * 53) % Math.max(20, h - 36));
      const bot = {
        id,
        kind: 'bot',
        name: `MMO-Bot #${i + 1}`,
        x: bx,
        y: by,
        vx: (Math.cos(i * 1.7) * 8),
        vy: (Math.sin(i * 2.3) * 8),
        radiusFt: 2.0,
        color: colors[i % colors.length],
        hp: 20,
        maxHp: 20,
        ac: 16,
        sceneId,
      };
      this.bots.set(id, bot);
      this.joinEntity(sceneId, bot);
    }
    return { activeBots: this.bots.size, sceneId };
  }

  /**
   * Authoritative 20 Hz Simulation Tick (dtSec = 0.05)
   * Advances BOTH the Virtual Bot Swarm AND real-time PF2e combat/AI on every shard with active players.
   *
   * @returns {Array<{ sceneId: string, vfxEvents: Array<object>, floatingTexts: Array<object>, telegraphs: Array<object>, mutated: boolean }>}
   */
  tick(dtSec = 0.05, nowMs = Date.now()) {
    const t0 = performance.now();
    this.tickCount += 1;
    const rtOutputs = [];

    if (!this.worldPaused) {
      if (this.worldTimeAuto) {
        this.worldTimeHours = advanceWorldHour(this.worldTimeHours, dtSec, this.dayCycleMinutes);
      }

      // 1. Advance virtual MMO stress-test bot swarm smoothly
      if (this.bots.size > 0) {
        for (const bot of this.bots.values()) {
          const shard = this.shards.get(bot.sceneId);
          if (!shard) continue;
          const w = shard.scene.widthFt || 140;
          const h = shard.scene.heightFt || 100;
          let nx = bot.x + bot.vx * dtSec;
          let ny = bot.y + bot.vy * dtSec;
          if (nx < 8 || nx > w - 8) { bot.vx *= -1; nx = Math.max(8, Math.min(w - 8, nx)); }
          if (ny < 8 || ny > h - 8) { bot.vy *= -1; ny = Math.max(8, Math.min(h - 8, ny)); }
          bot.x = Number(nx.toFixed(1));
          bot.y = Number(ny.toFixed(1));
          const live = shard.entities.get(bot.id);
          if (live) {
            live.x = bot.x;
            live.y = bot.y;
            shard.grid.upsert(bot.id, live.x, live.y);
          }
        }
      }

      // 2. Step real-time PF2e combat, action pips, telegraphs & autonomous monster AI on active shards
      for (const shard of this.shards.values()) {
        let hasActivePlayer = false;
        const combatEntities = [];
        for (const ent of shard.entities.values()) {
          if (ent.kind === 'bot') continue;
          if (ent.kind === 'player') hasActivePlayer = true;
          combatEntities.push(ent);
        }

        if (!hasActivePlayer) {
          shard.lastTelegraphs = [];
          continue;
        }

        const step = stepRealtimeShard(shard.scene, combatEntities, dtSec, nowMs);
        for (let i = 0; i < combatEntities.length; i++) {
          const ent = combatEntities[i];
          shard.grid.upsert(ent.id, ent.x, ent.y);
        }
        shard.lastTelegraphs = step.telegraphs;
        rtOutputs.push({
          sceneId: shard.id,
          vfxEvents: step.vfxEvents,
          floatingTexts: step.floatingTexts,
          telegraphs: step.telegraphs,
          mutated: step.mutated,
        });
      }
    }

    this.lastTickMs = Number((performance.now() - t0).toFixed(3));
    return rtOutputs;
  }

  getTelemetry() {
    let realPlayers = 0;
    let totalEntities = 0;
    const shardSummary = [];
    for (const s of this.shards.values()) {
      let players = 0;
      let bots = 0;
      let npcs = 0;
      for (const e of s.entities.values()) {
        if (e.kind === 'player') players += 1;
        else if (e.kind === 'bot') bots += 1;
        else npcs += 1;
      }
      realPlayers += players;
      totalEntities += s.entities.size;
      shardSummary.push({ id: s.id, name: s.scene.name, players, bots, npcs, total: s.entities.size });
    }
    return {
      worldPaused: this.worldPaused,
      worldTime: this.getWorldTimeState(),
      tickCount: this.tickCount,
      lastTickMs: this.lastTickMs,
      realPlayers,
      activeBots: this.bots.size,
      totalEntities,
      aoiSavedBroadcasts: this.aoiSavedBroadcasts,
      shards: shardSummary,
    };
  }
}

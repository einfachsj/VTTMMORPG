/**
 * VTTMMORPG // Authoritative 20 Hz Real-Time Tactical MMO-RPG Server
 * Node 22+ ESM · Express 5 · ws WebSockets · node:sqlite WAL · Spatial AOI Sharding · 20 Hz Combat
 * Standalone Web & WebSocket Server (Node 22+ ESM).
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import { WebSocketServer, WebSocket } from 'ws';

import { loadConfig, PROJECT_ROOT } from './config.js';
import { SqliteStorageAdapter } from './db/sqlite-store.js';
import { AdminAuthService } from './auth/admin-auth.js';
import { ShardManager } from './mmo/shard-manager.js';
import { TradeMarketService } from './mmo/trade-market.js';
import { createApiRouter } from './routes/api-routes.js';
import { createStoryDirectorFromConfig } from './ai/story-director-hook.js';
import { generateWorld } from '../shared/world/world-generator.js';
import { chunkKeyFromCoords, parseChunkCoordsFromSceneId } from '../shared/world/world-chunks.js';
import { MSG, makePacket } from '../shared/protocol/messages.js';
import { rollDice } from '../shared/pf2e/math.js';
import {
  createSimulationPreset,
  performCombatAction,
  stepAiAction,
  endCurrentTurn,
} from '../shared/pf2e/combat-engine.js';

function stripProxyAndBase(rawUrl, basePaths = []) {
  let u = rawUrl || '/';
  const list = Array.isArray(basePaths) ? basePaths : [basePaths];
  for (const base of list) {
    if (!base || base === '/') continue;
    if (u === base || u.startsWith(`${base}/`) || u.startsWith(`${base}?`)) {
      u = u.slice(base.length) || '/';
      break;
    }
  }
  return u;
}

/**
 * Produces a wire-compact entity snapshot containing live real-time combat state
 * (`pips, maxPips, mapCount, mapDecaySec, shieldUpSec, reactionCd, frightened, facingRad, windup, alive`)
 * suitable for 20 Hz AOI deltas.
 */
export function serializeEntityForClient(ent) {
  if (!ent) return ent;
  const rt = ent.rt;
  const isAlive = ent.alive !== false && (ent.hp ?? 0) > 0;
  const compactRt = rt
    ? {
        pips: Number((rt.pips ?? 0).toFixed(2)),
        maxPips: rt.maxPips ?? 3,
        mapCount: rt.mapCount ?? 0,
        mapDecaySec: Number((rt.mapDecaySec ?? 0).toFixed(2)),
        shieldUpSec: Number((rt.shieldUpSec ?? 0).toFixed(2)),
        reactionCd: Number((rt.reactionCd ?? 0).toFixed(2)),
        frightened: rt.frightened ?? 0,
        facingRad: Number((rt.facingRad ?? 0).toFixed(3)),
        windup: rt.windup
          ? {
              id: rt.windup.id,
              angleRad: Number((rt.windup.angleRad ?? 0).toFixed(3)),
              rangeFt: rt.windup.rangeFt,
              arcDeg: rt.windup.arcDeg,
              progress: Number(
                Math.max(0, Math.min(1, (rt.windup.elapsed || 0) / Math.max(0.05, rt.windup.duration || 0.85))).toFixed(2)
              ),
            }
          : null,
        alive: isAlive,
        attackBonus: rt.attackBonus,
        damageFormula: rt.damageFormula,
        agile: Boolean(rt.agile),
      }
    : null;

  return {
    ...ent,
    alive: isAlive,
    seatedOn: ent.seatedOn || null,
    seatedLabel: ent.seatedLabel || null,
    rt: compactRt,
  };
}

export function createVttServer(configOverrides = {}) {
  const config = loadConfig(configOverrides);
  const versionPath = path.join(PROJECT_ROOT, 'VERSION');
  const version = fs.existsSync(versionPath) ? fs.readFileSync(versionPath, 'utf8').trim() : 'v000002';

  const store = new SqliteStorageAdapter(config.sqlitePath);
  const adminAuth = new AdminAuthService(config, store);
  const shardManager = new ShardManager(store);
  const tradeMarket = new TradeMarketService(store, config);
  const storyDirector = createStoryDirectorFromConfig(config.gameConfig);

  // Active World (from saved WorldPack or World Map V2 1:1 Atlas)
  let activeWorld = (() => {
    const pack = store.getActiveWorldPack();
    if (pack) return generateWorld(pack.seed ?? config.worldSeed, pack.scale ?? config.worldScale, pack);
    return generateWorld(config.worldSeed, config.worldScale);
  })();

  function rebuildWorldFromPack(pack) {
    activeWorld = generateWorld(pack.seed ?? config.worldSeed, pack.scale ?? config.worldScale, pack);
    return activeWorld;
  }

  // Shared live tactical simulation session (idle until started via API or WS)
  const initialCombat = createSimulationPreset('tavern-skirmish', config.worldSeed);
  initialCombat.encounter.status = 'idle';
  const combatState = { encounter: initialCombat.encounter, rng: initialCombat.rng };

  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    const rawPath = (req.url || '/').split('?')[0];
    const query = (req.url || '').includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    const ref = String(req.headers.referer || '');
    const isProxyReq = false;
    if (req.method === 'GET' && !isProxyReq && rawPath === '/pathfinder') {
      return res.redirect(302, `${rawPath}/${query}`);
    }
    req.url = stripProxyAndBase(req.url, config.basePaths);
    next();
  });
  app.use((req, res, next) => {
    if (req.path.startsWith('/admin')) {
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    } else {
      res.removeHeader('X-Frame-Options');
      res.setHeader('Content-Security-Policy', "frame-ancestors 'self';");
    }
    next();
  });

  app.use(cookieParser());
  app.use(express.json({ limit: '12mb' }));

  // Connected WS Clients Registry
  /** @type {Map<string, { ws: WebSocket, id: string, name: string, sceneId: string, charId: string|null, isAdmin: boolean, color: string }>} */
  const clients = new Map();

  function sendTo(ws, type, payload, reqId = null) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(makePacket(type, payload, reqId)));
    }
  }

  function broadcastAll(type, payload) {
    const raw = JSON.stringify(makePacket(type, payload));
    for (const c of clients.values()) {
      if (c.ws.readyState === WebSocket.OPEN) c.ws.send(raw);
    }
  }

  function broadcastScene(sceneId, type, payload) {
    const raw = JSON.stringify(makePacket(type, payload));
    for (const c of clients.values()) {
      if (c.sceneId === sceneId && c.ws.readyState === WebSocket.OPEN) c.ws.send(raw);
    }
  }

  function broadcastSceneDelta(sceneId, extra = {}) {
    const aoiRadius = Number(config.gameConfig?.server?.aoiRadiusFt || 115);
    const telegraphs = shardManager.getTelegraphs(sceneId);
    const worldTime = shardManager.getWorldTimeState();
    for (const c of clients.values()) {
      if (c.sceneId !== sceneId || c.ws.readyState !== WebSocket.OPEN) continue;
      const found = shardManager.findEntity(c.id);
      if (!found) continue;
      const visible = shardManager
        .getAoiEntities(sceneId, found.entity.x, found.entity.y, aoiRadius)
        .map(serializeEntityForClient);
      sendTo(c.ws, MSG.WORLD_DELTA, {
        sceneId,
        entities: visible,
        telegraphs,
        worldTime,
        fullSnapshot: true,
        partial: false,
        ...extra,
      });
    }
  }

  function getConnectionsSummary() {
    return [...clients.values()].map((c) => {
      const ent = shardManager.findEntity(c.id)?.entity;
      return {
        id: c.id,
        name: c.name,
        sceneId: c.sceneId,
        charId: c.charId,
        isAdmin: c.isAdmin,
        x: ent?.x ?? 0,
        y: ent?.y ?? 0,
      };
    });
  }

  // 3. Mount REST APIs
  const apiRouter = createApiRouter({
    config,
    version,
    store,
    adminAuth,
    shardManager,
    tradeMarket,
    combatState,
    storyDirector,
    broadcastAll,
    broadcastScene,
    serializeEntityForClient,
    getConnectionsSummary,
    getActiveWorld: () => activeWorld,
    rebuildWorldFromPack,
  });
  app.use('/api', apiRouter);

  // 4. Static Mounting: Shared Isomorphic ESM, Admin Dashboard, Documentation, Client
  app.use('/shared', express.static(path.join(PROJECT_ROOT, 'shared'), { etag: true }));
  app.use('/admin', express.static(path.join(PROJECT_ROOT, 'admin'), { index: 'index.html' }));
  app.get('/docs', (req, res, next) => {
    if (!req.path.endsWith('/')) return res.redirect(302, 'docs/');
    next();
  });
  app.use('/docs', express.static(path.join(PROJECT_ROOT, 'docs'), { index: 'index.html' }));
  app.use('/', express.static(path.join(PROJECT_ROOT, 'client'), { index: 'index.html' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });

  server.on('upgrade', (req, socket, head) => {
    const cleanUrl = stripProxyAndBase(req.url || '/ws', config.basePaths);
    if (cleanUrl.startsWith('/ws')) {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    const clientId = `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const colors = ['#d4a64a', '#38bdf8', '#a855f7', '#22c55e', '#f472b6', '#fb923c'];
    const defaultChar = store.getCharacter('preset-bram');
    const client = {
      ws,
      id: clientId,
      name: defaultChar?.name || `Traveler-${clientId.slice(-4)}`,
      sceneId: config.startMapId || 'tavern_unterwegs',
      charId: defaultChar?.id || 'preset-bram',
      isAdmin: false,
      color: colors[clients.size % colors.length],
    };
    clients.set(clientId, client);

    const joined = shardManager.joinEntity(client.sceneId, {
      id: client.id,
      kind: 'player',
      disposition: 'player',
      name: client.name,
      color: client.color,
      charId: client.charId,
      ancestryId: defaultChar?.ancestryId || 'human',
      portrait: defaultChar?.portrait || './assets/tokens/hero_human.png',
      appearance: defaultChar?.appearance || { tokenTier: 'normal' },
    });

    const aoiRadius = Number(config.gameConfig?.server?.aoiRadiusFt || 115);
    sendTo(ws, MSG.WELCOME, {
      clientId: client.id,
      version,
      gameConfig: config.gameConfig,
      world: activeWorld,
      scenes: store.listScenes(),
      scene: joined.shard.scene,
      entities: shardManager
        .getAoiEntities(client.sceneId, joined.entity.x, joined.entity.y, aoiRadius)
        .map(serializeEntityForClient),
      telegraphs: shardManager.getTelegraphs(client.sceneId),
      chatHistory: store.listChatMessages(20),
      combat: combatState.encounter,
      worldPaused: shardManager.worldPaused,
      worldTime: shardManager.getWorldTimeState(),
    });

    ws.on('message', async (raw) => {
      let msg;
      try { msg = JSON.parse(String(raw)); } catch { return; }
      const { t, p = {}, reqId = null } = msg || {};

      if (t === MSG.PING) {
        sendTo(ws, MSG.PONG, { clientTs: p.clientTs, serverTs: Date.now() }, reqId);
        return;
      }

      if (t === MSG.HELLO) {
        if (p.name) client.name = String(p.name).trim().slice(0, 32) || client.name;
        if (p.charId) client.charId = String(p.charId);
        if (p.adminToken && adminAuth.verifyToken(p.adminToken)) client.isAdmin = true;
        const charDoc = client.charId ? store.getCharacter(client.charId) : null;
        if (charDoc) {
          shardManager.syncPlayerCharacterStats(client.id, charDoc);
        }
        const found = shardManager.findEntity(client.id);
        if (found) {
          found.entity.name = client.name;
          found.entity.charId = client.charId;
          if (p.ancestryId || charDoc?.ancestryId) found.entity.ancestryId = p.ancestryId || charDoc.ancestryId;
          if (p.portrait || charDoc?.portrait) found.entity.portrait = p.portrait || charDoc.portrait;
          if (p.appearance || charDoc?.appearance) found.entity.appearance = p.appearance || charDoc.appearance;
          broadcastScene(client.sceneId, MSG.WORLD_DELTA, {
            sceneId: client.sceneId,
            partial: true,
            entities: [serializeEntityForClient(found.entity)],
            telegraphs: shardManager.getTelegraphs(client.sceneId),
          });
        }
        store.upsertUser({ id: client.id, username: client.name });
        return;
      }

      if (t === MSG.SCENE_JOIN) {
        const targetScene = String(p.sceneId || config.startMapId || 'tavern_unterwegs');
        const prevEnt = shardManager.findEntity(client.id)?.entity;
        const res = shardManager.joinEntity(targetScene, {
          ...(prevEnt || {}),
          id: client.id,
          kind: 'player',
          disposition: 'player',
          name: client.name,
          color: client.color,
          charId: client.charId,
          ancestryId: prevEnt?.ancestryId || 'human',
          portrait: prevEnt?.portrait || './assets/tokens/hero_human.png',
          appearance: prevEnt?.appearance || { tokenTier: 'normal' },
          x: Number.isFinite(p.x) ? p.x : undefined,
          y: Number.isFinite(p.y) ? p.y : undefined,
          seatedOn: null,
          seatedLabel: null,
        });
        client.sceneId = res.shard.id;
        sendTo(ws, MSG.SCENE_SNAPSHOT, {
          scene: res.shard.scene,
          entities: shardManager
            .getAoiEntities(client.sceneId, res.entity.x, res.entity.y, aoiRadius)
            .map(serializeEntityForClient),
          telegraphs: shardManager.getTelegraphs(client.sceneId),
          combat: combatState.encounter,
          worldTime: shardManager.getWorldTimeState(),
        }, reqId);
        return;
      }

      if (t === MSG.CHUNK_TRANSITION) {
        const prevFound = shardManager.findEntity(client.id);
        const prevEnt = prevFound?.entity;
        const prevScene = prevFound?.shard?.scene;
        const prevSceneId = client.sceneId;
        const fromCoords = prevScene?.chunkCoords || parseChunkCoordsFromSceneId(prevSceneId) || { cx: 0, cy: 0 };

        const hasCoords = (
          p.cx !== undefined && p.cx !== null &&
          p.cy !== undefined && p.cy !== null &&
          Number.isFinite(Number(p.cx)) && Number.isFinite(Number(p.cy))
        );
        const targetSceneId = hasCoords
          ? chunkKeyFromCoords(Number(p.cx), Number(p.cy))
          : String(p.sceneId || config.startMapId || 'tavern_unterwegs');

        const res = shardManager.joinEntity(targetSceneId, {
          ...(prevEnt || {}),
          id: client.id,
          kind: 'player',
          disposition: 'player',
          name: client.name,
          color: client.color,
          charId: client.charId,
          ancestryId: prevEnt?.ancestryId || 'human',
          portrait: prevEnt?.portrait || './assets/tokens/hero_human.png',
          appearance: prevEnt?.appearance || { tokenTier: 'normal' },
          x: p.x !== undefined && p.x !== null && Number.isFinite(Number(p.x)) ? Number(p.x) : undefined,
          y: p.y !== undefined && p.y !== null && Number.isFinite(Number(p.y)) ? Number(p.y) : undefined,
          seatedOn: null,
          seatedLabel: null,
        });

        client.sceneId = res.shard.id;
        const targetCoords = res.shard.scene?.chunkCoords || parseChunkCoordsFromSceneId(res.shard.id) || { cx: 0, cy: 0 };
        const transition = {
          direction: p.direction || 'warp',
          fromCx: fromCoords.cx,
          fromCy: fromCoords.cy,
          targetCx: targetCoords.cx,
          targetCy: targetCoords.cy,
          targetSceneId: res.shard.id,
          spawnX: res.entity.x,
          spawnY: res.entity.y,
        };

        sendTo(ws, MSG.SCENE_SNAPSHOT, {
          scene: res.shard.scene,
          entities: shardManager
            .getAoiEntities(client.sceneId, res.entity.x, res.entity.y, aoiRadius)
            .map(serializeEntityForClient),
          telegraphs: shardManager.getTelegraphs(client.sceneId),
          combat: combatState.encounter,
          worldTime: shardManager.getWorldTimeState(),
          transition,
        }, reqId);

        broadcastScene(res.shard.id, MSG.WORLD_DELTA, {
          sceneId: res.shard.id,
          partial: true,
          entities: [serializeEntityForClient(res.entity)],
          telegraphs: shardManager.getTelegraphs(res.shard.id),
        });
        if (prevSceneId && prevSceneId !== res.shard.id) {
          broadcastSceneDelta(prevSceneId);
        }
        return;
      }

      if (t === MSG.SIT_CHAIR) {
        const seatArg = (p.stand === true || p.seatId === null || p.seatId === 'stand')
          ? 'stand'
          : (p.seatId ?? 'nearest');
        const res = shardManager.sitEntityOnSeat(client.id, seatArg);
        if (!res?.ok) {
          sendTo(ws, MSG.ERROR, {
            error: res?.error || 'Unable to sit on seat.',
            reason: 'sit_failed',
            seatId: seatArg,
          }, reqId);
          return;
        }
        broadcastScene(client.sceneId, MSG.WORLD_DELTA, {
          sceneId: client.sceneId,
          partial: true,
          entities: [serializeEntityForClient(res.entity)],
          telegraphs: shardManager.getTelegraphs(client.sceneId),
        });
        return;
      }

      if (t === MSG.DOOR_TOGGLE) {
        const toggled = shardManager.toggleDoor(client.sceneId, String(p.doorId || ''));
        if (toggled) {
          broadcastScene(client.sceneId, MSG.SCENE_PATCH, { scene: toggled.scene, toggledDoorId: toggled.door.id, open: toggled.door.open });
        }
        return;
      }

      if (t === MSG.MOVE_STEER) {
        const wallBypass = Boolean(p.wallBypass && client.isAdmin);
        const cur = shardManager.findEntity(client.id)?.entity;
        if (!cur) return;
        const tx = p.x !== undefined && p.x !== null && Number.isFinite(Number(p.x)) ? Number(p.x) : cur.x;
        const ty = p.y !== undefined && p.y !== null && Number.isFinite(Number(p.y)) ? Number(p.y) : cur.y;
        const facingRad = p.facingRad !== undefined && p.facingRad !== null && Number.isFinite(Number(p.facingRad))
          ? Number(p.facingRad)
          : null;
        const moved = shardManager.moveEntity(client.id, tx, ty, {
          wallBypass,
          maxStepFt: 18,
          facingRad,
        });
        if (moved) {
          if (!wallBypass) {
            const tr = shardManager.checkEdgeChunkTransition(client.id);
            if (tr?.transitioned) {
              const prevSceneId = client.sceneId;
              client.sceneId = tr.shard.id;
              sendTo(ws, MSG.SCENE_SNAPSHOT, {
                scene: tr.shard.scene,
                entities: shardManager
                  .getAoiEntities(client.sceneId, tr.entity.x, tr.entity.y, aoiRadius)
                  .map(serializeEntityForClient),
                telegraphs: shardManager.getTelegraphs(client.sceneId),
                combat: combatState.encounter,
                worldTime: shardManager.getWorldTimeState(),
                transition: tr.transition,
              }, reqId);
              broadcastScene(tr.shard.id, MSG.WORLD_DELTA, {
                sceneId: tr.shard.id,
                partial: true,
                entities: [serializeEntityForClient(tr.entity)],
                telegraphs: shardManager.getTelegraphs(tr.shard.id),
              });
              if (prevSceneId && prevSceneId !== tr.shard.id) {
                broadcastSceneDelta(prevSceneId);
              }
              return;
            }
          }
          broadcastScene(client.sceneId, MSG.WORLD_DELTA, {
            sceneId: client.sceneId,
            partial: true,
            entities: [serializeEntityForClient(moved.entity)],
            telegraphs: shardManager.getTelegraphs(client.sceneId),
            collided: moved.collided,
          });
        }
        return;
      }

      if (t === MSG.MOVE_INTENT) {
        const wallBypass = Boolean(p.wallBypass && client.isAdmin);
        const facingRad = p.facingRad !== undefined && p.facingRad !== null && Number.isFinite(Number(p.facingRad))
          ? Number(p.facingRad)
          : null;
        const moved = shardManager.moveEntity(client.id, Number(p.x), Number(p.y), { wallBypass, facingRad });
        if (moved) {
          if (!wallBypass) {
            const tr = shardManager.checkEdgeChunkTransition(client.id);
            if (tr?.transitioned) {
              const prevSceneId = client.sceneId;
              client.sceneId = tr.shard.id;
              sendTo(ws, MSG.SCENE_SNAPSHOT, {
                scene: tr.shard.scene,
                entities: shardManager
                  .getAoiEntities(client.sceneId, tr.entity.x, tr.entity.y, aoiRadius)
                  .map(serializeEntityForClient),
                telegraphs: shardManager.getTelegraphs(client.sceneId),
                combat: combatState.encounter,
                worldTime: shardManager.getWorldTimeState(),
                transition: tr.transition,
              }, reqId);
              broadcastScene(tr.shard.id, MSG.WORLD_DELTA, {
                sceneId: tr.shard.id,
                partial: true,
                entities: [serializeEntityForClient(tr.entity)],
                telegraphs: shardManager.getTelegraphs(tr.shard.id),
              });
              if (prevSceneId && prevSceneId !== tr.shard.id) {
                broadcastSceneDelta(prevSceneId);
              }
              return;
            }
          }
          broadcastScene(client.sceneId, MSG.WORLD_DELTA, {
            sceneId: client.sceneId,
            partial: true,
            entities: [serializeEntityForClient(moved.entity)],
            telegraphs: shardManager.getTelegraphs(client.sceneId),
            collided: moved.collided,
          });
        }
        return;
      }

      if (t === MSG.RT_SKILL) {
        const nowMs = Date.now();
        const res = shardManager.executeRealtimeSkill(client.id, p, nowMs);
        if (!res.ok) {
          sendTo(ws, MSG.ERROR, {
            error: res.error || 'Realtime skill execution failed.',
            reason: res.reason || 'skill_failed',
            skillId: p.skillId || p.skill || null,
          }, reqId);
          return;
        }
        if ((res.vfx && res.vfx.length > 0) || (res.floatingTexts && res.floatingTexts.length > 0)) {
          broadcastScene(client.sceneId, MSG.RT_VFX, {
            sceneId: client.sceneId,
            actorId: client.id,
            skillId: res.skillId,
            vfx: res.vfx,
            floatingTexts: res.floatingTexts,
            hits: res.hits,
          });
        }
        broadcastSceneDelta(client.sceneId);
        return;
      }

      if (t === MSG.CHAT_SEND || t === MSG.SPEECH_BUBBLE) {
        const text = String(p.text || '').trim().slice(0, 400);
        if (!text) return;

        // Slash Command: /unstuck
        if (text === '/unstuck') {
          const u = shardManager.unstuckEntity(client.id, false);
          if (u) {
            broadcastScene(client.sceneId, MSG.TOKEN_TELEPORT, { entityId: client.id, x: u.entity.x, y: u.entity.y, reason: 'self_unstuck' });
            broadcastScene(client.sceneId, MSG.SPEECH_BUBBLE, { entityId: client.id, name: client.name, text: '🧭 Unstuck!', ts: Date.now(), ttl: 3200 });
          }
          return;
        }

        // Slash Command: /roll or /r
        if (text.startsWith('/roll ') || text.startsWith('/r ')) {
          const expr = text.replace(/^\/(roll|r)\s+/i, '').trim();
          try {
            const rolled = rollDice(expr);
            const diceText = `🎲 ${expr} = ${rolled.total}`;
            const diceMsg = store.addChatMessage({
              sceneId: client.sceneId, senderId: client.id, senderName: client.name,
              kind: 'roll', text: diceText, meta: rolled,
            });
            broadcastScene(client.sceneId, MSG.CHAT_MESSAGE, diceMsg);
            broadcastScene(client.sceneId, MSG.SPEECH_BUBBLE, { entityId: client.id, name: client.name, text: diceText, ts: Date.now(), ttl: 5500 });
          } catch (err) {
            sendTo(ws, MSG.ERROR, { error: `Invalid dice formula: ${err.message}` });
          }
          return;
        }

        // Pass speech through the modular AI Story-Director Hook (Pass-Through when AI disabled!)
        const found = shardManager.findEntity(client.id);
        const activeCharDoc = client.charId ? store.getCharacter(client.charId) : null;
        const nearbyNpcs = found
          ? shardManager.getAoiEntities(client.sceneId, found.entity.x, found.entity.y, 45).filter((e) => e.kind !== 'player')
          : [];
        const storyResult = await storyDirector.onPlayerSpeech({
          playerId: client.id,
          playerName: client.name,
          character: activeCharDoc,
          text,
          sceneId: client.sceneId,
          positionFt: found ? { x: found.entity.x, y: found.entity.y } : null,
          nearbyNpcs,
        });

        const bubbleText = storyResult.speechBubble || text;
        const ttl = Number(config.gameConfig?.gameplay?.speechBubbleDurationMs || 6500);
        broadcastScene(client.sceneId, MSG.SPEECH_BUBBLE, {
          entityId: client.id,
          name: client.name,
          text: bubbleText,
          ts: Date.now(),
          ttl,
        });

        const saved = store.addChatMessage({
          sceneId: client.sceneId,
          senderId: client.id,
          senderName: client.name,
          channel: p.channel || 'scene',
          kind: p.kind || 'speech',
          text: bubbleText,
          meta: p.meta || null,
        });
        broadcastScene(client.sceneId, MSG.CHAT_MESSAGE, saved);

        // Future AI Story Director hook responses (only active when a provider is registered & enabled)
        if (storyResult.aiReply) {
          broadcastScene(client.sceneId, MSG.SPEECH_BUBBLE, {
            entityId: storyResult.aiReply.speakerId,
            name: storyResult.aiReply.speakerName,
            text: storyResult.aiReply.text,
            ts: Date.now(),
            ttl: ttl + 1500,
          });
        }
        if (storyResult.storyPatch) {
          broadcastScene(client.sceneId, MSG.STORY_EVENT, {
            sceneId: client.sceneId,
            patch: storyResult.storyPatch,
            ts: Date.now(),
          });
        }
        return;
      }

      if (t === MSG.COMBAT_START) {
        const { encounter, rng } = createSimulationPreset(p.preset || 'tavern-skirmish', Number(p.seed || Date.now()));
        combatState.encounter = encounter;
        combatState.rng = rng;
        broadcastAll(MSG.COMBAT_STATE, { encounter });
        return;
      }

      if (t === MSG.COMBAT_ACTION && combatState.encounter) {
        if (p.forcedDie) combatState.encounter.forcedNextDie = Number(p.forcedDie);
        performCombatAction(combatState.encounter, p, combatState.rng);
        broadcastAll(MSG.COMBAT_STATE, { encounter: combatState.encounter });
        return;
      }

      if (t === MSG.COMBAT_STEP_AI && combatState.encounter) {
        stepAiAction(combatState.encounter, combatState.rng);
        broadcastAll(MSG.COMBAT_STATE, { encounter: combatState.encounter });
        return;
      }

      if (t === MSG.COMBAT_END_TURN && combatState.encounter) {
        endCurrentTurn(combatState.encounter, combatState.rng);
        broadcastAll(MSG.COMBAT_STATE, { encounter: combatState.encounter });
        return;
      }

      // Live In-World Admin/Mod Elevation & Commands
      if (t === MSG.ADMIN_ELEVATE) {
        const check = p.token ? { ok: Boolean(adminAuth.verifyToken(p.token)), token: p.token } : adminAuth.login(p.password, 'ws', client.name);
        if (check.ok) {
          client.isAdmin = true;
          sendTo(ws, MSG.ADMIN_ELEVATE, { ok: true, token: check.token }, reqId);
        } else {
          sendTo(ws, MSG.ADMIN_ELEVATE, { ok: false, error: 'Invalid admin password.' }, reqId);
        }
        return;
      }

      if (t === MSG.ADMIN_MOVE_TOKEN && client.isAdmin) {
        const moved = shardManager.moveEntity(p.entityId, Number(p.x), Number(p.y), { wallBypass: true });
        if (moved) {
          broadcastScene(moved.shard.id, MSG.TOKEN_TELEPORT, { entityId: moved.entity.id, x: moved.entity.x, y: moved.entity.y, reason: 'mod_drag' });
          store.appendAudit({ actor: client.name, role: 'admin', action: 'LIVE_MOD_MOVE_TOKEN', target: p.entityId, details: { x: moved.entity.x, y: moved.entity.y } });
        }
        return;
      }

      if (t === MSG.ADMIN_UNSTUCK && client.isAdmin) {
        const res = shardManager.unstuckEntity(p.entityId || client.id, Boolean(p.forceToSpawn));
        if (res) {
          broadcastScene(res.shard.id, MSG.TOKEN_TELEPORT, { entityId: res.entity.id, x: res.entity.x, y: res.entity.y, reason: 'mod_unstuck' });
          store.appendAudit({ actor: client.name, role: 'admin', action: 'LIVE_MOD_UNSTUCK', target: res.entity.id, details: res.dest });
        }
        return;
      }

      if (t === MSG.ADMIN_PAUSE_WORLD && client.isAdmin) {
        shardManager.worldPaused = p.paused !== undefined ? Boolean(p.paused) : !shardManager.worldPaused;
        broadcastAll(MSG.ADMIN_PAUSE_WORLD, { paused: shardManager.worldPaused });
        return;
      }

      // F3 Debug HUD live triggers
      if (t === MSG.DEBUG_BOT_SWARM) {
        const r = shardManager.setBotSwarm(Number(p.count || 0), p.sceneId || client.sceneId);
        sendTo(ws, MSG.DEBUG_TELEMETRY, { telemetry: shardManager.getTelemetry(), botResult: r }, reqId);
        return;
      }

      if (t === MSG.DEBUG_FORCE_STUCK) {
        const st = shardManager.forceStuckEntity(p.entityId || client.id);
        if (st) {
          broadcastScene(st.shard.id, MSG.TOKEN_TELEPORT, { entityId: st.entity.id, x: st.entity.x, y: st.entity.y, reason: 'debug_stuck' });
        }
        return;
      }

      if (t === MSG.DEBUG_SET_TIME) {
        const worldTime = shardManager.setWorldTime(p);
        broadcastAll(MSG.WORLD_TIME_SYNC, { worldTime });
        return;
      }
    });

    ws.on('close', () => {
      clients.delete(clientId);
      shardManager.leaveEntity(clientId);
    });
  });

  // Authoritative 20 Hz Simulation Tick (50ms, dtSec = 0.05)
  // Advances Virtual Bot Swarm + Realtime PF2e Combat/AI + broadcasts RT_VFX & AOI WORLD_DELTA
  const dtSec = 0.05;
  const tickInterval = setInterval(() => {
    const nowMs = Date.now();
    const rtOutputs = shardManager.tick(dtSec, nowMs);
    if (clients.size === 0) return;

    const telegraphsByScene = new Map();
    for (const out of rtOutputs) {
      telegraphsByScene.set(out.sceneId, out.telegraphs || []);
      if ((out.vfxEvents && out.vfxEvents.length > 0) || (out.floatingTexts && out.floatingTexts.length > 0)) {
        broadcastScene(out.sceneId, MSG.RT_VFX, {
          sceneId: out.sceneId,
          vfx: out.vfxEvents,
          floatingTexts: out.floatingTexts,
        });
      }
    }

    const telemetry = shardManager.getTelemetry();
    const worldTime = shardManager.getWorldTimeState();
    const aoiRadius = Number(config.gameConfig?.server?.aoiRadiusFt || 115);
    for (const c of clients.values()) {
      if (c.ws.readyState !== WebSocket.OPEN) continue;
      const found = shardManager.findEntity(c.id);
      if (!found) continue;
      const visible = shardManager
        .getAoiEntities(c.sceneId, found.entity.x, found.entity.y, aoiRadius)
        .map(serializeEntityForClient);
      sendTo(c.ws, MSG.WORLD_DELTA, {
        sceneId: c.sceneId,
        entities: visible,
        telegraphs: telegraphsByScene.get(c.sceneId) || shardManager.getTelegraphs(c.sceneId),
        telemetry,
        worldTime,
        fullSnapshot: true,
        partial: false,
      });
    }
  }, 50);
  tickInterval.unref?.();

  async function start() {
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(config.port, config.bindHost, () => {
        const addr = server.address();
        const actualPort = typeof addr === 'object' && addr ? addr.port : config.port;
        resolve({ port: actualPort, host: config.bindHost, url: `http://${config.bindHost}:${actualPort}` });
      });
    });
  }

  async function stop() {
    clearInterval(tickInterval);
    for (const c of clients.values()) {
      try { c.ws.close(); } catch { /* noop */ }
    }
    clients.clear();
    await new Promise((resolve) => wss.close(() => resolve()));
    await new Promise((resolve) => server.close(() => resolve()));
    store.close();
  }

  return { app, server, wss, config, store, shardManager, tradeMarket, adminAuth, storyDirector, start, stop };
}

export const createAetherfallServer = createVttServer;

// Direct CLI entrypoint when run via `node server/index.js` or `npm start`
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const instance = createVttServer();
  instance.start().then(({ port, host, url }) => {
    console.log(`\n⚔️ VTTMMORPG Server online! (20 Hz Real-Time Tactical MMO)`);
    console.log;
    console.log(`   Admin Dashboard: ${url}/admin/  (Default Password: ${instance.config.adminPassword})`);
    console.log(`   Documentation:   ${url}/docs/`);
    console.log(`   Health & Config: ${url}/api/health · ${url}/api/config`);
    console.log(`   WebSocket:       ws://${host}:${port}/ws\n`);
  });

  const graceful = async () => {
    await instance.stop();
    process.exit(0);
  };
  process.on('SIGINT', graceful);
  process.on('SIGTERM', graceful);
}

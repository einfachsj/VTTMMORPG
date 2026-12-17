import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

import { createVttServer } from '../server/index.js';
import { MSG, makePacket } from '../shared/protocol/messages.js';
import { createTavernBattleMap, TAVERN_MAP_ID } from '../shared/world/tavern-map.js';
import {
  getSceneCollisionBoxes,
  hitTestCollisionBox,
  findNearestSeat,
} from '../shared/world/fog-of-war.js';
import {
  DAY_NIGHT_PRESETS,
  getDayNightState,
  advanceWorldHour,
  normalizeWorldHour,
  formatWorldClock,
} from '../shared/world/day-night.js';
import {
  CHUNK_WIDTH_FT,
  CHUNK_HEIGHT_FT,
  HANDCRAFTED_CHUNKS_META,
  chunkKeyFromCoords,
  parseChunkCoordsFromSceneId,
  getChunkSceneByCoords,
  generateProceduralChunkScene,
  getNeighborChunkTransition,
} from '../shared/world/world-chunks.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

async function waitForPacket(received, predicate, fromIndex = 0, timeoutMs = 2000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    for (let i = fromIndex; i < received.length; i += 1) {
      if (predicate(received[i])) {
        return { packet: received[i], index: i };
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  return null;
}

async function connectWsClient(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const received = [];
  const welcome = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for MSG.WELCOME')), 2500);
    ws.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    ws.on('message', (data) => {
      const pkt = JSON.parse(String(data));
      received.push(pkt);
      if (pkt.t === MSG.WELCOME) {
        clearTimeout(timer);
        resolve(pkt.p);
      }
    });
  });

  const close = () =>
    new Promise((resolve) => {
      if (ws.readyState === WebSocket.CLOSED) return resolve();
      ws.once('close', () => resolve());
      ws.close();
    });

  return { ws, received, welcome, close };
}

async function withLiveServer(fn) {
  const srv = createVttServer({ port: 0, sqlitePath: ':memory:' });
  const { port, url } = await srv.start();
  let client = null;
  try {
    client = await connectWsClient(port);
    return await fn({ srv, port, url, ...client });
  } finally {
    if (client) await client.close();
    await srv.stop();
  }
}

// ============================================================================
// 1. Zero-Flicker Protocol Regression Test (Live Server + WS)
// ============================================================================

test('Zero-Flicker Protocol Regression: WELCOME, partial MOVE_STEER delta, and 20 Hz full-snapshot delta', async () => {
  await withLiveServer(async ({ ws, received, welcome }) => {
    assert.ok(welcome.clientId, 'WELCOME must assign a clientId');
    assert.equal(welcome.scene.id, TAVERN_MAP_ID);
    assert.ok(welcome.worldTime, 'WELCOME must include initial worldTime state');
    assert.equal(typeof welcome.worldTime.phase, 'string');
    assert.equal(typeof welcome.worldTime.clockLabel, 'string');
    assert.ok(
      Array.isArray(welcome.entities) && welcome.entities.length >= 6,
      `WELCOME must include tavern NPCs + player (expected >= 6, got ${welcome.entities?.length})`,
    );

    // Send a short steering step inside the unobstructed tavern main hall
    const cursorBeforeSteer = received.length;
    ws.send(JSON.stringify(makePacket(MSG.MOVE_STEER, { x: 51, y: 51 })));

    const partialHit = await waitForPacket(
      received,
      (pkt) =>
        pkt.t === MSG.WORLD_DELTA &&
        pkt.p.partial === true &&
        Array.isArray(pkt.p.entities) &&
        pkt.p.entities.length === 1 &&
        pkt.p.entities[0].id === welcome.clientId,
      cursorBeforeSteer,
    );
    assert.ok(partialHit, 'MOVE_STEER must immediately broadcast a single-entity partial WORLD_DELTA');
    assert.equal(partialHit.packet.p.partial, true);
    assert.equal(partialHit.packet.p.entities.length, 1);
    assert.ok(
      Array.isArray(partialHit.packet.p.telegraphs),
      'Partial WORLD_DELTA must include telegraphs array',
    );
    assert.ok(Math.abs(partialHit.packet.p.entities[0].x - 51) < 0.05);
    assert.ok(Math.abs(partialHit.packet.p.entities[0].y - 51) < 0.05);

    // Wait for a subsequent 20 Hz authoritative full-snapshot WORLD_DELTA
    const fullHit = await waitForPacket(
      received,
      (pkt) =>
        pkt.t === MSG.WORLD_DELTA &&
        pkt.p.fullSnapshot === true &&
        pkt.p.partial === false,
      partialHit.index + 1,
    );
    assert.ok(fullHit, '20 Hz tick must broadcast a fullSnapshot WORLD_DELTA');
    const fullPayload = fullHit.packet.p;
    assert.equal(fullPayload.fullSnapshot, true);
    assert.equal(fullPayload.partial, false);
    assert.ok(fullPayload.worldTime, 'Full-snapshot WORLD_DELTA must carry worldTime');
    assert.ok(Array.isArray(fullPayload.telegraphs), 'Full-snapshot WORLD_DELTA must carry telegraphs');
    assert.ok(
      Array.isArray(fullPayload.entities) && fullPayload.entities.length >= 6,
      `Full-snapshot WORLD_DELTA must contain all tavern NPCs + player (got ${fullPayload.entities?.length})`,
    );

    const entityIds = new Set(fullPayload.entities.map((e) => e.id));
    assert.ok(entityIds.has(welcome.clientId), 'Full snapshot must include connected player');
    for (const expectedNpcId of [
      'npc-wirt',
      'npc-haendlerin',
      'peaceful-cat',
      'hostile-goblin',
      'hostile-orc',
      'hostile-skeleton',
    ]) {
      assert.ok(entityIds.has(expectedNpcId), `Full snapshot missing tavern NPC: ${expectedNpcId}`);
    }
  });
});

// ============================================================================
// 2. Per-Object Collision Boxes & Sittable Chairs (Unit + Live WS)
// ============================================================================

test('Per-Object Collision Boxes & Sittable Chairs: Tavern hitbox inventory and hitTestCollisionBox accuracy', () => {
  const tavern = createTavernBattleMap();
  const boxes = getSceneCollisionBoxes(tavern);

  const wallBoxes = boxes.filter((b) => b.shape === 'segment' && b.category === 'wall');
  const windowBoxes = boxes.filter((b) => b.shape === 'segment' && b.category === 'window');
  const doorBoxes = boxes.filter((b) => b.shape === 'segment' && b.category === 'door');
  const solidObstacles = boxes.filter((b) => b.shape !== 'segment' && b.blocksMovement === true && b.sittable === false);
  const sittableSeats = boxes.filter((b) => b.sittable === true);

  assert.equal(wallBoxes.length, 12, 'Tavern must expose all 12 masonry wall segments');
  assert.equal(windowBoxes.length, 3, 'Tavern must expose all 3 glass windows');
  assert.equal(doorBoxes.length, 2, 'Tavern must expose both interactive doors');
  assert.equal(solidObstacles.length, 17, 'Tavern must expose all 17 solid furniture & courtyard obstacles');
  assert.equal(sittableSeats.length, 22, 'Tavern must expose all 22 sittable chairs, stools, and hall bench');

  for (const seat of sittableSeats) {
    assert.equal(seat.sittable, true, `Seat ${seat.id} must be sittable`);
    assert.equal(seat.blocksMovement, false, `Seat ${seat.id} must not block movement`);
    assert.equal(seat.blocksSight, false, `Seat ${seat.id} must not block sight`);
    assert.ok(seat.seatPos && Number.isFinite(seat.seatPos.x) && Number.isFinite(seat.seatPos.y));
  }

  // Hit-test Bar Counter at (25, 26.5)
  const barHit = hitTestCollisionBox(tavern, 25, 26.5);
  assert.ok(barHit, 'Expected hitTestCollisionBox(tavern, 25, 26.5) to hit the Bar Counter');
  assert.equal(barHit.id, 'obs-bar-front');
  assert.equal(barHit.label, 'Bar Counter');
  assert.equal(barHit.blocksMovement, true);
  assert.equal(barHit.blocksSight, false);
  assert.equal(barHit.sittable, false);

  // Hit-test Bar Stool #1 at (20.6, 30.8)
  const stoolHit = hitTestCollisionBox(tavern, 20.6, 30.8);
  assert.ok(stoolHit, 'Expected hitTestCollisionBox(tavern, 20.6, 30.8) to hit seat-stool-1');
  assert.equal(stoolHit.id, 'seat-stool-1');
  assert.equal(stoolHit.sittable, true);
  assert.equal(stoolHit.blocksMovement, false);

  // Nearest seat lookup from nearby approach coordinate (24, 34)
  const nearest = findNearestSeat(tavern, 24, 34, 6.5);
  assert.ok(nearest, 'Expected findNearestSeat near (24, 34) to find a bar stool');
  assert.equal(nearest.sittable, true);
});

test('Per-Object Collision Boxes & Sittable Chairs: Live WS SIT_CHAIR snaps to stool and MOVE_STEER auto-stands', async () => {
  await withLiveServer(async ({ ws, received, welcome }) => {
    // Walk around the center-west oak table via unobstructed waypoints to (24, 34) near seat-stool-1
    const approachWaypoints = [
      { x: 50, y: 35 },
      { x: 35, y: 34 },
      { x: 24, y: 34 },
    ];
    for (const wp of approachWaypoints) {
      const idx = received.length;
      ws.send(JSON.stringify(makePacket(MSG.MOVE_STEER, wp)));
      const movedHit = await waitForPacket(
        received,
        (pkt) =>
          pkt.t === MSG.WORLD_DELTA &&
          pkt.p.entities?.some(
            (e) =>
              e.id === welcome.clientId &&
              Math.abs(e.x - wp.x) < 0.25 &&
              Math.abs(e.y - wp.y) < 0.25,
          ),
        idx,
      );
      assert.ok(movedHit, `Player failed to reach approach waypoint (${wp.x}, ${wp.y})`);
    }

    // Sit on Bar Stool #1 (20.6, 30.8)
    const sitIdx = received.length;
    ws.send(JSON.stringify(makePacket(MSG.SIT_CHAIR, { seatId: 'seat-stool-1' })));
    const sitHit = await waitForPacket(
      received,
      (pkt) =>
        pkt.t === MSG.WORLD_DELTA &&
        pkt.p.entities?.some((e) => e.id === welcome.clientId && e.seatedOn === 'seat-stool-1'),
      sitIdx,
    );
    assert.ok(sitHit, 'SIT_CHAIR must broadcast WORLD_DELTA snapping entity onto seat-stool-1');
    const seatedEnt = sitHit.packet.p.entities.find((e) => e.id === welcome.clientId);
    assert.equal(seatedEnt.seatedOn, 'seat-stool-1');
    assert.ok(Math.abs(seatedEnt.x - 20.6) < 0.05, `Expected snapped x=20.6, got ${seatedEnt.x}`);
    assert.ok(Math.abs(seatedEnt.y - 30.8) < 0.05, `Expected snapped y=30.8, got ${seatedEnt.y}`);

    // Move away via MOVE_STEER -> must automatically stand up (seatedOn === null)
    const standIdx = received.length;
    ws.send(JSON.stringify(makePacket(MSG.MOVE_STEER, { x: 28, y: 38 })));
    const standHit = await waitForPacket(
      received,
      (pkt) =>
        pkt.t === MSG.WORLD_DELTA &&
        pkt.p.entities?.some(
          (e) =>
            e.id === welcome.clientId &&
            Math.abs(e.x - 28) < 0.25 &&
            Math.abs(e.y - 38) < 0.25 &&
            e.seatedOn === null,
        ),
      standIdx,
    );
    assert.ok(standHit, 'Moving away with MOVE_STEER must automatically stand the player up');
    const stoodEnt = standHit.packet.p.entities.find((e) => e.id === welcome.clientId);
    assert.equal(stoodEnt.seatedOn, null);
  });
});

// ============================================================================
// 3. Dynamic Day/Night Atmospheric Filter (Unit + Live WS)
// ============================================================================

test('Dynamic Day/Night Atmospheric Filter: Midday, Night, Dawn, Dusk lighting curves and clock wrapping', () => {
  const day = getDayNightState(13.0);
  assert.equal(day.phase, 'day');
  assert.equal(day.clockLabel, '13:00');
  assert.ok(day.darknessAlpha <= 0.05, `Expected crisp day darknessAlpha <= 0.05, got ${day.darknessAlpha}`);
  assert.ok(day.lampIntensity <= 0.35, `Expected low day lampIntensity <= 0.35, got ${day.lampIntensity}`);

  const night = getDayNightState(22.5);
  assert.equal(night.phase, 'night');
  assert.equal(night.clockLabel, '22:30');
  assert.ok(night.darknessAlpha >= 0.45, `Expected deep night darknessAlpha >= 0.45, got ${night.darknessAlpha}`);
  assert.ok(night.lampIntensity >= 1.0, `Expected warm night lampIntensity >= 1.0, got ${night.lampIntensity}`);

  const dawn = getDayNightState(6.25);
  assert.equal(dawn.phase, 'dawn');
  assert.equal(dawn.clockLabel, '06:15');

  const dusk = getDayNightState(18.75);
  assert.equal(dusk.phase, 'dusk');
  assert.equal(dusk.clockLabel, '18:45');

  // Verify preset constants, clock formatting, and wrap-around advancement
  assert.equal(DAY_NIGHT_PRESETS.day, 13.0);
  assert.equal(DAY_NIGHT_PRESETS.night, 22.5);
  assert.equal(normalizeWorldHour(-1), 23);
  assert.equal(formatWorldClock(24.5), '00:30');
  const advanced = advanceWorldHour(23.5, 60, 24); // 60 real sec at 24 min/day = +1.0 game hour -> 0.5
  assert.ok(Math.abs(advanced - 0.5) < 1e-6);
});

test('Dynamic Day/Night Atmospheric Filter: Live WS DEBUG_SET_TIME broadcasts WORLD_TIME_SYNC', async () => {
  await withLiveServer(async ({ ws, received }) => {
    const idx = received.length;
    ws.send(JSON.stringify(makePacket(MSG.DEBUG_SET_TIME, { hour: 13.0, auto: false })));

    const syncHit = await waitForPacket(
      received,
      (pkt) => pkt.t === MSG.WORLD_TIME_SYNC && pkt.p.worldTime?.clockLabel === '13:00',
      idx,
    );
    assert.ok(syncHit, 'DEBUG_SET_TIME must broadcast MSG.WORLD_TIME_SYNC');
    const wt = syncHit.packet.p.worldTime;
    assert.equal(wt.phase, 'day');
    assert.equal(wt.clockLabel, '13:00');
    assert.equal(wt.auto, false);
    assert.ok(wt.darknessAlpha <= 0.05);
    assert.ok(wt.lampIntensity <= 0.35);
  });
});

// ============================================================================
// 4. Seamless 120 × 90 ft World Chunk Streaming & Infinite Frontier (Unit + Live WS)
// ============================================================================

test('Seamless 120 x 90 ft World Chunks: 5 handcrafted core chunks & deterministic procedural frontier', () => {
  const coreCoords = [
    [0, 0, TAVERN_MAP_ID],
    [0, 1, 'chunk_0_1'],
    [1, 0, 'chunk_1_0'],
    [-1, 0, 'chunk_-1_0'],
    [0, -1, 'chunk_0_-1'],
  ];
  assert.equal(HANDCRAFTED_CHUNKS_META.length, 5);

  for (const [cx, cy, expectedId] of coreCoords) {
    const scene = getChunkSceneByCoords(cx, cy);
    assert.equal(scene.id, expectedId);
    assert.equal(chunkKeyFromCoords(cx, cy), expectedId);
    assert.deepEqual(parseChunkCoordsFromSceneId(expectedId), { cx, cy });
    assert.equal(scene.widthFt, CHUNK_WIDTH_FT);
    assert.equal(scene.heightFt, CHUNK_HEIGHT_FT);
    assert.equal(scene.widthFt, 120);
    assert.equal(scene.heightFt, 90);
    assert.equal(scene.gridless, true);
    assert.ok(Array.isArray(scene.obstacles) && scene.obstacles.length > 0, `${expectedId} must have obstacles`);
    assert.ok(Array.isArray(scene.lights) && scene.lights.length > 0, `${expectedId} must have lights`);
    assert.ok(Array.isArray(scene.seats) && scene.seats.length > 0, `${expectedId} must have seats`);
    assert.ok(Array.isArray(scene.npcs) && scene.npcs.length > 0, `${expectedId} must have npcs`);
  }

  // Procedural frontier chunks (3, -2) and (-4, 5) must be 100% deterministic
  const frontierA1 = getChunkSceneByCoords(3, -2);
  const frontierA2 = generateProceduralChunkScene(3, -2);
  assert.deepEqual(frontierA1, frontierA2, 'Procedural chunk (3, -2) must generate identically every time');
  assert.equal(frontierA1.id, 'chunk_3_-2');
  assert.equal(frontierA1.procedural, true);
  assert.equal(frontierA1.widthFt, 120);
  assert.equal(frontierA1.heightFt, 90);
  assert.equal(frontierA1.gridless, true);

  const frontierB1 = getChunkSceneByCoords(-4, 5);
  const frontierB2 = getChunkSceneByCoords(-4, 5);
  assert.deepEqual(frontierB1, frontierB2, 'Procedural chunk (-4, 5) must generate identically every time');
  assert.equal(frontierB1.id, 'chunk_-4_5');
  assert.equal(frontierB1.procedural, true);
  assert.notEqual(frontierA1.seed, frontierB1.seed);

  // Unit check for southern edge transition descriptor
  const southRoad = getChunkSceneByCoords(0, 1);
  const edgeTransition = getNeighborChunkTransition(southRoad, 60, 87.5, 2.5);
  assert.ok(edgeTransition);
  assert.equal(edgeTransition.direction, 'south');
  assert.equal(edgeTransition.targetCx, 0);
  assert.equal(edgeTransition.targetCy, 2);
  assert.equal(edgeTransition.targetSceneId, 'chunk_0_2');
  assert.ok(edgeTransition.spawnY < 15, `Expected northern arrival corridor y < 15, got ${edgeTransition.spawnY}`);
});

test('Seamless World Chunk Streaming: Live WS CHUNK_TRANSITION and automatic south edge streaming to chunk_0_2', async () => {
  await withLiveServer(async ({ ws, received, welcome }) => {
    // 1. Direct chunk transition into handcrafted South Forest Road & Crossroads (0, 1)
    const warpIdx = received.length;
    ws.send(JSON.stringify(makePacket(MSG.CHUNK_TRANSITION, { cx: 0, cy: 1 })));

    const southSnapHit = await waitForPacket(
      received,
      (pkt) => pkt.t === MSG.SCENE_SNAPSHOT && pkt.p.scene?.id === 'chunk_0_1',
      warpIdx,
    );
    assert.ok(southSnapHit, 'CHUNK_TRANSITION { cx: 0, cy: 1 } must return SCENE_SNAPSHOT for chunk_0_1');
    const southSnap = southSnapHit.packet.p;
    assert.equal(southSnap.scene.id, 'chunk_0_1');
    assert.equal(southSnap.scene.name, 'South Forest Road & Crossroads');
    assert.deepEqual(southSnap.scene.chunkCoords, { cx: 0, cy: 1 });
    assert.equal(southSnap.scene.widthFt, 120);
    assert.equal(southSnap.scene.heightFt, 90);
    assert.ok(southSnap.worldTime, 'Chunk SCENE_SNAPSHOT must carry worldTime');

    // 2. Walk south along the open central road (x = 60) toward y = 88.5 -> auto-transition into chunk_0_2!
    const roadSteps = [
      { x: 60, y: 62 },
      { x: 60, y: 78 },
      { x: 60, y: 88.5 },
    ];
    let frontierSnapHit = null;
    for (const step of roadSteps) {
      const stepIdx = received.length;
      ws.send(JSON.stringify(makePacket(MSG.MOVE_INTENT, step)));
      const hit = await waitForPacket(
        received,
        (pkt) =>
          (pkt.t === MSG.SCENE_SNAPSHOT && pkt.p.scene?.id === 'chunk_0_2') ||
          (pkt.t === MSG.WORLD_DELTA &&
            pkt.p.sceneId === 'chunk_0_1' &&
            pkt.p.entities?.some((e) => e.id === welcome.clientId && Math.abs(e.y - step.y) < 1.5)),
        stepIdx,
      );
      assert.ok(hit, `Expected movement or chunk transition response for road step (${step.x}, ${step.y})`);
      if (hit.packet.t === MSG.SCENE_SNAPSHOT && hit.packet.p.scene?.id === 'chunk_0_2') {
        frontierSnapHit = hit;
        break;
      }
    }

    assert.ok(frontierSnapHit, 'Reaching southern open road border must auto-transition into chunk_0_2');
    const frontierSnap = frontierSnapHit.packet.p;
    assert.equal(frontierSnap.scene.id, 'chunk_0_2');
    assert.deepEqual(frontierSnap.scene.chunkCoords, { cx: 0, cy: 2 });
    assert.equal(frontierSnap.transition.direction, 'south');
    assert.equal(frontierSnap.transition.targetCx, 0);
    assert.equal(frontierSnap.transition.targetCy, 2);

    const streamedHero = frontierSnap.entities.find((e) => e.id === welcome.clientId);
    assert.ok(streamedHero, 'Auto-transitioned SCENE_SNAPSHOT must include the player entity');
    assert.ok(
      streamedHero.y < 15,
      `Player arriving from north in chunk_0_2 must spawn in northern entry corridor (y < 15), got y=${streamedHero.y}`,
    );
  });
});

// ============================================================================
// 5. Strict Isomorphism Gate on shared/world/* Modules
// ============================================================================

test('Strict Isomorphism Gate: shared/world/* modules contain zero Node builtins and zero browser DOM globals', () => {
  const modulesToAudit = [
    'shared/world/day-night.js',
    'shared/world/world-chunks.js',
    'shared/world/tavern-map.js',
    'shared/world/fog-of-war.js',
  ];

  const forbiddenPatterns = [
    { label: 'node: builtin import/reference', regex: /\bnode:[a-z0-9_-]+/i },
    { label: 'window. global access', regex: /\bwindow\./ },
    { label: 'document. global access', regex: /\bdocument\./ },
    { label: 'localStorage. global access', regex: /\blocalStorage\./ },
  ];

  for (const relPath of modulesToAudit) {
    const absPath = path.join(PROJECT_ROOT, relPath);
    const source = fs.readFileSync(absPath, 'utf8');
    assert.ok(source.length > 0, `Expected non-empty module: ${relPath}`);
    for (const { label, regex } of forbiddenPatterns) {
      assert.equal(
        regex.test(source),
        false,
        `Isomorphism violation in ${relPath}: found forbidden ${label}`,
      );
    }
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';

import { generateWorld, WORLD_SCALE_PRESETS } from '../shared/world/world-generator.js';
import { LOD_LEVELS, resolveLodFromZoom } from '../shared/world/lod-system.js';
import { PROTOCOL_VERSION, MSG } from '../shared/protocol/messages.js';
import {
  edgeToEdgeDistanceFt,
  resolveCircleWallSlide,
  hasLineOfSight,
  computeVisibilityPolygon,
  getTokensInTemplate,
  isTokenStuckInWall,
  findSafeUnstuckPosition,
} from '../shared/world/gridless-geometry.js';
import { listBattleMaps, validateWorldPack } from '../shared/world/battle-maps.js';

test('Seed-based Scalable World Globe Generator is 100% deterministic across scales', () => {
  const w1 = generateWorld(20261217, 'standard');
  const w2 = generateWorld(20261217, 'standard');
  assert.equal(w1.checksum, w2.checksum);
  assert.equal(w1.name, 'VTTMMORPG World Atlas');
  assert.equal(w1.battleMapAnchors.length, 5);
  assert.deepEqual(
    w1.battleMapAnchors.map((a) => a.name),
    ['Wayfarer Tavern', 'Silvercrest Trail', 'Frostcrater Ruins', 'Sundune Oasis', 'Ashen Bastion']
  );
  assert.deepEqual(
    w1.regions.map((r) => r.name),
    ['Silvercrest Woodlands', 'Frostcrater Basin', 'Maelstrom Isles', 'Ashen Caldera', 'Sundune Expanse']
  );
  assert.ok(w1.settlements.length >= 10);

  const titan = generateWorld(20261217, 'titan');
  assert.ok(titan.milesWidth > w1.milesWidth);
  assert.equal(Object.keys(WORLD_SCALE_PRESETS).length, 4);
});

test('5-Level LOD Pyramid transitions cleanly from LOD 0 Globe to LOD 4 Tactical Map', () => {
  assert.equal(resolveLodFromZoom(0.4).level, 0);
  assert.equal(resolveLodFromZoom(1.2).level, 1);
  assert.equal(resolveLodFromZoom(3.5).level, 2);
  assert.equal(resolveLodFromZoom(8.0).level, 3);
  assert.equal(resolveLodFromZoom(16.0).level, 4);
  assert.deepEqual(
    LOD_LEVELS.map((l) => l.name),
    [
      'LOD 0 · 3D World Globe',
      'LOD 1 · Continent Atlas',
      'LOD 2 · Region & Trade',
      'LOD 3 · Local Terrain',
      'LOD 4 · Gridless Tactical Map',
    ]
  );
  assert.equal(PROTOCOL_VERSION, 'vttmmorpg.v2');
  assert.equal(MSG.MOVE_STEER, 'move_steer');
  assert.equal(MSG.RT_SKILL, 'rt_skill');
  assert.equal(MSG.RT_VFX, 'rt_vfx');
  assert.equal(MSG.RT_TELEGRAPH, 'rt_telegraph');
});

test('Gridless Feet Geometry: Wall Collision, LoS, Visibility Polygon, AoE Templates & Unstuck', () => {
  const walls = [{ id: 'w1', x1: 50, y1: 10, x2: 50, y2: 90, type: 'wall' }];

  // Circle moving across wall is stopped cleanly before x=50!
  const slide = resolveCircleWallSlide(40, 50, 65, 50, 2.5, walls);
  assert.equal(slide.collided, true);
  assert.ok(slide.x < 50);

  // Wall bypass (Admin Mod Mode) crosses freely!
  const bypass = resolveCircleWallSlide(40, 50, 65, 50, 2.5, walls, { widthFt: 140, heightFt: 100 }, true);
  assert.equal(bypass.x, 65);

  // Line of Sight blocked by wall
  assert.equal(hasLineOfSight(40, 50, 60, 50, walls), false);
  assert.equal(hasLineOfSight(40, 50, 40, 70, walls), true);

  const poly = computeVisibilityPolygon(40, 50, 60, walls, 36);
  assert.ok(poly.length >= 36);

  // AoE Burst 20 ft hits inside token, misses far token
  const tokens = [
    { id: 't1', x: 25, y: 20, radiusFt: 2.5 },
    { id: 't2', x: 85, y: 20, radiusFt: 2.5 },
  ];
  const hits = getTokensInTemplate({ shape: 'burst', x: 20, y: 20, radiusFt: 20 }, tokens, walls);
  assert.deepEqual(hits.map((h) => h.id), ['t1']);

  // Stuck detection & Spiral Safe Unstuck!
  assert.equal(isTokenStuckInWall(50, 50, 2.5, walls), true);
  const rescued = findSafeUnstuckPosition(50, 50, 2.5, walls);
  assert.equal(isTokenStuckInWall(rescued.x, rescued.y, 2.5, walls), false);

  // Edge-to-edge feet distance
  assert.equal(edgeToEdgeDistanceFt({ x: 0, y: 0, radiusFt: 2.5 }, { x: 10, y: 0, radiusFt: 2.5 }), 5);
});

test('All 5 Pre-Generated Battle Maps & Custom WorldPack v1 Validator', () => {
  const maps = listBattleMaps();
  assert.equal(maps.length, 5);

  // Valid Custom Image Pack
  assert.equal(
    validateWorldPack({ name: 'Custom Realm', mode: 'custom-image', imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=' }).valid,
    true
  );
  // Reject SVG XSS upload!
  assert.equal(
    validateWorldPack({ name: 'Bad Pack', mode: 'custom-image', imageDataUrl: 'data:image/svg+xml;base64,PHN2Zz4=' }).valid,
    false
  );
});

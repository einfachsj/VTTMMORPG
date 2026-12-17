import test from 'node:test';
import assert from 'node:assert/strict';

import { createTavernBattleMap, TAVERN_MAP_ID } from '../shared/world/tavern-map.js';
import {
  computeAccurateVisibilityPolygon,
  isPointVisible,
  resolveBoundaryCollision,
  createFogExplorationGrid,
  updateFogExploration,
  getFogStateAt,
  FOG_STATE,
} from '../shared/world/fog-of-war.js';

test('Tavern Standard Fog of War: Closed Door blocks sight & movement, Opening Door reveals Crypt Skeleton', () => {
  const tavern = createTavernBattleMap();
  assert.equal(tavern.id, TAVERN_MAP_ID);
  assert.equal(tavern.name, 'The Wayfarer Tavern & Moonlit Courtyard');
  assert.deepEqual(
    tavern.npcs.map((n) => n.name),
    ['Bram the Innkeeper', 'Lyra the Merchant', 'Minka', 'Goblin Marauder', 'Orc Raider', 'Crypt Skeleton']
  );

  const skeleton = tavern.npcs.find((n) => n.id === 'hostile-skeleton');
  assert.ok(skeleton);

  // Standing in main hall outside NE Study door (x=54, y=22.5): closed study door MUST block sight!
  assert.equal(isPointVisible(54, 22.5, skeleton.x, skeleton.y, 72, tavern.walls), false);

  // Attempting to walk through closed study door is blocked before x=60.2!
  const blockedMove = resolveBoundaryCollision(54, 22.5, 68, 22.5, 2.5, tavern.walls, tavern.obstacles, { widthFt: 120, heightFt: 90 });
  assert.equal(blockedMove.collided, true);
  assert.ok(blockedMove.x < 60.2);

  // Open the NE Study Door -> Skeleton becomes immediately visible AND doorway becomes walkable!
  const studyDoor = tavern.walls.find((w) => w.id === 'door-tav-office');
  studyDoor.open = true;
  assert.equal(isPointVisible(54, 22.5, skeleton.x, skeleton.y, 72, tavern.walls), true);
  const openMove = resolveBoundaryCollision(54, 22.5, 66, 22.5, 2.5, tavern.walls, tavern.obstacles, { widthFt: 120, heightFt: 90 });
  assert.ok(openMove.x > 61);
});

test('Tavern Glass Windows: Block walking through glass BUT pass accurate oblique viewing angles!', () => {
  const tavern = createTavernBattleMap();
  const goblin = tavern.npcs.find((n) => n.id === 'hostile-goblin'); // (26.5, 72.5) outside SW window (x=21.8..30.8, y=61.2)
  assert.ok(goblin);

  // 1. Standing straight in front of SW window (26.5, 55): Goblin outside IS visible through glass!
  assert.equal(isPointVisible(26.5, 55, goblin.x, goblin.y, 72, tavern.walls), true);

  // 2. Standing far off to the right behind solid masonry wall (58, 52): Goblin is BLOCKED by angle!
  assert.equal(isPointVisible(58, 52, goblin.x, goblin.y, 72, tavern.walls), false);

  // 3. Attempting to walk directly through the glass SW window MUST be stopped before y=61.2!
  const hitGlass = resolveBoundaryCollision(26.5, 55, 26.5, 70, 2.5, tavern.walls, tavern.obstacles, { widthFt: 120, heightFt: 90 });
  assert.equal(hitGlass.collided, true);
  assert.ok(hitGlass.y < 61.2);
});

test('Tavern Furniture Boundaries: Bar & Round Tables block movement without blocking sight + 3-State FoW Grid', () => {
  const tavern = createTavernBattleMap();
  const innkeeper = tavern.npcs.find((n) => n.id === 'npc-wirt'); // behind bar (26, 20.5)

  // Sight across the bar counter to Bram the Innkeeper is CLEAR!
  assert.equal(isPointVisible(26, 34, innkeeper.x, innkeeper.y, 72, tavern.walls), true);

  // Walking straight over the bar counter (y=24.5..28.8) is BLOCKED by obstacle collision!
  const hitBar = resolveBoundaryCollision(26, 34, 26, 20, 2.5, tavern.walls, tavern.obstacles, { widthFt: 120, heightFt: 90 });
  assert.equal(hitBar.collided, true);
  assert.ok(hitBar.y > 28.5);

  // 3-State FoW Grid: Unexplored -> Visible -> Explored when viewer moves away!
  const grid = createFogExplorationGrid(120, 90, 2.5);
  assert.equal(getFogStateAt(grid, 74.5, 23.5), FOG_STATE.UNEXPLORED);

  const poly1 = computeAccurateVisibilityPolygon(49.5, 51.5, 72, tavern.walls, 96);
  updateFogExploration(grid, 49.5, 51.5, poly1);
  assert.equal(getFogStateAt(grid, 49.5, 51.5), FOG_STATE.VISIBLE);
  assert.equal(getFogStateAt(grid, 74.5, 23.5), FOG_STATE.UNEXPLORED);
});

/**
 * VTTMMORPG // Seamless Gridless World Chunk Streaming & Frontier Generator
 *
 * 100% isomorphic ESM — zero Node builtins, zero browser DOM globals.
 * Operates strictly on standard 120 × 90 ft gridless battlemap chunks in Feet,
 * centered at (0, 0) = Wayfarer Tavern with 4 handcrafted cardinal neighbor chunks
 * and an infinite deterministic procedural frontier beyond.
 */

import { createTavernBattleMap, TAVERN_MAP_ID, TOKEN_DISPOSITIONS } from './tavern-map.js';

export const CHUNK_WIDTH_FT = 120;
export const CHUNK_HEIGHT_FT = 90;
export const EDGE_TRIGGER_MARGIN_FT = 2.4;
export const EDGE_SPAWN_INSET_FT = 5.5;

const CHUNK_ID_RE = /^chunk_(-?\d+)_(-?\d+)$/;

function normalizeIntCoord(value) {
  const n = Math.trunc(Number(value) || 0);
  return Object.is(n, -0) ? 0 : n;
}

/**
 * Maps integer chunk grid coordinates `(cx, cy)` to their canonical scene ID.
 * `(0, 0)` maps to `'tavern_unterwegs'`; all other coordinates map to `chunk_${cx}_${cy}`.
 *
 * @param {number} cx
 * @param {number} cy
 * @returns {string}
 */
export function chunkKeyFromCoords(cx, cy) {
  const x = normalizeIntCoord(cx);
  const y = normalizeIntCoord(cy);
  if (x === 0 && y === 0) return TAVERN_MAP_ID;
  return `chunk_${x}_${y}`;
}

/**
 * Parses a scene ID into chunk grid coordinates `{ cx, cy }`, or returns `null`
 * for non-chunk legacy scenes.
 *
 * @param {string} sceneId
 * @returns {{ cx: number, cy: number } | null}
 */
export function parseChunkCoordsFromSceneId(sceneId) {
  if (sceneId === TAVERN_MAP_ID) return { cx: 0, cy: 0 };
  if (typeof sceneId !== 'string') return null;
  const m = CHUNK_ID_RE.exec(sceneId);
  if (!m) return null;
  return {
    cx: normalizeIntCoord(m[1]),
    cy: normalizeIntCoord(m[2]),
  };
}

// ============================================================================
// Geometry & Entity Builders
// ============================================================================

function makeCircleObstacle({
  id,
  label,
  category = 'prop',
  kind = null,
  x,
  y,
  r,
  blocksMovement = true,
  blocksSight = false,
  sittable = false,
}) {
  return Object.freeze({
    id,
    label,
    kind: kind || category,
    category,
    shape: 'circle',
    x,
    y,
    r,
    radiusFt: r,
    sittable,
    blocksMovement,
    blocksSight,
    collisionBox: Object.freeze({ shape: 'circle', x, y, r }),
  });
}

function makeRectObstacle({
  id,
  label,
  category = 'prop',
  kind = null,
  x,
  y,
  w,
  h,
  blocksMovement = true,
  blocksSight = false,
  sittable = false,
}) {
  return Object.freeze({
    id,
    label,
    kind: kind || category,
    category,
    shape: 'rect',
    x,
    y,
    w,
    h,
    width: w,
    height: h,
    sittable,
    blocksMovement,
    blocksSight,
    collisionBox: Object.freeze({ shape: 'rect', x, y, w, h }),
  });
}

function makeSeat({ id, label, category = 'bench', x, y, r = 2.0, seatFacingRad = 0 }) {
  return Object.freeze({
    id,
    label,
    category,
    shape: 'circle',
    x,
    y,
    r,
    radiusFt: r,
    seatPos: Object.freeze({ x, y }),
    seatFacingRad,
    blocksMovement: false,
    blocksSight: false,
    sittable: true,
    collisionBox: Object.freeze({ shape: 'circle', x, y, r }),
  });
}

function makeInteractablesFromSeats(seats) {
  return Object.freeze(
    seats.map((seat) =>
      Object.freeze({
        ...seat,
        kind: 'seat',
        interactive: true,
      })
    )
  );
}

function makeChunkToken(spec) {
  const disp = TOKEN_DISPOSITIONS[spec.disposition] || TOKEN_DISPOSITIONS.npc;
  const isHostile = disp.id === 'hostile';
  const isPeaceful = disp.id === 'peaceful';
  const hp = spec.hp ?? (isHostile ? 10 : isPeaceful ? 6 : 22);
  const maxHp = spec.maxHp ?? hp;

  return Object.freeze({
    id: spec.id,
    name: spec.name,
    title: spec.title || '',
    disposition: disp.id,
    role: spec.role || (isHostile ? 'enemy' : isPeaceful ? 'peaceful' : 'npc'),
    kind: spec.kind || (isHostile ? 'monster' : isPeaceful ? 'peaceful' : 'npc'),
    team: spec.team || (isHostile ? 'enemy' : 'neutral'),
    creatureId: spec.creatureId || null,
    icon: spec.icon || disp.icon,
    portrait: spec.portrait,
    avatar: spec.avatar || spec.portrait,
    image: spec.image || spec.portrait,
    x: spec.x,
    y: spec.y,
    size: spec.size || (isPeaceful ? 'tiny' : 'medium'),
    radiusFt: spec.radiusFt ?? (isPeaceful ? 1.5 : 2.5),
    color: spec.color || disp.color,
    hp,
    maxHp,
    ac: spec.ac ?? 15,
    level: spec.level ?? (isHostile ? 0 : isPeaceful ? -1 : 2),
    greeting: spec.greeting || '',
  });
}

// ============================================================================
// Handcrafted Cardinal Neighbor Chunks (120 × 90 ft Gridless)
// ============================================================================

const SOUTH_ROAD_SEATS = Object.freeze([
  makeSeat({ id: 'seat-sr-log-nw', label: 'Northwest Mossy Log', category: 'bench', x: 28, y: 18, r: 2.1, seatFacingRad: 0.78 }),
  makeSeat({ id: 'seat-sr-log-sw', label: 'Southwest Resting Log', category: 'bench', x: 35, y: 72, r: 2.1, seatFacingRad: -0.78 }),
]);

const CHUNK_SOUTH_ROAD = Object.freeze({
  id: 'chunk_0_1',
  name: 'South Forest Road & Crossroads',
  theme: 'woodland-road',
  widthFt: CHUNK_WIDTH_FT,
  heightFt: CHUNK_HEIGHT_FT,
  chunkCoords: Object.freeze({ cx: 0, cy: 1 }),
  chunkSizeFt: Object.freeze({ widthFt: CHUNK_WIDTH_FT, heightFt: CHUNK_HEIGHT_FT }),
  gridless: true,
  units: 'ft',
  ambientLight: 'outdoor',
  fogOfWar: true,
  dynamicVision: true,
  visionRangeFt: 78,
  backgroundImage: './assets/maps/chunk_south_road.png',
  imageUrl: './assets/maps/chunk_south_road.png',
  backgroundColor: '#0e1610',
  safeSpawn: Object.freeze({ x: 60, y: 45 }),
  description:
    'Lantern-lit woodland crossroads south of the Wayfarer Tavern with open trails in all four directions, mossy resting logs, and roadside ambush cover.',
  walls: Object.freeze([]),
  obstacles: Object.freeze([
    // Crossroads props
    makeCircleObstacle({ id: 'obs-sr-signpost', label: 'Crossroads Signpost', category: 'prop', x: 68.5, y: 27.0, r: 2.0 }),
    makeRectObstacle({ id: 'obs-sr-lantern', label: 'Roadside Stone Lantern', category: 'prop', x: 71.0, y: 31.5, w: 5.0, h: 5.5 }),
    // Mossy boulders
    makeCircleObstacle({ id: 'obs-sr-rock-nw', label: 'Northwest Mossy Boulder', category: 'rock', x: 37.0, y: 27.5, r: 4.0 }),
    makeCircleObstacle({ id: 'obs-sr-rock-ne', label: 'Northeast Mossy Crag', category: 'rock', x: 101.0, y: 22.0, r: 6.8 }),
    makeCircleObstacle({ id: 'obs-sr-rock-sw', label: 'Southwest Trail Boulder', category: 'rock', x: 15.5, y: 69.5, r: 4.0 }),
    makeCircleObstacle({ id: 'obs-sr-rock-se', label: 'Southeast Mossy Boulder', category: 'rock', x: 84.5, y: 73.5, r: 4.6 }),
    // Corner pines (all four cardinal mid-edge corridors x=46..74 & y=33..57 remain wide open)
    makeCircleObstacle({ id: 'obs-sr-tree-nw-1', label: 'Northwest Corner Pine', category: 'tree', x: 7.5, y: 6.0, r: 8.5 }),
    makeCircleObstacle({ id: 'obs-sr-tree-nw-2', label: 'Northwest Grove Pine', category: 'tree', x: 18.0, y: 14.5, r: 7.2 }),
    makeCircleObstacle({ id: 'obs-sr-tree-nw-3', label: 'North Verge Pine West', category: 'tree', x: 35.0, y: 4.5, r: 7.5 }),
    makeCircleObstacle({ id: 'obs-sr-tree-nw-4', label: 'West Verge Pine North', category: 'tree', x: 5.5, y: 26.0, r: 6.2 }),
    makeCircleObstacle({ id: 'obs-sr-tree-ne-1', label: 'North Verge Pine East', category: 'tree', x: 82.0, y: 4.5, r: 6.8 }),
    makeCircleObstacle({ id: 'obs-sr-tree-ne-2', label: 'Northeast Ridge Pine', category: 'tree', x: 99.0, y: 6.5, r: 7.8 }),
    makeCircleObstacle({ id: 'obs-sr-tree-ne-3', label: 'Northeast Corner Pine', category: 'tree', x: 114.5, y: 7.0, r: 8.2 }),
    makeCircleObstacle({ id: 'obs-sr-tree-ne-4', label: 'Northeast Clearing Pine', category: 'tree', x: 87.5, y: 18.0, r: 6.8 }),
    makeCircleObstacle({ id: 'obs-sr-tree-sw-1', label: 'West Verge Pine South', category: 'tree', x: 6.0, y: 71.0, r: 7.8 }),
    makeCircleObstacle({ id: 'obs-sr-tree-sw-2', label: 'Southwest Trail Pine', category: 'tree', x: 24.5, y: 70.5, r: 7.2 }),
    makeCircleObstacle({ id: 'obs-sr-tree-sw-3', label: 'Southwest Corner Pine', category: 'tree', x: 7.0, y: 86.0, r: 8.2 }),
    makeCircleObstacle({ id: 'obs-sr-tree-sw-4', label: 'South Verge Pine West', category: 'tree', x: 36.0, y: 82.0, r: 6.2 }),
    makeCircleObstacle({ id: 'obs-sr-tree-se-1', label: 'South Verge Pine East', category: 'tree', x: 82.5, y: 83.5, r: 7.2 }),
    makeCircleObstacle({ id: 'obs-sr-tree-se-2', label: 'Southeast Grove Pine', category: 'tree', x: 97.5, y: 70.5, r: 7.2 }),
    makeCircleObstacle({ id: 'obs-sr-tree-se-3', label: 'East Verge Pine South', category: 'tree', x: 114.5, y: 69.5, r: 7.8 }),
    makeCircleObstacle({ id: 'obs-sr-tree-se-4', label: 'Southeast Corner Pine', category: 'tree', x: 113.0, y: 86.0, r: 8.2 }),
  ]),
  seats: SOUTH_ROAD_SEATS,
  interactables: makeInteractablesFromSeats(SOUTH_ROAD_SEATS),
  lights: Object.freeze([
    Object.freeze({
      id: 'l-sr-lantern',
      label: 'Roadside Stone Lantern',
      x: 73.5,
      y: 34.5,
      brightFt: 26,
      dimFt: 48,
      color: '#ffbd59',
      intensity: 0.95,
      flicker: true,
    }),
  ]),
  terrainZones: Object.freeze([]),
  npcs: Object.freeze([
    makeChunkToken({
      id: 'npc-road-scout',
      name: 'Tarin the Road Warden',
      title: 'Crossroads Patrol Scout',
      disposition: 'npc',
      portrait: './assets/tokens/hero_elf.png',
      x: 54,
      y: 40,
      hp: 24,
      maxHp: 24,
      ac: 16,
      level: 2,
      greeting: 'The south crossroads connect the Wayfarer Tavern to the frontier trails. Keep an eye on the southeast ditch for goblins.',
    }),
    makeChunkToken({
      id: 'hostile-road-goblin',
      name: 'Roadside Goblin',
      title: 'Crossroads Ambusher',
      disposition: 'hostile',
      creatureId: 'goblin-warrior',
      portrait: './assets/tokens/monster_goblin.png',
      x: 84,
      y: 58,
      size: 'small',
      hp: 8,
      maxHp: 8,
      ac: 15,
      level: -1,
    }),
  ]),
  pins: Object.freeze([]),
});

const EAST_GLADE_SEATS = Object.freeze([
  makeSeat({ id: 'seat-eg-log-ne-1', label: 'Northeast Campfire Log West', category: 'bench', x: 69.5, y: 34.5, r: 2.0, seatFacingRad: 2.31 }),
  makeSeat({ id: 'seat-eg-log-ne-2', label: 'Northeast Campfire Log East', category: 'bench', x: 74.5, y: 39.0, r: 2.0, seatFacingRad: 2.75 }),
  makeSeat({ id: 'seat-eg-log-sw-1', label: 'Southwest Campfire Log West', category: 'bench', x: 46.5, y: 52.5, r: 2.0, seatFacingRad: -0.51 }),
  makeSeat({ id: 'seat-eg-log-sw-2', label: 'Southwest Campfire Log East', category: 'bench', x: 51.5, y: 57.5, r: 2.0, seatFacingRad: -0.97 }),
]);

const CHUNK_EAST_GLADE = Object.freeze({
  id: 'chunk_1_0',
  name: 'East Woodland Glade & Campfire',
  theme: 'woodland-glade',
  widthFt: CHUNK_WIDTH_FT,
  heightFt: CHUNK_HEIGHT_FT,
  chunkCoords: Object.freeze({ cx: 1, cy: 0 }),
  chunkSizeFt: Object.freeze({ widthFt: CHUNK_WIDTH_FT, heightFt: CHUNK_HEIGHT_FT }),
  gridless: true,
  units: 'ft',
  ambientLight: 'outdoor',
  fogOfWar: true,
  dynamicVision: true,
  visionRangeFt: 78,
  backgroundImage: './assets/maps/chunk_east_glade.png',
  imageUrl: './assets/maps/chunk_east_glade.png',
  backgroundColor: '#0e1712',
  safeSpawn: Object.freeze({ x: 45, y: 45 }),
  description:
    'A mossy woodland clearing framed by three carved runestones, fallen resting logs, and a crackling central campfire east of the tavern.',
  walls: Object.freeze([]),
  obstacles: Object.freeze([
    // Central stone-ringed campfire & 3 carved runestones
    makeCircleObstacle({ id: 'obs-eg-campfire', label: 'Stone-Ringed Campfire', category: 'hearth', x: 60.0, y: 45.0, r: 5.5 }),
    makeCircleObstacle({ id: 'obs-eg-rune-nw', label: 'Northwest Carved Runestone', category: 'rock', x: 42.0, y: 27.0, r: 4.5 }),
    makeCircleObstacle({ id: 'obs-eg-rune-ne', label: 'Northeast Carved Runestone', category: 'rock', x: 79.0, y: 26.0, r: 4.5 }),
    makeCircleObstacle({ id: 'obs-eg-rune-se', label: 'Southeast Carved Runestone', category: 'rock', x: 79.0, y: 64.0, r: 4.5 }),
    // Corner pines & boulders
    makeCircleObstacle({ id: 'obs-eg-tree-nw-1', label: 'Northwest Glade Pine', category: 'tree', x: 8.0, y: 8.0, r: 9.0 }),
    makeCircleObstacle({ id: 'obs-eg-tree-nw-2', label: 'North Verge Pine West', category: 'tree', x: 27.5, y: 5.0, r: 8.0 }),
    makeCircleObstacle({ id: 'obs-eg-tree-nw-3', label: 'West Verge Pine North', category: 'tree', x: 6.5, y: 25.0, r: 6.8 }),
    makeCircleObstacle({ id: 'obs-eg-rock-nw', label: 'Northwest Mossy Boulder', category: 'rock', x: 17.0, y: 23.0, r: 4.8 }),
    makeCircleObstacle({ id: 'obs-eg-tree-ne-1', label: 'North Verge Pine East', category: 'tree', x: 81.5, y: 5.0, r: 6.8 }),
    makeCircleObstacle({ id: 'obs-eg-tree-ne-2', label: 'Northeast Glade Pine', category: 'tree', x: 111.5, y: 9.5, r: 9.0 }),
    makeCircleObstacle({ id: 'obs-eg-rock-ne', label: 'Northeast Mossy Boulder', category: 'rock', x: 107.0, y: 22.5, r: 5.2 }),
    makeCircleObstacle({ id: 'obs-eg-tree-sw-1', label: 'West Verge Pine South', category: 'tree', x: 6.5, y: 68.5, r: 8.0 }),
    makeCircleObstacle({ id: 'obs-eg-tree-sw-2', label: 'Southwest Corner Pine', category: 'tree', x: 11.0, y: 84.5, r: 8.5 }),
    makeCircleObstacle({ id: 'obs-eg-tree-sw-3', label: 'South Verge Pine West', category: 'tree', x: 31.5, y: 85.0, r: 7.5 }),
    makeCircleObstacle({ id: 'obs-eg-rock-sw', label: 'Southwest Glade Boulder', category: 'rock', x: 17.5, y: 72.5, r: 4.8 }),
    makeCircleObstacle({ id: 'obs-eg-tree-se-1', label: 'South Verge Pine East', category: 'tree', x: 84.5, y: 84.5, r: 7.5 }),
    makeCircleObstacle({ id: 'obs-eg-tree-se-2', label: 'East Verge Pine South', category: 'tree', x: 113.0, y: 69.0, r: 8.0 }),
    makeCircleObstacle({ id: 'obs-eg-tree-se-3', label: 'Southeast Corner Pine', category: 'tree', x: 111.5, y: 85.0, r: 8.5 }),
    makeCircleObstacle({ id: 'obs-eg-rock-se', label: 'Southeast Glade Boulder', category: 'rock', x: 102.0, y: 74.5, r: 4.8 }),
  ]),
  seats: EAST_GLADE_SEATS,
  interactables: makeInteractablesFromSeats(EAST_GLADE_SEATS),
  lights: Object.freeze([
    Object.freeze({
      id: 'l-eg-campfire',
      label: 'Glade Campfire',
      x: 60.0,
      y: 45.0,
      brightFt: 30,
      dimFt: 54,
      color: '#ff8a34',
      intensity: 1.05,
      flicker: true,
    }),
  ]),
  terrainZones: Object.freeze([]),
  npcs: Object.freeze([
    makeChunkToken({
      id: 'npc-glade-bard',
      name: 'Sera the Trail Singer',
      title: 'Campfire Wayfarer Bard',
      disposition: 'npc',
      portrait: './assets/tokens/hero_human.png',
      x: 52,
      y: 38,
      hp: 22,
      maxHp: 22,
      ac: 15,
      level: 2,
      greeting: 'Pull up a mossy log beside the flames! The old runestones glow softly whenever travelers share stories.',
    }),
    makeChunkToken({
      id: 'hostile-glade-orc',
      name: 'Glade Orc Raider',
      title: 'Eastern Trail Raider',
      disposition: 'hostile',
      creatureId: 'orc-brute',
      portrait: './assets/tokens/monster_orc_raider.png',
      x: 92,
      y: 46,
      hp: 16,
      maxHp: 16,
      ac: 15,
      level: 0,
    }),
  ]),
  pins: Object.freeze([]),
});

const WEST_BROOK_SEATS = Object.freeze([
  makeSeat({ id: 'seat-wb-bank-ne', label: 'East Bank Resting Boulder', category: 'bench', x: 80, y: 36, r: 2.0, seatFacingRad: 2.35 }),
  makeSeat({ id: 'seat-wb-bank-sw', label: 'West Bank Mossy Log', category: 'bench', x: 38, y: 58, r: 2.0, seatFacingRad: -0.75 }),
]);

const CHUNK_WEST_BROOK = Object.freeze({
  id: 'chunk_-1_0',
  name: 'West Forest Brook & Stone Bridge',
  theme: 'woodland-brook',
  widthFt: CHUNK_WIDTH_FT,
  heightFt: CHUNK_HEIGHT_FT,
  chunkCoords: Object.freeze({ cx: -1, cy: 0 }),
  chunkSizeFt: Object.freeze({ widthFt: CHUNK_WIDTH_FT, heightFt: CHUNK_HEIGHT_FT }),
  gridless: true,
  units: 'ft',
  ambientLight: 'outdoor',
  fogOfWar: true,
  dynamicVision: true,
  visionRangeFt: 78,
  backgroundImage: './assets/maps/chunk_west_brook.png',
  imageUrl: './assets/maps/chunk_west_brook.png',
  backgroundColor: '#0c1614',
  safeSpawn: Object.freeze({ x: 72, y: 45 }),
  description:
    'An arched cobblestone bridge spanning a clear woodland brook west of the tavern, lit by a single warm brass post lantern.',
  walls: Object.freeze([]),
  obstacles: Object.freeze([
    // Stone bridge parapets (central deck y=40.1..50.0 remains completely open!)
    makeRectObstacle({ id: 'obs-wb-parapet-n', label: 'Stone Bridge North Parapet', category: 'prop', x: 42.5, y: 37.5, w: 35.0, h: 2.6 }),
    makeRectObstacle({ id: 'obs-wb-parapet-s', label: 'Stone Bridge South Parapet', category: 'prop', x: 42.5, y: 50.0, w: 35.0, h: 2.6 }),
    // Deep brook water pools north & south of the bridge (blocks movement, transparent to sight)
    makeCircleObstacle({ id: 'obs-wb-water-nw', label: 'North Brook Deep Pool', category: 'water', x: 35.0, y: 24.0, r: 7.5, blocksMovement: true, blocksSight: false }),
    makeCircleObstacle({ id: 'obs-wb-water-se', label: 'South Brook Deep Pool', category: 'water', x: 82.0, y: 68.0, r: 6.8, blocksMovement: true, blocksSight: false }),
    // Corner pines & mossy boulders
    makeCircleObstacle({ id: 'obs-wb-tree-nw-1', label: 'Northwest Brook Pine', category: 'tree', x: 6.0, y: 5.5, r: 7.5 }),
    makeCircleObstacle({ id: 'obs-wb-tree-nw-2', label: 'North Verge Pine West', category: 'tree', x: 39.5, y: 4.5, r: 5.8 }),
    makeCircleObstacle({ id: 'obs-wb-tree-nw-3', label: 'West Verge Pine North', category: 'tree', x: 4.5, y: 26.5, r: 5.8 }),
    makeCircleObstacle({ id: 'obs-wb-rock-nw', label: 'Northwest Bank Boulder', category: 'rock', x: 15.0, y: 27.0, r: 4.0 }),
    makeCircleObstacle({ id: 'obs-wb-tree-ne-1', label: 'North Verge Pine East', category: 'tree', x: 81.5, y: 4.5, r: 6.5 }),
    makeCircleObstacle({ id: 'obs-wb-tree-ne-2', label: 'Northeast Corner Pine', category: 'tree', x: 113.5, y: 5.5, r: 7.8 }),
    makeCircleObstacle({ id: 'obs-wb-tree-ne-3', label: 'Northeast Clearing Pine', category: 'tree', x: 99.5, y: 24.5, r: 6.5 }),
    makeCircleObstacle({ id: 'obs-wb-rock-ne', label: 'Northeast Bank Boulder', category: 'rock', x: 110.5, y: 14.5, r: 4.0 }),
    makeCircleObstacle({ id: 'obs-wb-tree-sw-1', label: 'West Verge Pine South', category: 'tree', x: 5.5, y: 72.5, r: 7.8 }),
    makeCircleObstacle({ id: 'obs-wb-tree-sw-2', label: 'Southwest Corner Pine', category: 'tree', x: 7.0, y: 86.0, r: 7.8 }),
    makeCircleObstacle({ id: 'obs-wb-tree-sw-3', label: 'South Verge Pine West', category: 'tree', x: 39.5, y: 83.5, r: 5.5 }),
    makeCircleObstacle({ id: 'obs-wb-rock-sw', label: 'Southwest Mossy Boulder', category: 'rock', x: 22.0, y: 62.0, r: 3.5 }),
    makeCircleObstacle({ id: 'obs-wb-tree-se-1', label: 'South Verge Pine East', category: 'tree', x: 82.5, y: 84.5, r: 7.2 }),
    makeCircleObstacle({ id: 'obs-wb-tree-se-2', label: 'East Verge Pine South', category: 'tree', x: 107.0, y: 65.5, r: 6.8 }),
    makeCircleObstacle({ id: 'obs-wb-tree-se-3', label: 'Southeast Corner Pine', category: 'tree', x: 114.5, y: 85.0, r: 7.8 }),
  ]),
  seats: WEST_BROOK_SEATS,
  interactables: makeInteractablesFromSeats(WEST_BROOK_SEATS),
  lights: Object.freeze([
    Object.freeze({
      id: 'l-wb-lantern',
      label: 'East Bridge Lantern',
      x: 76.5,
      y: 41.0,
      brightFt: 24,
      dimFt: 44,
      color: '#ffbe55',
      intensity: 0.92,
      flicker: true,
    }),
  ]),
  terrainZones: Object.freeze([]),
  npcs: Object.freeze([
    makeChunkToken({
      id: 'peaceful-brook-cat',
      name: 'Pebble the Whiskered',
      title: 'Peaceful Bridge Cat',
      disposition: 'peaceful',
      portrait: './assets/tokens/peaceful_cat.png',
      x: 68,
      y: 45,
      size: 'tiny',
      radiusFt: 1.5,
      hp: 6,
      maxHp: 6,
      ac: 14,
      level: -1,
      greeting: 'Mrrp~ *watches silver minnows darting beneath the stone bridge*',
    }),
    makeChunkToken({
      id: 'hostile-brook-goblin',
      name: 'Brookside Raider',
      title: 'Bridge Toll Goblin',
      disposition: 'hostile',
      creatureId: 'goblin-warrior',
      portrait: './assets/tokens/monster_goblin.png',
      x: 28,
      y: 46,
      size: 'small',
      hp: 8,
      maxHp: 8,
      ac: 15,
      level: -1,
    }),
  ]),
  pins: Object.freeze([]),
});

const NORTH_RIDGE_SEATS = Object.freeze([
  makeSeat({ id: 'seat-nr-stone-w', label: 'West Watchtower Stone Perch', category: 'bench', x: 51, y: 43, r: 2.0, seatFacingRad: -0.18 }),
  makeSeat({ id: 'seat-nr-stone-e', label: 'East Watchtower Stone Perch', category: 'bench', x: 68, y: 50, r: 2.0, seatFacingRad: -2.0 }),
]);

// 7 sight-blocking stone ruin segments forming the central octagonal watchtower (radius ~16 ft around (60, 44))
// with an open 8 ft SOUTH entrance doorway gap at x: 56..64, y: 59!
const NORTH_RIDGE_WALLS = Object.freeze([
  Object.freeze({ id: 'w-nr-tower-n', x1: 53.5, y1: 29.0, x2: 66.5, y2: 29.0, type: 'wall', label: 'Watchtower Ruin North Wall' }),
  Object.freeze({ id: 'w-nr-tower-ne', x1: 66.5, y1: 29.0, x2: 75.5, y2: 38.0, type: 'wall', label: 'Watchtower Ruin Northeast Wall' }),
  Object.freeze({ id: 'w-nr-tower-e', x1: 75.5, y1: 38.0, x2: 75.5, y2: 50.0, type: 'wall', label: 'Watchtower Ruin East Wall' }),
  Object.freeze({ id: 'w-nr-tower-se', x1: 75.5, y1: 50.0, x2: 64.0, y2: 59.0, type: 'wall', label: 'Watchtower Ruin Southeast Wall' }),
  Object.freeze({ id: 'w-nr-tower-sw', x1: 56.0, y1: 59.0, x2: 44.5, y2: 50.0, type: 'wall', label: 'Watchtower Ruin Southwest Wall' }),
  Object.freeze({ id: 'w-nr-tower-w', x1: 44.5, y1: 50.0, x2: 44.5, y2: 38.0, type: 'wall', label: 'Watchtower Ruin West Wall' }),
  Object.freeze({ id: 'w-nr-tower-nw', x1: 44.5, y1: 38.0, x2: 53.5, y2: 29.0, type: 'wall', label: 'Watchtower Ruin Northwest Wall' }),
]);

const CHUNK_NORTH_RIDGE = Object.freeze({
  id: 'chunk_0_-1',
  name: 'North Pine Ridge & Ruined Watchtower',
  theme: 'pine-ridge',
  widthFt: CHUNK_WIDTH_FT,
  heightFt: CHUNK_HEIGHT_FT,
  chunkCoords: Object.freeze({ cx: 0, cy: -1 }),
  chunkSizeFt: Object.freeze({ widthFt: CHUNK_WIDTH_FT, heightFt: CHUNK_HEIGHT_FT }),
  gridless: true,
  units: 'ft',
  ambientLight: 'outdoor',
  fogOfWar: true,
  dynamicVision: true,
  visionRangeFt: 78,
  backgroundImage: './assets/maps/chunk_north_ridge.png',
  imageUrl: './assets/maps/chunk_north_ridge.png',
  backgroundColor: '#101714',
  safeSpawn: Object.freeze({ x: 60, y: 74 }),
  description:
    'A windswept northern pine ridge encircling the stone walls of an octagonal ruined watchtower with an open south archway and glowing iron brazier.',
  walls: NORTH_RIDGE_WALLS,
  obstacles: Object.freeze([
    // Central iron brazier inside the watchtower
    makeCircleObstacle({ id: 'obs-nr-brazier', label: 'Watchtower Iron Brazier', category: 'hearth', x: 65.0, y: 40.5, r: 2.6 }),
    // Corner ridge cliffs & pines (ring road & all 4 cardinal exits completely clear)
    makeCircleObstacle({ id: 'obs-nr-rock-nw', label: 'Northwest Ridge Cliff', category: 'rock', x: 8.5, y: 19.0, r: 7.2 }),
    makeCircleObstacle({ id: 'obs-nr-tree-nw-1', label: 'Northwest Corner Pine', category: 'tree', x: 7.0, y: 5.5, r: 8.2 }),
    makeCircleObstacle({ id: 'obs-nr-tree-nw-2', label: 'North Ridge Pine West', category: 'tree', x: 23.5, y: 4.5, r: 6.8 }),
    makeCircleObstacle({ id: 'obs-nr-tree-nw-3', label: 'North Verge Pine West', category: 'tree', x: 39.5, y: 4.0, r: 5.5 }),
    makeCircleObstacle({ id: 'obs-nr-tree-ne-1', label: 'North Verge Pine East', category: 'tree', x: 80.5, y: 4.5, r: 6.0 }),
    makeCircleObstacle({ id: 'obs-nr-rock-ne-1', label: 'Northeast Ridge Outcrop', category: 'rock', x: 97.0, y: 11.5, r: 6.8 }),
    makeCircleObstacle({ id: 'obs-nr-tree-ne-2', label: 'Northeast Corner Pine', category: 'tree', x: 113.5, y: 7.0, r: 8.2 }),
    makeCircleObstacle({ id: 'obs-nr-tree-ne-3', label: 'Northeast Ridge Pine', category: 'tree', x: 98.5, y: 24.5, r: 6.2 }),
    makeCircleObstacle({ id: 'obs-nr-rock-ne-2', label: 'East Ridge Cliff North', category: 'rock', x: 113.5, y: 22.5, r: 6.2 }),
    makeCircleObstacle({ id: 'obs-nr-rock-sw-1', label: 'West Ridge Cliff South', category: 'rock', x: 12.5, y: 67.5, r: 6.8 }),
    makeCircleObstacle({ id: 'obs-nr-tree-sw-1', label: 'Southwest Corner Pine', category: 'tree', x: 7.0, y: 84.5, r: 8.2 }),
    makeCircleObstacle({ id: 'obs-nr-tree-sw-2', label: 'South Ridge Pine West', category: 'tree', x: 21.5, y: 85.0, r: 7.2 }),
    makeCircleObstacle({ id: 'obs-nr-rock-sw-2', label: 'Southwest Ridge Crag', category: 'rock', x: 31.0, y: 77.5, r: 6.2 }),
    makeCircleObstacle({ id: 'obs-nr-tree-se-1', label: 'South Verge Pine East', category: 'tree', x: 81.5, y: 84.5, r: 6.8 }),
    makeCircleObstacle({ id: 'obs-nr-tree-se-2', label: 'East Verge Pine South', category: 'tree', x: 107.0, y: 66.5, r: 7.2 }),
    makeCircleObstacle({ id: 'obs-nr-rock-se', label: 'Southeast Ridge Cliff', category: 'rock', x: 103.5, y: 78.5, r: 6.2 }),
    makeCircleObstacle({ id: 'obs-nr-tree-se-3', label: 'Southeast Corner Pine', category: 'tree', x: 114.5, y: 85.0, r: 7.8 }),
  ]),
  seats: NORTH_RIDGE_SEATS,
  interactables: makeInteractablesFromSeats(NORTH_RIDGE_SEATS),
  lights: Object.freeze([
    Object.freeze({
      id: 'l-nr-brazier',
      label: 'Watchtower Iron Brazier',
      x: 65.0,
      y: 40.5,
      brightFt: 28,
      dimFt: 50,
      color: '#ff8a34',
      intensity: 1.0,
      flicker: true,
    }),
  ]),
  terrainZones: Object.freeze([]),
  npcs: Object.freeze([
    makeChunkToken({
      id: 'npc-ridge-ranger',
      name: 'Kaelen the Ridge Watcher',
      title: 'Northern Ridge Ranger',
      disposition: 'npc',
      portrait: './assets/tokens/hero_dwarf.png',
      x: 60,
      y: 68,
      hp: 26,
      maxHp: 26,
      ac: 16,
      level: 3,
      greeting: 'Watch your footing along the ridge — an ancient skeleton still patrols the ruined watchtower just beyond that archway.',
    }),
    makeChunkToken({
      id: 'hostile-ridge-skeleton',
      name: 'Watchtower Skeleton',
      title: 'Ruined Tower Sentry',
      disposition: 'hostile',
      creatureId: 'skeleton-guard',
      portrait: './assets/tokens/monster_skeleton.png',
      x: 56,
      y: 41,
      hp: 10,
      maxHp: 10,
      ac: 16,
      level: -1,
    }),
  ]),
  pins: Object.freeze([]),
});

const HANDCRAFTED_TEMPLATES = new Map([
  ['0,1', CHUNK_SOUTH_ROAD],
  ['1,0', CHUNK_EAST_GLADE],
  ['-1,0', CHUNK_WEST_BROOK],
  ['0,-1', CHUNK_NORTH_RIDGE],
]);

export const HANDCRAFTED_CHUNKS_META = Object.freeze([
  Object.freeze({
    cx: 0,
    cy: 0,
    id: TAVERN_MAP_ID,
    name: 'The Wayfarer Tavern & Moonlit Courtyard',
    backgroundImage: './assets/maps/tavern_battlemap.png',
  }),
  Object.freeze({
    cx: 0,
    cy: 1,
    id: CHUNK_SOUTH_ROAD.id,
    name: CHUNK_SOUTH_ROAD.name,
    backgroundImage: CHUNK_SOUTH_ROAD.backgroundImage,
  }),
  Object.freeze({
    cx: 1,
    cy: 0,
    id: CHUNK_EAST_GLADE.id,
    name: CHUNK_EAST_GLADE.name,
    backgroundImage: CHUNK_EAST_GLADE.backgroundImage,
  }),
  Object.freeze({
    cx: -1,
    cy: 0,
    id: CHUNK_WEST_BROOK.id,
    name: CHUNK_WEST_BROOK.name,
    backgroundImage: CHUNK_WEST_BROOK.backgroundImage,
  }),
  Object.freeze({
    cx: 0,
    cy: -1,
    id: CHUNK_NORTH_RIDGE.id,
    name: CHUNK_NORTH_RIDGE.name,
    backgroundImage: CHUNK_NORTH_RIDGE.backgroundImage,
  }),
]);

// ============================================================================
// Deterministic Infinite Procedural Frontier
// ============================================================================

const PROCEDURAL_BIOME_MAPS = Object.freeze([
  Object.freeze({ image: './assets/maps/chunk_south_road.png', theme: 'woodland-road', lightLabel: 'Frontier Trail Lantern', lightColor: '#ffbd59' }),
  Object.freeze({ image: './assets/maps/chunk_east_glade.png', theme: 'woodland-glade', lightLabel: 'Wayfarer Campfire', lightColor: '#ff8a34' }),
  Object.freeze({ image: './assets/maps/chunk_west_brook.png', theme: 'woodland-brook', lightLabel: 'Riverside Brass Lantern', lightColor: '#ffbe55' }),
  Object.freeze({ image: './assets/maps/chunk_north_ridge.png', theme: 'pine-ridge', lightLabel: 'Ridge Watch Brazier', lightColor: '#ff8a34' }),
]);

const PROCEDURAL_BIOME_NAMES = Object.freeze([
  'Whispering Pines',
  'Mossglen Crossing',
  'Mistwood Hollow',
  'Old Stone Trail',
  'Highland Clearing',
]);

const FRONTIER_HOSTILES = Object.freeze([
  Object.freeze({
    name: 'Frontier Goblin Scout',
    title: 'Wilderness Skirmisher',
    creatureId: 'goblin-warrior',
    portrait: './assets/tokens/monster_goblin.png',
    size: 'small',
    hp: 8,
    ac: 15,
    level: -1,
  }),
  Object.freeze({
    name: 'Wildwood Orc Raider',
    title: 'Frontier Marauder',
    creatureId: 'orc-brute',
    portrait: './assets/tokens/monster_orc_raider.png',
    size: 'medium',
    hp: 16,
    ac: 15,
    level: 0,
  }),
  Object.freeze({
    name: 'Ruinbone Sentry',
    title: 'Wandering Undead',
    creatureId: 'skeleton-guard',
    portrait: './assets/tokens/monster_skeleton.png',
    size: 'medium',
    hp: 10,
    ac: 16,
    level: -1,
  }),
]);

const FRONTIER_TRAVELERS = Object.freeze([
  Object.freeze({
    name: 'Rowan the Trailblazer',
    title: 'Frontier Scout',
    disposition: 'npc',
    portrait: './assets/tokens/hero_elf.png',
    greeting: 'You are venturing deep into the uncharted frontier! Watch the twilight tree line.',
  }),
  Object.freeze({
    name: 'Bramwell the Peddler',
    title: 'Wandering Pack Merchant',
    disposition: 'npc',
    portrait: './assets/tokens/npc_merchant.png',
    greeting: 'Roads stretch endlessly out here, traveler. Warm your hands by the camp lamp before moving on.',
  }),
  Object.freeze({
    name: 'Fern the Forest Cat',
    title: 'Peaceful Woodland Stray',
    disposition: 'peaceful',
    portrait: './assets/tokens/peaceful_cat.png',
    size: 'tiny',
    radiusFt: 1.5,
    greeting: 'Purr~ *stretches lazily beside the mossy trail*',
  }),
]);

function hashChunkSeed(cx, cy, worldSeed = 424242) {
  let h = Math.imul(cx | 0, 374761393) ^ Math.imul(cy | 0, 668265263) ^ Math.imul(worldSeed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) || 1;
}

function createDeterministicRng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically generates a playable 120 × 90 ft gridless frontier chunk for any `(cx, cy)`.
 * All four cardinal mid-edge corridors and arrival zones remain unobstructed.
 *
 * @param {number} cx
 * @param {number} cy
 * @param {number} [worldSeed=424242]
 * @returns {object}
 */
export function generateProceduralChunkScene(cx, cy, worldSeed = 424242) {
  const x = normalizeIntCoord(cx);
  const y = normalizeIntCoord(cy);
  const id = chunkKeyFromCoords(x, y);
  const seed = hashChunkSeed(x, y, worldSeed);
  const rng = createDeterministicRng(seed);

  const biome = PROCEDURAL_BIOME_MAPS[Math.floor(rng() * PROCEDURAL_BIOME_MAPS.length)];
  const baseName = PROCEDURAL_BIOME_NAMES[Math.floor(rng() * PROCEDURAL_BIOME_NAMES.length)];
  const name = `${baseName} (${x}, ${y})`;

  // Safe corner trees & inner scenic boulders — strictly outside cardinal exits & arrival corridors
  const obstacles = [
    makeCircleObstacle({ id: `obs-${id}-tree-nw`, label: 'Northwest Frontier Pine', category: 'tree', x: 7.0, y: 6.0, r: 6.5 }),
    makeCircleObstacle({ id: `obs-${id}-tree-ne`, label: 'Northeast Frontier Pine', category: 'tree', x: 113.0, y: 6.0, r: 6.5 }),
    makeCircleObstacle({ id: `obs-${id}-tree-sw`, label: 'Southwest Frontier Pine', category: 'tree', x: 7.0, y: 84.0, r: 6.5 }),
    makeCircleObstacle({ id: `obs-${id}-tree-se`, label: 'Southeast Frontier Pine', category: 'tree', x: 113.0, y: 84.0, r: 6.5 }),
    makeCircleObstacle({
      id: `obs-${id}-rock-nw`,
      label: 'Mossy Trail Boulder',
      category: 'rock',
      x: Number((27 + rng() * 9).toFixed(1)),
      y: Number((20 + rng() * 6).toFixed(1)),
      r: Number((3.6 + rng() * 1.2).toFixed(1)),
    }),
    makeCircleObstacle({
      id: `obs-${id}-rock-se`,
      label: 'Weathered Frontier Crag',
      category: 'rock',
      x: Number((84 + rng() * 9).toFixed(1)),
      y: Number((64 + rng() * 6).toFixed(1)),
      r: Number((3.6 + rng() * 1.2).toFixed(1)),
    }),
  ];

  // Warm camp lantern/brazier light near the central clearing (kept clear of safeSpawn (60, 45))
  const lightX = Number((66 + rng() * 8).toFixed(1));
  const lightY = Number((33 + rng() * 5).toFixed(1));
  const lights = [
    {
      id: `l-${id}-camp`,
      label: biome.lightLabel,
      x: lightX,
      y: lightY,
      brightFt: 26,
      dimFt: 48,
      color: biome.lightColor,
      intensity: 0.95,
      flicker: true,
    },
  ];

  // 2 sittable camp perches positioned near the clearing
  const seats = [
    makeSeat({
      id: `seat-${id}-perch-w`,
      label: 'West Camp Resting Log',
      category: 'bench',
      x: Number((46 + rng() * 4).toFixed(1)),
      y: Number((34 + rng() * 4).toFixed(1)),
      r: 2.0,
      seatFacingRad: 0.55,
    }),
    makeSeat({
      id: `seat-${id}-perch-e`,
      label: 'East Camp Stone Perch',
      category: 'bench',
      x: Number((70 + rng() * 5).toFixed(1)),
      y: Number((54 + rng() * 4).toFixed(1)),
      r: 2.0,
      seatFacingRad: -2.4,
    }),
  ];

  // 1-2 deterministic frontier entities (1 hostile, plus optional wandering traveler/cat)
  const hostileSpec = FRONTIER_HOSTILES[Math.floor(rng() * FRONTIER_HOSTILES.length)];
  const npcs = [
    makeChunkToken({
      id: `hostile-${id}-1`,
      ...hostileSpec,
      disposition: 'hostile',
      x: Number((80 + rng() * 12).toFixed(1)),
      y: Number((41 + rng() * 8).toFixed(1)),
    }),
  ];

  if (rng() > 0.35) {
    const travelerSpec = FRONTIER_TRAVELERS[Math.floor(rng() * FRONTIER_TRAVELERS.length)];
    npcs.push(
      makeChunkToken({
        id: `npc-${id}-traveler`,
        ...travelerSpec,
        x: Number((44 + rng() * 8).toFixed(1)),
        y: Number((50 + rng() * 6).toFixed(1)),
      })
    );
  }

  return {
    id,
    name,
    theme: biome.theme,
    procedural: true,
    seed,
    widthFt: CHUNK_WIDTH_FT,
    heightFt: CHUNK_HEIGHT_FT,
    chunkCoords: { cx: x, cy: y },
    chunkSizeFt: { widthFt: CHUNK_WIDTH_FT, heightFt: CHUNK_HEIGHT_FT },
    gridless: true,
    units: 'ft',
    ambientLight: 'outdoor',
    fogOfWar: true,
    dynamicVision: true,
    visionRangeFt: 78,
    backgroundImage: biome.image,
    imageUrl: biome.image,
    backgroundColor: '#0e1611',
    safeSpawn: { x: 60, y: 45 },
    description: `Uncharted frontier clearing (${x}, ${y}) with open cardinal trails, a camp lantern, and resting perches.`,
    walls: [],
    obstacles,
    seats,
    interactables: makeInteractablesFromSeats(seats),
    lights,
    terrainZones: [],
    npcs,
    pins: [],
  };
}

// ============================================================================
// Public Chunk Resolution & Seamless Edge Transition API
// ============================================================================

/**
 * Resolves a mutable battlemap scene for integer chunk coordinates `(cx, cy)`.
 * Returns the handcrafted scene for the 5 core chunks, or a deterministic
 * procedural frontier chunk for any other coordinates.
 *
 * @param {number} cx
 * @param {number} cy
 * @param {number} [worldSeed=424242]
 * @returns {object}
 */
export function getChunkSceneByCoords(cx, cy, worldSeed = 424242) {
  const x = normalizeIntCoord(cx);
  const y = normalizeIntCoord(cy);
  if (x === 0 && y === 0) return createTavernBattleMap();
  const tpl = HANDCRAFTED_TEMPLATES.get(`${x},${y}`);
  if (tpl) return structuredClone(tpl);
  return generateProceduralChunkScene(x, y, worldSeed);
}

/**
 * Resolves a mutable battlemap scene by chunk scene ID (`'tavern_unterwegs'` or `'chunk_X_Y'`).
 * Returns `null` for non-chunk legacy scene IDs.
 *
 * @param {string} sceneId
 * @param {number} [worldSeed=424242]
 * @returns {object | null}
 */
export function getChunkSceneById(sceneId, worldSeed = 424242) {
  const coords = parseChunkCoordsFromSceneId(sceneId);
  if (!coords) return null;
  return getChunkSceneByCoords(coords.cx, coords.cy, worldSeed);
}

/**
 * Returns mutable copies of all 5 handcrafted core world chunks.
 *
 * @returns {Array<object>}
 */
export function listCoreChunkScenes() {
  return HANDCRAFTED_CHUNKS_META.map((meta) => getChunkSceneByCoords(meta.cx, meta.cy));
}

/**
 * Checks whether a token at `(x, y)` with `radiusFt` has entered an outer edge
 * trigger margin of a chunk scene, returning the neighbor chunk transition descriptor
 * or `null` if no transition is triggered (or if `scene` is not a chunk scene).
 *
 * @param {object} scene
 * @param {number} x
 * @param {number} y
 * @param {number} [radiusFt=2.5]
 * @returns {{
 *   direction: 'north'|'south'|'west'|'east',
 *   fromCx: number,
 *   fromCy: number,
 *   targetCx: number,
 *   targetCy: number,
 *   targetSceneId: string,
 *   spawnX: number,
 *   spawnY: number,
 * } | null}
 */
export function getNeighborChunkTransition(scene, x, y, radiusFt = 2.5) {
  if (!scene || !Number.isFinite(x) || !Number.isFinite(y)) return null;

  const coords = (
    scene.chunkCoords &&
    Number.isFinite(scene.chunkCoords.cx) &&
    Number.isFinite(scene.chunkCoords.cy)
  )
    ? { cx: normalizeIntCoord(scene.chunkCoords.cx), cy: normalizeIntCoord(scene.chunkCoords.cy) }
    : parseChunkCoordsFromSceneId(scene.id);

  if (!coords) return null;

  const wFt = Number(scene.widthFt || scene.chunkSizeFt?.widthFt || CHUNK_WIDTH_FT);
  const hFt = Number(scene.heightFt || scene.chunkSizeFt?.heightFt || CHUNK_HEIGHT_FT);
  const r = Number.isFinite(radiusFt) && radiusFt > 0 ? radiusFt : 2.5;
  const triggerMargin = EDGE_TRIGGER_MARGIN_FT + r;

  const clampedX = Math.max(22, Math.min(CHUNK_WIDTH_FT - 22, Number(x)));
  const clampedY = Math.max(18, Math.min(CHUNK_HEIGHT_FT - 18, Number(y)));

  let direction = null;
  let targetCx = coords.cx;
  let targetCy = coords.cy;
  let spawnX = clampedX;
  let spawnY = clampedY;

  if (y <= triggerMargin) {
    direction = 'north';
    targetCy = coords.cy - 1;
    spawnX = Number(clampedX.toFixed(2));
    spawnY = Number((CHUNK_HEIGHT_FT - EDGE_SPAWN_INSET_FT - r).toFixed(2));
  } else if (y >= hFt - triggerMargin) {
    direction = 'south';
    targetCy = coords.cy + 1;
    spawnX = Number(clampedX.toFixed(2));
    spawnY = Number((EDGE_SPAWN_INSET_FT + r).toFixed(2));
  } else if (x <= triggerMargin) {
    direction = 'west';
    targetCx = coords.cx - 1;
    spawnX = Number((CHUNK_WIDTH_FT - EDGE_SPAWN_INSET_FT - r).toFixed(2));
    spawnY = Number(clampedY.toFixed(2));
  } else if (x >= wFt - triggerMargin) {
    direction = 'east';
    targetCx = coords.cx + 1;
    spawnX = Number((EDGE_SPAWN_INSET_FT + r).toFixed(2));
    spawnY = Number(clampedY.toFixed(2));
  }

  if (!direction) return null;

  return {
    direction,
    fromCx: coords.cx,
    fromCy: coords.cy,
    targetCx,
    targetCy,
    targetSceneId: chunkKeyFromCoords(targetCx, targetCy),
    spawnX,
    spawnY,
  };
}

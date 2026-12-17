/**
 * VTTMMORPG (unterwegs) // Starting Tavern Battle Map ("The Wayfarer Tavern")
 * 120 × 90 ft Gridless Battle Map in exact Feet (1.0 world unit = 1.0 ft).
 *
 * 100% isomorphic ESM — no Node builtins, no browser globals.
 * 100% ORC-license compliant — original VTTMMORPG / unterwegs names & open PF2e Remaster mechanics.
 */

export const TAVERN_MAP_ID = 'tavern_unterwegs';

/**
 * Unified token dispositions for consistent nameplates, color rings,
 * interaction badges, and combat/dialogue behavior.
 */
export const TOKEN_DISPOSITIONS = Object.freeze({
  player: Object.freeze({
    id: 'player',
    label: 'Player',
    en: 'Player',
    icon: '🛡️',
    color: '#f5cf7b',
    ringColor: '#d4a64a',
    bgColor: 'rgba(212, 166, 74, 0.22)',
    textColor: '#fef3c7',
    showHpBar: true,
    attackable: false,
    interactive: true,
  }),
  npc: Object.freeze({
    id: 'npc',
    label: 'NPC',
    en: 'NPC',
    icon: '💬',
    color: '#38bdf8',
    ringColor: '#22d3ee',
    bgColor: 'rgba(56, 189, 248, 0.20)',
    textColor: '#e0f2fe',
    showHpBar: false,
    attackable: false,
    interactive: true,
  }),
  hostile: Object.freeze({
    id: 'hostile',
    label: 'Hostile',
    en: 'Hostile',
    icon: '⚔️',
    color: '#ef4444',
    ringColor: '#dc2626',
    bgColor: 'rgba(239, 68, 68, 0.22)',
    textColor: '#fee2e2',
    showHpBar: true,
    attackable: true,
    interactive: true,
  }),
  peaceful: Object.freeze({
    id: 'peaceful',
    label: 'Peaceful',
    en: 'Peaceful',
    icon: '🌿',
    color: '#22c55e',
    ringColor: '#16a34a',
    bgColor: 'rgba(34, 197, 94, 0.20)',
    textColor: '#dcfce7',
    showHpBar: false,
    attackable: false,
    interactive: true,
  }),
});

/**
 * Resolves a disposition (string or token object) to its canonical
 * TOKEN_DISPOSITIONS profile (including fallbacks for legacy role/kind fields).
 */
export function getTokenDisposition(dispositionOrToken) {
  if (!dispositionOrToken) return TOKEN_DISPOSITIONS.npc;
  if (typeof dispositionOrToken === 'string') {
    return TOKEN_DISPOSITIONS[dispositionOrToken] || TOKEN_DISPOSITIONS.npc;
  }
  const explicit = dispositionOrToken.disposition;
  if (explicit && TOKEN_DISPOSITIONS[explicit]) {
    return TOKEN_DISPOSITIONS[explicit];
  }
  if (dispositionOrToken.kind === 'player' || dispositionOrToken.team === 'player') {
    return TOKEN_DISPOSITIONS.player;
  }
  if (
    dispositionOrToken.role === 'enemy' ||
    dispositionOrToken.kind === 'monster' ||
    dispositionOrToken.team === 'enemy'
  ) {
    return TOKEN_DISPOSITIONS.hostile;
  }
  if (dispositionOrToken.role === 'peaceful' || dispositionOrToken.kind === 'peaceful') {
    return TOKEN_DISPOSITIONS.peaceful;
  }
  return TOKEN_DISPOSITIONS.npc;
}

/**
 * Pixel-calibrated walls, 3 glass windows & 2 interactive doors aligned to `tavern_battlemap.png` (120 × 90 ft)
 * Outer walls: x = 10.2 .. 88.8 ft, y = 10.2 .. 61.2 ft
 * Back Study (Northeast): x = 60.2 .. 88.8 ft, y = 10.2 .. 33.4 ft
 */
const TAVERN_WALLS = Object.freeze([
  // --- North Wall (x: 10.2 .. 88.8, y: 10.2) ---
  Object.freeze({ id: 'w-tav-north-main', x1: 10.2, y1: 10.2, x2: 60.2, y2: 10.2, type: 'wall', label: 'North Wall (Main Hall)' }),
  Object.freeze({ id: 'w-tav-north-office', x1: 60.2, y1: 10.2, x2: 88.8, y2: 10.2, type: 'wall', label: 'North Wall (Back Study)' }),

  // --- West Wall (x: 10.2, y: 10.2 .. 61.2) ---
  Object.freeze({ id: 'w-tav-west', x1: 10.2, y1: 10.2, x2: 10.2, y2: 61.2, type: 'wall', label: 'West Wall (Hearth Side)' }),

  // --- South Wall (x: 10.2 .. 88.8, y: 61.2) — 2 glass windows + Main Entrance Door ---
  Object.freeze({ id: 'w-tav-south-1', x1: 10.2, y1: 61.2, x2: 21.8, y2: 61.2, type: 'wall', label: 'South Wall West' }),
  Object.freeze({ id: 'win-tav-south-west', x1: 21.8, y1: 61.2, x2: 30.8, y2: 61.2, type: 'window', label: 'South Window West (Courtyard View)' }),
  Object.freeze({ id: 'w-tav-south-2', x1: 30.8, y1: 61.2, x2: 44.6, y2: 61.2, type: 'wall', label: 'South Wall Center-West' }),
  Object.freeze({ id: 'door-tav-entrance', x1: 44.6, y1: 61.2, x2: 54.0, y2: 61.2, type: 'door', open: false, locked: false, label: 'Main Entrance Door' }),
  Object.freeze({ id: 'w-tav-south-3', x1: 54.0, y1: 61.2, x2: 67.8, y2: 61.2, type: 'wall', label: 'South Wall Center-East' }),
  Object.freeze({ id: 'win-tav-south-east', x1: 67.8, y1: 61.2, x2: 76.8, y2: 61.2, type: 'window', label: 'South Window East (Courtyard View)' }),
  Object.freeze({ id: 'w-tav-south-4', x1: 76.8, y1: 61.2, x2: 88.8, y2: 61.2, type: 'wall', label: 'South Wall East' }),

  // --- East Wall (x: 88.8, y: 10.2 .. 61.2) — East Window in Back Study (y: 18.0 .. 26.8) ---
  Object.freeze({ id: 'w-tav-east-north', x1: 88.8, y1: 10.2, x2: 88.8, y2: 18.0, type: 'wall', label: 'East Wall North' }),
  Object.freeze({ id: 'win-tav-east', x1: 88.8, y1: 18.0, x2: 88.8, y2: 26.8, type: 'window', label: 'East Window (East Path & Yard)' }),
  Object.freeze({ id: 'w-tav-east-south', x1: 88.8, y1: 26.8, x2: 88.8, y2: 61.2, type: 'wall', label: 'East Wall South' }),

  // --- Interior Partition + Back Study Door (x: 60.2 .. 88.8, y: 10.2 .. 33.4) ---
  Object.freeze({ id: 'w-office-west-north', x1: 60.2, y1: 10.2, x2: 60.2, y2: 18.6, type: 'wall', label: 'Back Study Partition North' }),
  Object.freeze({ id: 'door-tav-office', x1: 60.2, y1: 18.6, x2: 60.2, y2: 26.2, type: 'door', open: false, locked: false, label: 'Back Study Door' }),
  Object.freeze({ id: 'w-office-west-south', x1: 60.2, y1: 26.2, x2: 60.2, y2: 33.4, type: 'wall', label: 'Back Study Partition South' }),
  Object.freeze({ id: 'w-office-south', x1: 60.2, y1: 33.4, x2: 88.8, y2: 33.4, type: 'wall', label: 'Back Study South Wall' }),
]);

/**
 * Pixel-calibrated movement obstacles: block movement, NOT line of sight.
 */
export const TAVERN_OBSTACLES = Object.freeze([
  // L-shaped bar counter & keg rack along the north wall
  Object.freeze({
    id: 'obs-bar-front',
    label: 'Bar Counter',
    kind: 'furniture',
    category: 'counter',
    shape: 'rect',
    x: 11.5,
    y: 24.5,
    w: 33.0,
    h: 4.3,
    width: 33.0,
    height: 4.3,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'rect', x: 11.5, y: 24.5, w: 33.0, h: 4.3 }),
  }),
  Object.freeze({
    id: 'obs-bar-side',
    label: 'Bar Counter Side',
    kind: 'furniture',
    category: 'counter',
    shape: 'rect',
    x: 40.5,
    y: 17.0,
    w: 4.3,
    h: 11.8,
    width: 4.3,
    height: 11.8,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'rect', x: 40.5, y: 17.0, w: 4.3, h: 11.8 }),
  }),
  Object.freeze({
    id: 'obs-bar-kegs',
    label: 'Keg Rack & Bottle Shelf',
    kind: 'furniture',
    category: 'prop',
    shape: 'rect',
    x: 11.5,
    y: 11.2,
    w: 29.0,
    h: 5.5,
    width: 29.0,
    height: 5.5,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'rect', x: 11.5, y: 11.2, w: 29.0, h: 5.5 }),
  }),
  // Stone hearth on west wall & SW supply crates
  Object.freeze({
    id: 'obs-hearth-fireplace',
    label: 'Stone Fireplace & Hearth',
    kind: 'fireplace',
    category: 'hearth',
    shape: 'rect',
    x: 10.5,
    y: 36.2,
    w: 9.5,
    h: 14.8,
    width: 9.5,
    height: 14.8,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'rect', x: 10.5, y: 36.2, w: 9.5, h: 14.8 }),
  }),
  Object.freeze({
    id: 'obs-crates-sw',
    label: 'Supply Crates',
    kind: 'furniture',
    category: 'prop',
    shape: 'rect',
    x: 11.5,
    y: 52.0,
    w: 6.2,
    h: 6.8,
    width: 6.2,
    height: 6.8,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'rect', x: 11.5, y: 52.0, w: 6.2, h: 6.8 }),
  }),
  // 4 round oak tables in the Main Hall (exact map positions)
  Object.freeze({
    id: 'obs-table-sw',
    label: 'Southwest Oak Table',
    kind: 'table',
    category: 'table',
    shape: 'circle',
    x: 29.2,
    y: 50.8,
    r: 4.4,
    radiusFt: 4.4,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'circle', x: 29.2, y: 50.8, r: 4.4 }),
  }),
  Object.freeze({
    id: 'obs-table-cw',
    label: 'Center-West Oak Table',
    kind: 'table',
    category: 'table',
    shape: 'circle',
    x: 40.6,
    y: 41.6,
    r: 4.4,
    radiusFt: 4.4,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'circle', x: 40.6, y: 41.6, r: 4.4 }),
  }),
  Object.freeze({
    id: 'obs-table-ce',
    label: 'Center-East Oak Table',
    kind: 'table',
    category: 'table',
    shape: 'circle',
    x: 60.6,
    y: 41.6,
    r: 4.4,
    radiusFt: 4.4,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'circle', x: 60.6, y: 41.6, r: 4.4 }),
  }),
  Object.freeze({
    id: 'obs-table-se',
    label: 'Southeast Oak Table',
    kind: 'table',
    category: 'table',
    shape: 'circle',
    x: 73.2,
    y: 51.2,
    r: 4.4,
    radiusFt: 4.4,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'circle', x: 73.2, y: 51.2, r: 4.4 }),
  }),
  // Back Study writing desk & iron chest
  Object.freeze({
    id: 'obs-study-desk',
    label: 'Writing Desk',
    kind: 'furniture',
    category: 'prop',
    shape: 'rect',
    x: 70.5,
    y: 15.0,
    w: 9.8,
    h: 5.4,
    width: 9.8,
    height: 5.4,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'rect', x: 70.5, y: 15.0, w: 9.8, h: 5.4 }),
  }),
  Object.freeze({
    id: 'obs-study-chest',
    label: 'Iron Chest',
    kind: 'furniture',
    category: 'prop',
    shape: 'rect',
    x: 79.5,
    y: 28.0,
    w: 6.8,
    h: 4.2,
    width: 6.8,
    height: 4.2,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'rect', x: 79.5, y: 28.0, w: 6.8, h: 4.2 }),
  }),
  // Exterior courtyard trees & boulder
  Object.freeze({
    id: 'obs-tree-ne',
    label: 'Northeast Pine',
    kind: 'tree',
    category: 'tree',
    shape: 'circle',
    x: 107.0,
    y: 7.5,
    r: 10.0,
    radiusFt: 10.0,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'circle', x: 107.0, y: 7.5, r: 10.0 }),
  }),
  Object.freeze({
    id: 'obs-rock-east',
    label: 'East Courtyard Boulder',
    kind: 'rock',
    category: 'rock',
    shape: 'circle',
    x: 114.5,
    y: 25.5,
    r: 5.2,
    radiusFt: 5.2,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'circle', x: 114.5, y: 25.5, r: 5.2 }),
  }),
  Object.freeze({
    id: 'obs-tree-east',
    label: 'East Path Pine',
    kind: 'tree',
    category: 'tree',
    shape: 'circle',
    x: 114.0,
    y: 41.0,
    r: 8.2,
    radiusFt: 8.2,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'circle', x: 114.0, y: 41.0, r: 8.2 }),
  }),
  Object.freeze({
    id: 'obs-tree-se',
    label: 'Southeast Pine',
    kind: 'tree',
    category: 'tree',
    shape: 'circle',
    x: 113.5,
    y: 82.0,
    r: 10.5,
    radiusFt: 10.5,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'circle', x: 113.5, y: 82.0, r: 10.5 }),
  }),
  Object.freeze({
    id: 'obs-tree-sw',
    label: 'Southwest Pine',
    kind: 'tree',
    category: 'tree',
    shape: 'circle',
    x: 8.0,
    y: 82.0,
    r: 11.0,
    radiusFt: 11.0,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'circle', x: 8.0, y: 82.0, r: 11.0 }),
  }),
  Object.freeze({
    id: 'obs-tree-south-e',
    label: 'South Edge Pine East',
    kind: 'tree',
    category: 'tree',
    shape: 'circle',
    x: 84.0,
    y: 84.5,
    r: 8.5,
    radiusFt: 8.5,
    sittable: false,
    blocksMovement: true,
    blocksSight: false,
    collisionBox: Object.freeze({ shape: 'circle', x: 84.0, y: 84.5, r: 8.5 }),
  }),
]);

function makeCircleSeat(id, label, x, y, r, seatFacingRad, category = 'chair') {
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

/**
 * Pixel-calibrated sittable seats aligned to `tavern_battlemap.png` (120 × 90 ft):
 * 6 Bar Stools, 13 Main Hall Table Chairs, 2 Study Desk Chairs, and 1 Oak Hall Bench.
 * Non-blocking and transparent so characters can walk up to and sit on them smoothly.
 */
export const TAVERN_SEATS = Object.freeze([
  // 6 Bar Stools
  makeCircleSeat('seat-stool-1', 'Bar Stool #1', 20.6, 30.8, 1.75, -1.57, 'chair'),
  makeCircleSeat('seat-stool-2', 'Bar Stool #2', 26.8, 30.8, 1.75, -1.57, 'chair'),
  makeCircleSeat('seat-stool-3', 'Bar Stool #3', 33.1, 30.8, 1.75, -1.57, 'chair'),
  makeCircleSeat('seat-stool-4', 'Bar Stool #4', 39.2, 30.8, 1.75, -1.57, 'chair'),
  makeCircleSeat('seat-stool-5', 'Side Bar Stool North', 46.8, 20.0, 1.75, 3.14, 'chair'),
  makeCircleSeat('seat-stool-6', 'Side Bar Stool South', 46.8, 26.2, 1.75, 3.14, 'chair'),

  // 13 Tavern Table Chairs — SW Table (29.2, 50.8)
  makeCircleSeat('seat-sw-1', 'SW Table Chair North', 27.4, 45.2, 1.85, 1.25, 'chair'),
  makeCircleSeat('seat-sw-2', 'SW Table Chair West', 24.8, 54.4, 1.85, -0.68, 'chair'),
  makeCircleSeat('seat-sw-3', 'SW Table Chair East', 33.1, 55.6, 1.85, -2.25, 'chair'),

  // CW Table (40.6, 41.6)
  makeCircleSeat('seat-cw-1', 'Center-West Chair West', 34.9, 40.6, 1.85, 0.17, 'chair'),
  makeCircleSeat('seat-cw-2', 'Center-West Chair North', 43.8, 36.8, 1.85, 2.15, 'chair'),
  makeCircleSeat('seat-cw-3', 'Center-West Chair South', 44.0, 46.2, 1.85, -2.20, 'chair'),

  // CE Table (60.6, 41.6)
  makeCircleSeat('seat-ce-1', 'Center-East Chair NW', 56.0, 37.8, 1.85, 0.69, 'chair'),
  makeCircleSeat('seat-ce-2', 'Center-East Chair SW', 56.4, 45.6, 1.85, -0.76, 'chair'),
  makeCircleSeat('seat-ce-3', 'Center-East Chair East', 66.2, 41.8, 1.85, 3.10, 'chair'),

  // SE Table (73.2, 51.2)
  makeCircleSeat('seat-se-1', 'SE Table Chair NW', 68.7, 47.8, 1.85, 0.65, 'chair'),
  makeCircleSeat('seat-se-2', 'SE Table Chair NE', 77.0, 47.2, 1.85, 2.33, 'chair'),
  makeCircleSeat('seat-se-3', 'SE Table Chair SW', 68.5, 54.8, 1.85, -0.65, 'chair'),
  makeCircleSeat('seat-se-4', 'SE Table Chair SE', 78.1, 54.8, 1.85, -2.50, 'chair'),

  // 2 Study Desk Chairs
  makeCircleSeat('seat-study-n', 'Study Desk Chair North', 75.3, 13.8, 1.85, 1.57, 'chair'),
  makeCircleSeat('seat-study-s', 'Study Desk Chair South', 75.5, 22.0, 1.85, -1.57, 'chair'),

  // 1 Oak Hall Bench
  Object.freeze({
    id: 'seat-hall-bench',
    label: 'Oak Hall Bench',
    category: 'bench',
    shape: 'rect',
    x: 76.2,
    y: 34.4,
    w: 9.6,
    h: 3.6,
    width: 9.6,
    height: 3.6,
    seatPos: Object.freeze({ x: 81.0, y: 36.2 }),
    seatFacingRad: 1.57,
    blocksMovement: false,
    blocksSight: false,
    sittable: true,
    collisionBox: Object.freeze({ shape: 'rect', x: 76.2, y: 34.4, w: 9.6, h: 3.6 }),
  }),
]);

const TAVERN_INTERACTABLES = Object.freeze(
  TAVERN_SEATS.map((seat) =>
    Object.freeze({
      ...seat,
      kind: 'seat',
      interactive: true,
    })
  )
);

/**
 * Dynamic light sources (Hearth, Bar Lantern, Main Hall Chandelier, Back Study, Courtyard)
 */
const TAVERN_LIGHTS = Object.freeze([
  Object.freeze({ id: 'l-tav-fireplace', label: 'Hearth Fire', x: 15.5, y: 43.5, brightFt: 24, dimFt: 42, color: '#ff8a34', intensity: 0.95, flicker: true }),
  Object.freeze({ id: 'l-tav-bar-lantern', label: 'Bar Lantern', x: 51.2, y: 13.5, brightFt: 20, dimFt: 36, color: '#ffbe55', intensity: 0.85, flicker: true }),
  Object.freeze({ id: 'l-tav-chandelier', label: 'Main Hall Chandelier', x: 50.0, y: 46.0, brightFt: 28, dimFt: 48, color: '#ffd27d', intensity: 0.88, flicker: false }),
  Object.freeze({ id: 'l-tav-study', label: 'Study Lamp', x: 75.5, y: 22.0, brightFt: 18, dimFt: 32, color: '#ffbd59', intensity: 0.82, flicker: true }),
  Object.freeze({ id: 'l-tav-south-gate', label: 'Courtyard Moonlight', x: 49.5, y: 74.0, brightFt: 20, dimFt: 45, color: '#93c5fd', intensity: 0.65, flicker: false }),
]);

/**
 * Initial Tavern tokens with unified dispositions (npc | hostile | peaceful)
 */
export const TAVERN_INITIAL_TOKENS = Object.freeze([
  Object.freeze({
    id: 'npc-wirt',
    name: 'Bram the Innkeeper',
    title: 'Innkeeper & Quest Giver',
    disposition: 'npc',
    role: 'quest',
    kind: 'npc',
    icon: '💬',
    portrait: './assets/tokens/npc_innkeeper.png',
    avatar: './assets/tokens/npc_innkeeper.png',
    image: './assets/tokens/npc_innkeeper.png',
    x: 26.0,
    y: 20.5,
    size: 'medium',
    radiusFt: 2.5,
    color: TOKEN_DISPOSITIONS.npc.color,
    hp: 24,
    maxHp: 24,
    ac: 15,
    level: 2,
    greeting: 'Welcome to the Wayfarer Tavern! Warm yourself by the hearth — and watch the south windows, marauders prowl the yard tonight.',
  }),
  Object.freeze({
    id: 'npc-haendlerin',
    name: 'Lyra the Merchant',
    title: 'Traveling Merchant (Settlement L4)',
    disposition: 'npc',
    role: 'merchant',
    kind: 'npc',
    settlementLevel: 4,
    icon: '⚖️',
    portrait: './assets/tokens/npc_merchant.png',
    avatar: './assets/tokens/npc_merchant.png',
    image: './assets/tokens/npc_merchant.png',
    x: 68.5,
    y: 41.5,
    size: 'medium',
    radiusFt: 2.5,
    color: TOKEN_DISPOSITIONS.npc.color,
    hp: 22,
    maxHp: 22,
    ac: 15,
    level: 4,
    greeting: 'Potions, weapon runes, and road rations at fair ORC market rates — click Trade whenever you need supplies.',
  }),
  Object.freeze({
    id: 'peaceful-cat',
    name: 'Minka',
    title: 'Peaceful Tavern Cat',
    disposition: 'peaceful',
    role: 'peaceful',
    kind: 'peaceful',
    icon: '🌿',
    portrait: './assets/tokens/peaceful_cat.png',
    avatar: './assets/tokens/peaceful_cat.png',
    image: './assets/tokens/peaceful_cat.png',
    x: 22.8,
    y: 43.2,
    size: 'tiny',
    radiusFt: 1.5,
    color: TOKEN_DISPOSITIONS.peaceful.color,
    hp: 6,
    maxHp: 6,
    ac: 14,
    level: -1,
    greeting: 'Meow~ *purrs warmly beside the crackling hearth*',
  }),
  Object.freeze({
    id: 'hostile-goblin',
    name: 'Goblin Marauder',
    title: 'Scout outside South Window',
    disposition: 'hostile',
    role: 'enemy',
    kind: 'monster',
    team: 'enemy',
    creatureId: 'goblin-warrior',
    icon: '⚔️',
    portrait: './assets/tokens/monster_goblin.png',
    avatar: './assets/tokens/monster_goblin.png',
    image: './assets/tokens/monster_goblin.png',
    // Outside SW window (x: 21.8..30.8, y: 61.2) — visible depending on viewing angle
    x: 26.5,
    y: 72.5,
    size: 'small',
    radiusFt: 2.5,
    color: TOKEN_DISPOSITIONS.hostile.color,
    hp: 6,
    maxHp: 6,
    ac: 16,
    level: -1,
  }),
  Object.freeze({
    id: 'hostile-orc',
    name: 'Orc Raider',
    title: 'Highwayman on East Path',
    disposition: 'hostile',
    role: 'enemy',
    kind: 'monster',
    team: 'enemy',
    creatureId: 'orc-brute',
    icon: '⚔️',
    portrait: './assets/tokens/monster_orc_raider.png',
    avatar: './assets/tokens/monster_orc_raider.png',
    image: './assets/tokens/monster_orc_raider.png',
    // Outside East window (x: 88.8, y: 18.0..26.8)
    x: 98.5,
    y: 22.5,
    size: 'medium',
    radiusFt: 2.5,
    color: TOKEN_DISPOSITIONS.hostile.color,
    hp: 15,
    maxHp: 15,
    ac: 15,
    level: 0,
  }),
  Object.freeze({
    id: 'hostile-skeleton',
    name: 'Crypt Skeleton',
    title: 'Lurking inside the Back Study',
    disposition: 'hostile',
    role: 'enemy',
    kind: 'monster',
    team: 'enemy',
    creatureId: 'skeleton-guard',
    icon: '⚔️',
    portrait: './assets/tokens/monster_skeleton.png',
    avatar: './assets/tokens/monster_skeleton.png',
    image: './assets/tokens/monster_skeleton.png',
    // Fully concealed behind the closed Back Study door
    x: 74.5,
    y: 23.5,
    size: 'medium',
    radiusFt: 2.5,
    color: TOKEN_DISPOSITIONS.hostile.color,
    hp: 4,
    maxHp: 4,
    ac: 16,
    level: -1,
  }),
]);

/**
 * Primary Starting Tavern Battle Map ("The Wayfarer Tavern & Moonlit Courtyard", 120 × 90 ft, Gridless)
 */
export const TAVERN_BATTLE_MAP = Object.freeze({
  id: TAVERN_MAP_ID,
  name: 'The Wayfarer Tavern & Moonlit Courtyard',
  de: 'The Wayfarer Tavern',
  theme: 'tavern',
  widthFt: 120,
  heightFt: 90,
  chunkCoords: Object.freeze({ cx: 0, cy: 0 }),
  chunkSizeFt: Object.freeze({ widthFt: 120, heightFt: 90 }),
  gridless: true,
  units: 'ft',
  ambientLight: 'dark',
  fogOfWar: true,
  dynamicVision: true,
  visionRangeFt: 72,
  settlementLevel: 4,
  isTradeHub: true,
  isStartMap: true,
  backgroundImage: './assets/maps/tavern_battlemap.png',
  imageUrl: './assets/maps/tavern_battlemap.png',
  backgroundColor: '#0c110f',
  safeSpawn: Object.freeze({ x: 49.5, y: 51.5 }),
  description:
    'Woodland border tavern (120 × 90 ft, Gridless) with 3 glass windows, 2 interactive doors, 22 sittable chairs & stools, pixel-calibrated furniture & courtyard boundaries, and standard Fog of War.',
  rooms: Object.freeze([
    Object.freeze({ id: 'room-main-hall', label: 'Main Hall', x: 10.2, y: 10.2, w: 78.6, h: 51.0 }),
    Object.freeze({ id: 'room-back-office', label: 'Back Study', x: 60.2, y: 10.2, w: 28.6, h: 23.2 }),
    Object.freeze({ id: 'room-south-yard', label: 'Moonlit South Courtyard', x: 0, y: 61.2, w: 120, h: 28.8 }),
    Object.freeze({ id: 'room-east-path', label: 'East Woodland Path', x: 88.8, y: 0, w: 31.2, h: 90 }),
  ]),
  walls: TAVERN_WALLS,
  obstacles: TAVERN_OBSTACLES,
  seats: TAVERN_SEATS,
  interactables: TAVERN_INTERACTABLES,
  lights: TAVERN_LIGHTS,
  terrainZones: Object.freeze([]),
  npcs: TAVERN_INITIAL_TOKENS,
  pins: Object.freeze([]),
});

/** Creates a mutable deep copy of the Tavern Battle Map (e.g., for live door state). */
export function createTavernBattleMap() {
  return structuredClone(TAVERN_BATTLE_MAP);
}

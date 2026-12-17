/**
 * VTTMMORPG // Seed-Based Scalable World Globe Generator
 * Generates deterministic scalable worlds (compact -> titan), 12 PF2e biomes,
 * named settlements with Settlement Level 1-20, trade roads, and 5 Battle Map Anchors.
 */

import { canonicalizeSeed, createSeededRng, fbm3D, latLonToUnitXYZ } from './seed-prng.js';

export const WORLD_SCALE_PRESETS = Object.freeze({
  compact:  { id: 'compact',  label: 'Compact (400 mi)',  radiusMiles: 120,  settlementCount: 14, widthUnits: 2000, heightUnits: 1000 },
  standard: { id: 'standard', label: 'Standard (1200 mi)', radiusMiles: 400,  settlementCount: 24, widthUnits: 4000, heightUnits: 2000 },
  epic:     { id: 'epic',     label: 'Epic (2400 mi)',    radiusMiles: 800,  settlementCount: 40, widthUnits: 8000, heightUnits: 4000 },
  titan:    { id: 'titan',    label: 'Titan (4000 mi)',   radiusMiles: 1400, settlementCount: 64, widthUnits: 16000, heightUnits: 8000 },
});

export const BIOMES = Object.freeze({
  deep_ocean:       { id: 'deep_ocean',       name: 'Deep Ocean',       de: 'Deep Ocean',       color: '#0c2340', land: false, priceFactor: 1.0 },
  coast:            { id: 'coast',            name: 'Coastal Shallows', de: 'Coastal Shallows', color: '#194a7a', land: false, priceFactor: 1.0 },
  tundra:           { id: 'tundra',           name: 'Frozen Tundra',    de: 'Frozen Tundra',    color: '#b8c8d8', land: true,  priceFactor: 1.12 },
  taiga:            { id: 'taiga',            name: 'Boreal Taiga',     de: 'Boreal Taiga',     color: '#2e5947', land: true,  priceFactor: 1.04 },
  temperate_forest: { id: 'temperate_forest', name: 'Temperate Forest', de: 'Temperate Forest', color: '#346b3b', land: true,  priceFactor: 0.98 },
  plains:           { id: 'plains',           name: 'Emerald Plains',   de: 'Emerald Plains',   color: '#5a8f49', land: true,  priceFactor: 0.95 },
  savanna:          { id: 'savanna',          name: 'Golden Savanna',   de: 'Golden Savanna',   color: '#b89f4e', land: true,  priceFactor: 1.0 },
  desert:           { id: 'desert',           name: 'Sunbaked Desert',  de: 'Sunbaked Desert',  color: '#d4b475', land: true,  priceFactor: 1.10 },
  jungle:           { id: 'jungle',           name: 'Verdant Jungle',   de: 'Verdant Jungle',   color: '#1e6e36', land: true,  priceFactor: 1.06 },
  swamp:            { id: 'swamp',            name: 'Mire Swamp',       de: 'Mire Swamp',       color: '#3f5941', land: true,  priceFactor: 1.08 },
  alpine_peaks:     { id: 'alpine_peaks',     name: 'Alpine Peaks',     de: 'Alpine Peaks',     color: '#8f96a3', land: true,  priceFactor: 1.14 },
  volcanic_wastes:  { id: 'volcanic_wastes',  name: 'Volcanic Wastes',  de: 'Volcanic Wastes',  color: '#5c332c', land: true,  priceFactor: 1.15 },
});

const NAME_PREFIXES = ['Oak', 'Iron', 'Raven', 'Storm', 'Gold', 'Silver', 'High', 'Deep', 'Sun', 'Frost', 'Ashen', 'Dawn', 'Shadow', 'Amber', 'Crown', 'Thorn', 'Karasu', 'Aether'];
const NAME_SUFFIXES = ['haven', 'spire', 'hold', 'watch', 'ford', 'crest', 'vale', 'reach', 'gate', 'bay', 'keep', 'moor', 'march', 'fall', 'port', 'wick'];

export function classifyBiome(elevation, moisture, temperature) {
  if (elevation < -0.14) return BIOMES.deep_ocean;
  if (elevation < 0.0) return BIOMES.coast;
  if (elevation > 0.56) return moisture < -0.15 && temperature > 0.25 ? BIOMES.volcanic_wastes : BIOMES.alpine_peaks;
  if (temperature < -0.35) return BIOMES.tundra;
  if (temperature < -0.05) return moisture > 0.05 ? BIOMES.taiga : BIOMES.tundra;
  if (temperature > 0.35) {
    if (moisture < -0.15) return BIOMES.desert;
    if (moisture < 0.15) return BIOMES.savanna;
    return BIOMES.jungle;
  }
  if (moisture > 0.32 && elevation < 0.14) return BIOMES.swamp;
  if (moisture > 0.05) return BIOMES.temperate_forest;
  return BIOMES.plains;
}

/** Samples biome, elevation, moisture & temperature at normalized UV (u in [0..1], v in [0..1]) */
export function sampleWorldAtUV(u, v, seed = 20261217) {
  const s = canonicalizeSeed(seed);
  const lon = (u - 0.5) * Math.PI * 2;
  const lat = (0.5 - v) * Math.PI;
  const p = latLonToUnitXYZ(lat, lon);

  const continent = fbm3D(p.x * 1.85, p.y * 1.85, p.z * 1.85, s, 4, 0.52, 2.05);
  const detail = fbm3D(p.x * 5.2, p.y * 5.2, p.z * 5.2, s + 777, 3, 0.45, 2.1) * 0.28;
  const elevation = continent + detail + 0.06;

  const moisture = fbm3D(p.x * 2.4 + 4.1, p.y * 2.4, p.z * 2.4 - 2.7, s + 3331, 3, 0.5, 2.0);
  const latTemp = Math.cos(lat * 1.15) * 1.1 - 0.35;
  const tempNoise = fbm3D(p.x * 2.0 - 3.3, p.y * 2.0, p.z * 2.0 + 1.9, s + 9901, 2, 0.5, 2.0) * 0.25;
  const temperature = latTemp + tempNoise - Math.max(0, elevation) * 0.45;

  const biome = classifyBiome(elevation, moisture, temperature);
  return { u, v, elevation, moisture, temperature, biome };
}

/**
 * Generates full deterministic world metadata: Settlements, Trade Routes,
 * 5 anchored Battle Maps, and deterministic checksum!
 */
export function generateWorld(seed = 20261217, scaleId = 'standard', customWorldPack = null) {
  const s = canonicalizeSeed(seed);
  const preset = WORLD_SCALE_PRESETS[scaleId] || WORLD_SCALE_PRESETS.standard;
  const rng = createSeededRng(s);

  // If a Custom WorldPack is active, honor its metadata & POIs directly!
  if (customWorldPack && customWorldPack.mode === 'custom-image') {
    return {
      mode: 'custom-image',
      packId: customWorldPack.id || 'custom-pack',
      name: customWorldPack.name || 'Custom Campaign World',
      author: customWorldPack.author || 'Campaign GM',
      seed: s,
      scale: scaleId,
      preset,
      imageUrl: customWorldPack.imageUrl || null,
      imageDataUrl: customWorldPack.imageDataUrl || null,
      milesWidth: customWorldPack.milesWidth || 1200,
      settlements: customWorldPack.settlements || [],
      battleMapAnchors: customWorldPack.battleMapAnchors || [],
      roads: customWorldPack.roads || [],
      pins: customWorldPack.pins || [],
      checksum: `custom-${customWorldPack.id || s}`,
    };
  }

  // Find valid land points deterministically for Settlements
  const landCandidates = [];
  for (let tries = 0; tries < 900 && landCandidates.length < preset.settlementCount + 12; tries++) {
    const u = rng.range(0.08, 0.92);
    const v = rng.range(0.18, 0.82);
    const sample = sampleWorldAtUV(u, v, s);
    if (!sample.biome.land || sample.elevation > 0.52) continue;
    const tooClose = landCandidates.some((c) => Math.hypot(c.u - u, c.v - v) < 0.065);
    if (!tooClose) landCandidates.push(sample);
  }

  // Fallback if extreme ocean seed
  while (landCandidates.length < 6) {
    const u = 0.25 + landCandidates.length * 0.1;
    const v = 0.45 + ((landCandidates.length % 2) ? 0.08 : -0.08);
    landCandidates.push({ u, v, elevation: 0.2, biome: BIOMES.plains });
  }

  // World Map V2 1:1 Continent Regions (exact UV mapping on client/assets/maps/world_globe_albedo.png)
  // Primary active Battle Map is the Wayfarer Tavern at the emerald forest foothills of the Eastern Continent (0.742, 0.365).
  // Additional regions remain cleanly prepared for future Battle Maps.
  const v2Regions = [
    { id: 'region-east-forest', name: 'Silvercrest Woodlands', u: 0.742, v: 0.365, continent: 'Valdoria (Eastern Continent)' },
    { id: 'region-north-crater', name: 'Frostcrater Basin', u: 0.560, v: 0.215, continent: 'Northern Reaches' },
    { id: 'region-maelstrom', name: 'Maelstrom Isles', u: 0.425, v: 0.515, continent: 'Central Sea' },
    { id: 'region-west-volcano', name: 'Ashen Caldera', u: 0.145, v: 0.540, continent: 'Ashen Coast (Western Continent)' },
    { id: 'region-south-dunes', name: 'Sundune Expanse', u: 0.625, v: 0.745, continent: 'Southern Continent' },
  ];

  // Active Battle Map Anchors mapped 1:1 onto World Map V2 land spots!
  // Currently 1 primary playable Tavern Battle Map (`isPrimary: true`); additional battle map slots can be unlocked anytime.
  const mandatoryAnchors = [
    { id: 'tavern_unterwegs', name: 'Wayfarer Tavern', type: 'hub', settlementLevel: 4, icon: '🏮', threat: 'Starting Tavern & Moonlit Yard', u: 0.742, v: 0.365, isPrimary: true, available: true },
    { id: 'whispering_woods', name: 'Silvercrest Trail', type: 'battle', settlementLevel: 2, icon: '🌲', threat: 'Border Woodland (Expandable)', u: 0.785, v: 0.455, isPrimary: false, available: false },
    { id: 'sunken_ossuary', name: 'Frostcrater Ruins', type: 'dungeon', settlementLevel: 3, icon: '💀', threat: 'Northern Reaches (Expandable)', u: 0.560, v: 0.215, isPrimary: false, available: false },
    { id: 'grand_bazaar', name: 'Sundune Oasis', type: 'trade', settlementLevel: 8, icon: '⚖️', threat: 'Southern Continent (Expandable)', u: 0.625, v: 0.745, isPrimary: false, available: false },
    { id: 'ironspire_arena', name: 'Ashen Bastion', type: 'arena', settlementLevel: 10, icon: '⚔️', threat: 'Western Continent (Expandable)', u: 0.145, v: 0.540, isPrimary: false, available: false },
  ];

  const battleMapAnchors = mandatoryAnchors.map((m) => ({
    ...m,
    battleMapId: m.id,
    biomeId: m.isPrimary ? 'temperate_forest' : 'plains',
  }));

  const usedNames = new Set(mandatoryAnchors.map((a) => a.name));
  const settlements = [];
  for (let i = 0; i < Math.min(preset.settlementCount, landCandidates.length); i++) {
    if (i < mandatoryAnchors.length) {
      const m = mandatoryAnchors[i];
      settlements.push({
        id: m.id,
        name: m.name,
        u: m.u,
        v: m.v,
        level: m.settlementLevel,
        biomeId: m.isPrimary ? 'temperate_forest' : 'plains',
        priceFactor: 1.0,
        battleMapId: m.isPrimary ? m.id : null,
        isCapital: m.isPrimary,
      });
      continue;
    }
    const spot = landCandidates[i];
    let name = `${rng.pick(NAME_PREFIXES)}${rng.pick(NAME_SUFFIXES)}`;
    if (usedNames.has(name)) name = `${name} ${i}`;
    usedNames.add(name);
    settlements.push({
      id: `settle-${i}`,
      name,
      u: Number(spot.u.toFixed(4)),
      v: Number(spot.v.toFixed(4)),
      level: rng.int(1, i === 5 ? 16 : 12),
      biomeId: spot.biome.id,
      priceFactor: spot.biome.priceFactor,
      battleMapId: null,
      isCapital: i === 5,
    });
  }

  // Connect nearest settlements into Trade Roads
  const roads = [];
  for (let i = 0; i < settlements.length; i++) {
    const a = settlements[i];
    const nearest = settlements
      .map((b, idx) => ({ idx, b, d: Math.hypot(a.u - b.u, a.v - b.v) }))
      .filter((x) => x.idx > i && x.d < 0.24)
      .sort((x, y) => x.d - y.d)
      .slice(0, 2);
    for (const n of nearest) {
      roads.push({ fromId: a.id, toId: n.b.id, u1: a.u, v1: a.v, u2: n.b.u, v2: n.b.v });
    }
  }

  const checksum = `seed-${s}-${scaleId}-${settlements.length}-${roads.length}`;

  return {
    mode: 'world-v2-atlas',
    packId: `vttmmorpg-v2-${s}`,
    name: 'VTTMMORPG World Atlas',
    author: 'VTTMMORPG Cartography',
    seed: s,
    scale: scaleId,
    preset,
    worldTextureUrl: './assets/maps/world_globe_albedo.png',
    imageUrl: './assets/maps/world_globe_albedo.png',
    milesWidth: preset.radiusMiles * 3,
    regions: v2Regions,
    settlements,
    battleMapAnchors,
    primaryAnchorId: 'tavern_unterwegs',
    roads,
    pins: [
      { id: 'pin-tavern', title: 'Wayfarer Tavern', u: 0.742, v: 0.365, journalId: 'journal-oakhaven' },
    ],
    checksum,
  };
}

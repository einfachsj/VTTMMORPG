/**
 * VTTMMORPG // 5-Level LOD System (Globe -> Continent -> Region -> Local -> Gridless Tactical Map)
 * Handles seamless zoom transitions, hysteresis, and Battle Map portal detection.
 */

export const LOD_LEVELS = Object.freeze([
  { level: 0, id: 'globe',     name: 'LOD 0 · 3D World Globe',        minZoom: 0.10, maxZoom: 0.65, unitLabel: 'Globe (Miles)' },
  { level: 1, id: 'continent', name: 'LOD 1 · Continent Atlas',       minZoom: 0.65, maxZoom: 2.00, unitLabel: 'Continent (100 mi)' },
  { level: 2, id: 'region',    name: 'LOD 2 · Region & Trade',        minZoom: 2.00, maxZoom: 5.50, unitLabel: 'Region (25 mi)' },
  { level: 3, id: 'local',     name: 'LOD 3 · Local Terrain',         minZoom: 5.50, maxZoom: 12.0, unitLabel: 'Local (5 mi)' },
  { level: 4, id: 'battle',    name: 'LOD 4 · Gridless Tactical Map', minZoom: 12.0, maxZoom: 40.0, unitLabel: 'Tactical (Feet)' },
]);

export function resolveLodFromZoom(zoom, { lockedLod = null, inBattleMap = false } = {}) {
  if (lockedLod !== null && lockedLod !== undefined) {
    return LOD_LEVELS[Math.max(0, Math.min(4, Math.floor(lockedLod)))];
  }
  if (inBattleMap) return LOD_LEVELS[4];
  const z = Number(zoom) || 0.4;
  for (const lod of LOD_LEVELS) {
    if (z >= lod.minZoom && z < lod.maxZoom) return lod;
  }
  return z < LOD_LEVELS[0].minZoom ? LOD_LEVELS[0] : LOD_LEVELS[4];
}

/** Finds nearest Battle Map anchor within portal trigger radius when zooming deep into LOD 3 -> LOD 4 */
export function findNearestBattleMapAnchor(world, u, v, maxDistUV = 0.05) {
  if (!world?.battleMapAnchors?.length) return null;
  let best = null;
  let bestDist = maxDistUV;
  for (const anchor of world.battleMapAnchors) {
    const d = Math.hypot((anchor.u || 0) - u, (anchor.v || 0) - v);
    if (d <= bestDist) {
      bestDist = d;
      best = { ...anchor, distanceUV: d };
    }
  }
  return best;
}

export function getZoomForLod(lodLevel) {
  const presets = [0.42, 1.25, 3.4, 7.8, 16.0];
  return presets[Math.max(0, Math.min(4, Math.floor(lodLevel)))] ?? 0.42;
}

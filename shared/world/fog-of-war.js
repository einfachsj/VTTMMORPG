/**
 * unterwegs (AETHERFALL) // Dedicated Fog of War, Window-Angle Sight & Boundary Collision Engine
 *
 * 100% isomorphic ESM module (zero Node builtins, zero browser globals).
 * Operates strictly in continuous Euclidean Feet (1.0 world unit = 1.0 ft).
 *
 * Core guarantees:
 *  - Walls, closed doors, windows, furniture & pillars ALWAYS block movement.
 *  - Open doors allow both movement and sight.
 *  - Windows & low furniture (tables, bar counters) block movement, NEVER sight —
 *    yielding physically accurate oblique viewing frustums through window openings.
 *  - Sub-stepped anti-tunneling collision with smooth wall/obstacle sliding.
 *  - Razor-sharp endpoint raycasting (angle - 0.0005, angle, angle + 0.0005) to ALL
 *    wall, door & window endpoints with strict [0, 2π) angular ordering.
 *  - 3-tier Fog of War Exploration Grid (0 = Unexplored, 1 = Explored Dim, 2 = Active Visible).
 */

const TWO_PI = Math.PI * 2;
const ENDPOINT_RAY_JITTER = 0.0005;
const SEG_U_EPS = 1e-7;
const RAY_T_EPS = 1e-7;
const PUSH_EPS = 1e-4;

/**
 * Canonical tactical boundary types and their default occlusion channels.
 */
export const BOUNDARY_TYPES = Object.freeze({
  wall: Object.freeze({
    id: 'wall',
    label: 'Wall',
    de: 'Mauer',
    blocksMovement: true,
    blocksSight: true,
    blocksLight: true,
    blocksLoE: true,
  }),
  door: Object.freeze({
    id: 'door',
    label: 'Door',
    de: 'Tür',
    blocksMovement: true, // Dynamic: false when open === true
    blocksSight: true,    // Dynamic: false when open === true
    blocksLight: true,
    blocksLoE: true,
  }),
  window: Object.freeze({
    id: 'window',
    label: 'Window',
    de: 'Fenster',
    blocksMovement: true,
    blocksSight: false,
    blocksLight: false,
    blocksLoE: true,
  }),
  furniture: Object.freeze({
    id: 'furniture',
    label: 'Furniture',
    de: 'Möbel / Theke',
    blocksMovement: true,
    blocksSight: false,
    blocksLight: false,
    blocksLoE: false,
  }),
  pillar: Object.freeze({
    id: 'pillar',
    label: 'Pillar',
    de: 'Säule',
    blocksMovement: true,
    blocksSight: true,
    blocksLight: true,
    blocksLoE: true,
  }),
  hazard: Object.freeze({
    id: 'hazard',
    label: 'Hazard',
    de: 'Gefahr / Falle',
    blocksMovement: false,
    blocksSight: false,
    blocksLight: false,
    blocksLoE: false,
  }),
});

/**
 * 3-tier Fog of War cell states.
 */
export const FOG_STATE = Object.freeze({
  UNEXPLORED: 0,
  EXPLORED: 1,
  VISIBLE: 2,
});

// ============================================================================
// Internal Geometry Helpers
// ============================================================================

function normalizeAngle(rad) {
  const m = rad % TWO_PI;
  return m < 0 ? m + TWO_PI : m;
}

function isDoorOpen(seg) {
  if (!seg) return false;
  if (typeof seg.open === 'boolean') return seg.open;
  if (seg.state === 'open') return true;
  if (seg.door && seg.door.state === 'open') return true;
  return false;
}

function closestPointOnSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return { x: x1, y: y1, t: 0 };
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return { x: x1 + t * dx, y: y1 + t * dy, t };
}

/**
 * Segment AB vs Segment CD intersection with endpoint tolerance uEps on CD
 * to eliminate corner-seam light/sight leaks.
 */
function intersectSegments(ax, ay, bx, by, cx, cy, dx, dy, uEps = 0) {
  const rdx = bx - ax;
  const rdy = by - ay;
  const sdx = dx - cx;
  const sdy = dy - cy;
  const denom = rdx * sdy - rdy * sdx;
  if (Math.abs(denom) < 1e-11) return null;

  const qpx = cx - ax;
  const qpy = cy - ay;
  const t = (qpx * sdy - qpy * sdx) / denom;
  const u = (qpx * rdy - qpy * rdx) / denom;

  if (t >= 0 && t <= 1 && u >= -uEps && u <= 1 + uEps) {
    return { t, u, x: ax + t * rdx, y: ay + t * rdy };
  }
  return null;
}

/**
 * Checks if two collinear segments overlap strictly inside (0, 1) of AB.
 */
function collinearSegmentsOverlap(ax, ay, bx, by, cx, cy, dx, dy) {
  const rdx = bx - ax;
  const rdy = by - ay;
  const lenSq = rdx * rdx + rdy * rdy;
  if (lenSq < 1e-12) return false;

  // Perpendicular distance from C and D to line AB must be ~0
  const crossC = Math.abs((cx - ax) * rdy - (cy - ay) * rdx);
  const crossD = Math.abs((dx - ax) * rdy - (dy - ay) * rdx);
  const tol = 1e-6 * Math.sqrt(lenSq);
  if (crossC > tol || crossD > tol) return false;

  const tc = ((cx - ax) * rdx + (cy - ay) * rdy) / lenSq;
  const td = ((dx - ax) * rdx + (dy - ay) * rdy) / lenSq;
  const minT = Math.min(tc, td);
  const maxT = Math.max(tc, td);
  return maxT > 1e-6 && minT < 1 - 1e-6;
}

/**
 * Ray O + t * D (t >= 0, unit direction D) vs Segment AB.
 * Returns distance t or null.
 */
function raySegmentDistance(ox, oy, dx, dy, x1, y1, x2, y2, maxRangeFt) {
  const sx = x2 - x1;
  const sy = y2 - y1;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-11) return null;

  const qx = x1 - ox;
  const qy = y1 - oy;
  const t = (qx * sy - qy * sx) / denom;
  if (t < RAY_T_EPS || t > maxRangeFt) return null;

  const u = (qx * dy - qy * dx) / denom;
  if (u < -SEG_U_EPS || u > 1 + SEG_U_EPS) return null;

  return t;
}

/**
 * Analytical intersection points between a line segment and a circle (ox, oy, R).
 * Used to place crisp polygon vertices where sight-blocking walls exit the maxRangeFt radius.
 */
function segmentCircleIntersections(ox, oy, radiusFt, x1, y1, x2, y2) {
  const fx = x1 - ox;
  const fy = y1 - oy;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const a = dx * dx + dy * dy;
  if (a < 1e-12) return [];

  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - radiusFt * radiusFt;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return [];

  const sqrtDisc = Math.sqrt(disc);
  const out = [];
  const t1 = (-b - sqrtDisc) / (2 * a);
  const t2 = (-b + sqrtDisc) / (2 * a);
  if (t1 > 1e-6 && t1 < 1 - 1e-6) {
    out.push({ x: x1 + t1 * dx, y: y1 + t1 * dy });
  }
  if (disc > 1e-12 && t2 > 1e-6 && t2 < 1 - 1e-6) {
    out.push({ x: x1 + t2 * dx, y: y1 + t2 * dy });
  }
  return out;
}

/**
 * Liang-Barsky slab test: checks whether segment (x1,y1)->(x2,y2) intersects AABB.
 * Returns { tEnter, tExit } or null.
 */
function segmentIntersectsRect(x1, y1, x2, y2, minX, minY, maxX, maxY) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;

  const checks = [
    [-dx, x1 - minX],
    [dx, maxX - x1],
    [-dy, y1 - minY],
    [dy, maxY - y1],
  ];

  for (let i = 0; i < 4; i++) {
    const p = checks[i][0];
    const q = checks[i][1];
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  return { tEnter: t0, tExit: t1 };
}

/**
 * Swept segment vs circle test (returns entry parameter t in [0, 1] or null).
 */
function segmentIntersectsCircle(x1, y1, x2, y2, cx, cy, r) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const fx = x1 - cx;
  const fy = y1 - cy;
  const a = dx * dx + dy * dy;
  if (a < 1e-12) {
    return fx * fx + fy * fy <= r * r ? 0 : null;
  }
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;
  if (c <= 0) return 0;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t >= 0 && t <= 1) return t;
  return null;
}

/**
 * Even-odd point-in-polygon check in continuous Feet.
 */
export function isPointInPolygon(px, py, polygon) {
  if (!Array.isArray(polygon) || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersects = (yi > py) !== (yj > py)
      && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

// ============================================================================
// 1. Movement & Sight Blocking Predicates
// ============================================================================

/**
 * Determines whether a boundary segment blocks token movement.
 * - `wall`, `window`, `furniture`, `pillar`, and closed `door` ALWAYS block movement.
 * - Open `door` (`open: true` or `state: 'open'`) allows passage.
 * - `hazard` and `ethereal` allow passage unless explicitly marked solid/blocking.
 *
 * @param {object} seg
 * @returns {boolean}
 */
export function isSegmentBlockingMovement(seg) {
  if (!seg || typeof seg !== 'object') return false;
  const type = seg.type || 'wall';

  if (type === 'wall' || type === 'window' || type === 'furniture' || type === 'pillar') {
    return true;
  }
  if (type === 'door') {
    return !isDoorOpen(seg);
  }
  if (type === 'hazard' || type === 'ethereal') {
    return seg.blocksMovement === true || seg.blocksMove === true || seg.solid === true;
  }
  return seg.blocksMovement !== false && seg.blocksMove !== false;
}

/**
 * Determines whether a boundary segment blocks Line of Sight (LoS).
 * - `wall`, `pillar`, and closed `door` completely block sight.
 * - `window` NEVER blocks sight (creating exact physical viewing frustums through openings!).
 * - `furniture` (tables, bar counters, benches) blocks movement but NOT sight.
 * - Open `door` and `hazard` do NOT block sight.
 *
 * @param {object} seg
 * @returns {boolean}
 */
export function isSegmentBlockingSight(seg) {
  if (!seg || typeof seg !== 'object') return false;
  const type = seg.type || 'wall';

  if (type === 'wall' || type === 'pillar') {
    return true;
  }
  if (type === 'door') {
    return !isDoorOpen(seg);
  }
  if (type === 'window' || type === 'furniture') {
    return false;
  }
  if (type === 'hazard') {
    return seg.blocksSight === true;
  }
  if (type === 'ethereal') {
    return seg.blocksSight !== false;
  }
  return seg.blocksSight !== false;
}

// ============================================================================
// 2. Boundary Collision Resolution (Sub-Step Anti-Tunneling + Smooth Sliding)
// ============================================================================

function normalizeBlockingObstacle(obs, index) {
  if (!obs || typeof obs !== 'object') return null;

  if (obs.blocksMovement === false || obs.blocksMove === false || obs.passable === true || obs.walkable === true) {
    return null;
  }

  const rawType = obs.type ?? obs.kind;
  if (rawType === 'door' && isDoorOpen(obs)) return null;
  if (
    (rawType === 'hazard' || rawType === 'floor' || rawType === 'road' || rawType === 'difficult' || rawType === 'ethereal')
    && obs.blocksMovement !== true
    && obs.blocksMove !== true
    && obs.solid !== true
  ) {
    return null;
  }

  const id = obs.id || `obstacle-${index}`;
  const shape = obs.shape;

  // Polygon obstacle
  if (shape === 'polygon' && Array.isArray(obs.points) && obs.points.length >= 3) {
    const pts = obs.points.map((p) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 }));
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const edges = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (a.x < minX) minX = a.x;
      if (a.y < minY) minY = a.y;
      if (a.x > maxX) maxX = a.x;
      if (a.y > maxY) maxY = a.y;
      edges.push({ id, x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    return { kind: 'polygon', id, points: pts, edges, minX, minY, maxX, maxY };
  }

  // Circle obstacle
  const circleRadius = obs.r ?? obs.radiusFt ?? obs.radius;
  const rectW = obs.w ?? obs.widthFt ?? obs.width;
  const rectH = obs.h ?? obs.heightFt ?? obs.height;

  if (shape === 'circle' || (!shape && Number.isFinite(circleRadius) && circleRadius > 0 && !Number.isFinite(rectW))) {
    const r = Number(circleRadius);
    if (!Number.isFinite(r) || r <= 0) return null;
    const cx = Number(obs.x ?? obs.cx ?? 0);
    const cy = Number(obs.y ?? obs.cy ?? 0);
    return { kind: 'circle', id, x: cx, y: cy, r, minX: cx - r, minY: cy - r, maxX: cx + r, maxY: cy + r };
  }

  // Rect obstacle
  if (
    shape === 'rect' || shape === 'box' || shape === 'rectangle'
    || (!shape && Number.isFinite(rectW) && rectW > 0 && Number.isFinite(rectH) && rectH > 0)
  ) {
    let minX;
    let minY;
    let maxX;
    let maxY;
    if (
      Number.isFinite(obs.x1) && Number.isFinite(obs.y1)
      && Number.isFinite(obs.x2) && Number.isFinite(obs.y2)
    ) {
      minX = Math.min(obs.x1, obs.x2);
      maxX = Math.max(obs.x1, obs.x2);
      minY = Math.min(obs.y1, obs.y2);
      maxY = Math.max(obs.y1, obs.y2);
    } else {
      const w = Number(rectW);
      const h = Number(rectH);
      if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
      const ox = Number(obs.x ?? 0);
      const oy = Number(obs.y ?? 0);
      if (obs.centered === true) {
        minX = ox - w * 0.5;
        maxX = ox + w * 0.5;
        minY = oy - h * 0.5;
        maxY = oy + h * 0.5;
      } else {
        minX = ox;
        maxX = ox + w;
        minY = oy;
        maxY = oy + h;
      }
    }
    return { kind: 'rect', id, minX, minY, maxX, maxY };
  }

  // Fallback: segment passed inside obstacles array
  if (
    Number.isFinite(obs.x1) && Number.isFinite(obs.y1)
    && Number.isFinite(obs.x2) && Number.isFinite(obs.y2)
  ) {
    return {
      kind: 'segment',
      id,
      x1: obs.x1,
      y1: obs.y1,
      x2: obs.x2,
      y2: obs.y2,
      minX: Math.min(obs.x1, obs.x2),
      minY: Math.min(obs.y1, obs.y2),
      maxX: Math.max(obs.x1, obs.x2),
      maxY: Math.max(obs.y1, obs.y2),
    };
  }

  return null;
}

function normalizeBounds(bounds) {
  if (!bounds || typeof bounds !== 'object') return null;
  const minX = Number.isFinite(bounds.minX) ? bounds.minX : 0;
  const minY = Number.isFinite(bounds.minY) ? bounds.minY : 0;
  const maxX = Number.isFinite(bounds.maxX)
    ? bounds.maxX
    : (Number.isFinite(bounds.widthFt) ? minX + bounds.widthFt : (Number.isFinite(bounds.w) ? minX + bounds.w : null));
  const maxY = Number.isFinite(bounds.maxY)
    ? bounds.maxY
    : (Number.isFinite(bounds.heightFt) ? minY + bounds.heightFt : (Number.isFinite(bounds.h) ? minY + bounds.h : null));

  if (maxX === null || maxY === null || maxX <= minX || maxY <= minY) return null;
  return { minX, minY, maxX, maxY };
}

function clampToBounds(x, y, r, normBounds) {
  if (!normBounds) return { x, y, clamped: false };
  const loX = Math.min(normBounds.minX + r, (normBounds.minX + normBounds.maxX) * 0.5);
  const hiX = Math.max(normBounds.maxX - r, (normBounds.minX + normBounds.maxX) * 0.5);
  const loY = Math.min(normBounds.minY + r, (normBounds.minY + normBounds.maxY) * 0.5);
  const hiY = Math.max(normBounds.maxY - r, (normBounds.minY + normBounds.maxY) * 0.5);
  const cx = Math.max(loX, Math.min(hiX, x));
  const cy = Math.max(loY, Math.min(hiY, y));
  return { x: cx, y: cy, clamped: cx !== x || cy !== y };
}

/**
 * Computes maximum penetration depth (> 0 means overlapping a solid boundary).
 */
function computeMaxPenetration(x, y, r, segments, obstacles) {
  let maxPen = 0;

  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    const cp = closestPointOnSegment(x, y, s.x1, s.y1, s.x2, s.y2);
    const dist = Math.hypot(x - cp.x, y - cp.y);
    const pen = r - dist;
    if (pen > maxPen) maxPen = pen;
  }

  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (o.kind === 'circle') {
      const dist = Math.hypot(x - o.x, y - o.y);
      const pen = o.r + r - dist;
      if (pen > maxPen) maxPen = pen;
    } else if (o.kind === 'rect') {
      const qx = Math.max(o.minX, Math.min(o.maxX, x));
      const qy = Math.max(o.minY, Math.min(o.maxY, y));
      const dx = x - qx;
      const dy = y - qy;
      const distSq = dx * dx + dy * dy;
      if (distSq > 1e-12) {
        const pen = r - Math.sqrt(distSq);
        if (pen > maxPen) maxPen = pen;
      } else {
        const edgeDist = Math.min(x - o.minX, o.maxX - x, y - o.minY, o.maxY - y);
        const pen = r + Math.max(0, edgeDist);
        if (pen > maxPen) maxPen = pen;
      }
    } else if (o.kind === 'polygon') {
      const inside = isPointInPolygon(x, y, o.points);
      let minEdgeDist = Infinity;
      for (let e = 0; e < o.edges.length; e++) {
        const seg = o.edges[e];
        const cp = closestPointOnSegment(x, y, seg.x1, seg.y1, seg.x2, seg.y2);
        const d = Math.hypot(x - cp.x, y - cp.y);
        if (d < minEdgeDist) minEdgeDist = d;
      }
      const pen = inside ? r + minEdgeDist : r - minEdgeDist;
      if (pen > maxPen) maxPen = pen;
    }
  }

  return maxPen;
}

/**
 * Checks whether moving a point from (x1,y1) to (x2,y2) crosses any blocking segment
 * or passes through the core of any blocking obstacle.
 */
function moveCrossesAnyBarrier(x1, y1, x2, y2, segments, obstacles) {
  if (Math.hypot(x2 - x1, y2 - y1) < 1e-9) return false;

  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    const hit = intersectSegments(x1, y1, x2, y2, s.x1, s.y1, s.x2, s.y2, 1e-6);
    if (hit && hit.t > 1e-7 && hit.t < 1 - 1e-7) return true;
  }

  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (o.kind === 'rect') {
      if (segmentIntersectsRect(x1, y1, x2, y2, o.minX, o.minY, o.maxX, o.maxY)) {
        return true;
      }
    } else if (o.kind === 'circle') {
      if (segmentIntersectsCircle(x1, y1, x2, y2, o.x, o.y, o.r) !== null) {
        return true;
      }
    } else if (o.kind === 'polygon') {
      for (let e = 0; e < o.edges.length; e++) {
        const seg = o.edges[e];
        const hit = intersectSegments(x1, y1, x2, y2, seg.x1, seg.y1, seg.x2, seg.y2, 1e-6);
        if (hit && hit.t > 1e-7 && hit.t < 1 - 1e-7) return true;
      }
    }
  }

  return false;
}

/**
 * Pushes candidate circle (nx, ny, r) out of a single segment while preserving side & tangent slide.
 */
function resolveCircleAgainstSegment(prevX, prevY, nx, ny, r, seg, blockedSet) {
  let x = nx;
  let y = ny;
  let hit = false;

  // Swept crossing guard: never allow center to jump to the far side of a zero-thickness wall
  const cross = intersectSegments(prevX, prevY, x, y, seg.x1, seg.y1, seg.x2, seg.y2, 1e-6);
  if (cross && cross.t < 1) {
    hit = true;
    const sx = seg.x2 - seg.x1;
    const sy = seg.y2 - seg.y1;
    const segLen = Math.hypot(sx, sy);
    if (segLen > 1e-9) {
      // Wall normal pointing toward previous (safe) side
      let normalX = -sy / segLen;
      let normalY = sx / segLen;
      const sidePrev = (prevX - seg.x1) * normalX + (prevY - seg.y1) * normalY;
      if (sidePrev < 0) {
        normalX = -normalX;
        normalY = -normalY;
      }
      // Project desired (x, y) onto the safe side at distance r + PUSH_EPS along wall normal (smooth slide!)
      const signedDist = (x - seg.x1) * normalX + (y - seg.y1) * normalY;
      const shift = (r + PUSH_EPS) - signedDist;
      x += normalX * shift;
      y += normalY * shift;
    } else {
      x = prevX;
      y = prevY;
    }
  }

  // Circle-vs-segment closest point push-out
  const cp = closestPointOnSegment(x, y, seg.x1, seg.y1, seg.x2, seg.y2);
  const dx = x - cp.x;
  const dy = y - cp.y;
  const dist = Math.hypot(dx, dy);

  if (dist < r) {
    hit = true;
    if (dist < 1e-6) {
      // Degenerate center on segment: push along previous-side normal
      const sx = seg.x2 - seg.x1;
      const sy = seg.y2 - seg.y1;
      const segLen = Math.hypot(sx, sy);
      if (segLen > 1e-9) {
        let normalX = -sy / segLen;
        let normalY = sx / segLen;
        if ((prevX - seg.x1) * normalX + (prevY - seg.y1) * normalY < 0) {
          normalX = -normalX;
          normalY = -normalY;
        }
        x = cp.x + normalX * (r + PUSH_EPS);
        y = cp.y + normalY * (r + PUSH_EPS);
      } else {
        x = prevX;
        y = prevY;
      }
    } else {
      const push = r - dist + PUSH_EPS;
      x += (dx / dist) * push;
      y += (dy / dist) * push;
    }
  }

  if (hit && blockedSet && seg.id) blockedSet.add(seg.id);
  return { x, y, hit };
}

/**
 * Pushes candidate circle (nx, ny, r) out of a rect, circle, or polygon obstacle.
 */
function resolveCircleAgainstObstacle(prevX, prevY, nx, ny, r, obs, blockedSet) {
  let x = nx;
  let y = ny;
  let hit = false;

  if (obs.kind === 'circle') {
    const minDist = obs.r + r;
    // Swept crossing guard for very small circle obstacles
    const sweepT = segmentIntersectsCircle(prevX, prevY, x, y, obs.x, obs.y, obs.r);
    if (sweepT !== null) {
      const safeX = prevX + (x - prevX) * Math.max(0, sweepT - 0.02);
      const safeY = prevY + (y - prevY) * Math.max(0, sweepT - 0.02);
      const sdx = safeX - obs.x;
      const sdy = safeY - obs.y;
      const sd = Math.hypot(sdx, sdy);
      if (sd > 1e-6) {
        x = obs.x + (sdx / sd) * (minDist + PUSH_EPS);
        y = obs.y + (sdy / sd) * (minDist + PUSH_EPS);
      } else {
        x = prevX;
        y = prevY;
      }
      hit = true;
    }

    const dx = x - obs.x;
    const dy = y - obs.y;
    const dist = Math.hypot(dx, dy);
    if (dist < minDist) {
      hit = true;
      if (dist < 1e-6) {
        const pdx = prevX - obs.x;
        const pdy = prevY - obs.y;
        const pd = Math.hypot(pdx, pdy);
        if (pd > 1e-6) {
          x = obs.x + (pdx / pd) * (minDist + PUSH_EPS);
          y = obs.y + (pdy / pd) * (minDist + PUSH_EPS);
        } else {
          x = obs.x + minDist + PUSH_EPS;
        }
      } else {
        const push = minDist - dist + PUSH_EPS;
        x += (dx / dist) * push;
        y += (dy / dist) * push;
      }
    }
  } else if (obs.kind === 'rect') {
    // Swept crossing guard against paper-thin rect furniture
    const sweep = segmentIntersectsRect(prevX, prevY, x, y, obs.minX, obs.minY, obs.maxX, obs.maxY);
    if (sweep && sweep.tEnter > 0) {
      const hitX = prevX + (x - prevX) * sweep.tEnter;
      const hitY = prevY + (y - prevY) * sweep.tEnter;
      // Push to the face that prevX/prevY came from, keeping slide component!
      if (prevX <= obs.minX) x = Math.min(x, obs.minX - r - PUSH_EPS);
      else if (prevX >= obs.maxX) x = Math.max(x, obs.maxX + r + PUSH_EPS);
      if (prevY <= obs.minY) y = Math.min(y, obs.minY - r - PUSH_EPS);
      else if (prevY >= obs.maxY) y = Math.max(y, obs.maxY + r + PUSH_EPS);
      if (x === nx && y === ny) {
        x = hitX;
        y = hitY;
      }
      hit = true;
    }

    const qx = Math.max(obs.minX, Math.min(obs.maxX, x));
    const qy = Math.max(obs.minY, Math.min(obs.maxY, y));
    const dx = x - qx;
    const dy = y - qy;
    const distSq = dx * dx + dy * dy;

    if (distSq > 1e-12) {
      if (distSq < r * r) {
        hit = true;
        const dist = Math.sqrt(distSq);
        const push = r - dist + PUSH_EPS;
        x += (dx / dist) * push;
        y += (dy / dist) * push;
      }
    } else {
      // Center is inside or directly on the rect perimeter -> push out nearest face
      hit = true;
      const dLeft = x - obs.minX;
      const dRight = obs.maxX - x;
      const dTop = y - obs.minY;
      const dBottom = obs.maxY - y;
      const m = Math.min(dLeft, dRight, dTop, dBottom);
      if (m === dLeft) x = obs.minX - r - PUSH_EPS;
      else if (m === dRight) x = obs.maxX + r + PUSH_EPS;
      else if (m === dTop) y = obs.minY - r - PUSH_EPS;
      else y = obs.maxY + r + PUSH_EPS;
    }
  } else if (obs.kind === 'polygon') {
    for (let e = 0; e < obs.edges.length; e++) {
      const res = resolveCircleAgainstSegment(prevX, prevY, x, y, r, obs.edges[e], null);
      if (res.hit) {
        hit = true;
        x = res.x;
        y = res.y;
      }
    }
    if (isPointInPolygon(x, y, obs.points)) {
      hit = true;
      // Push to nearest edge exterior
      let bestDist = Infinity;
      let bestCp = null;
      let bestEdge = null;
      for (let e = 0; e < obs.edges.length; e++) {
        const seg = obs.edges[e];
        const cp = closestPointOnSegment(x, y, seg.x1, seg.y1, seg.x2, seg.y2);
        const d = Math.hypot(x - cp.x, y - cp.y);
        if (d < bestDist) {
          bestDist = d;
          bestCp = cp;
          bestEdge = seg;
        }
      }
      if (bestCp && bestEdge) {
        if (bestDist > 1e-6) {
          const ux = (bestCp.x - x) / bestDist;
          const uy = (bestCp.y - y) / bestDist;
          x = bestCp.x + ux * (r + PUSH_EPS);
          y = bestCp.y + uy * (r + PUSH_EPS);
        } else {
          x = prevX;
          y = prevY;
        }
      }
    }
  }

  if (hit && blockedSet && obs.id) blockedSet.add(obs.id);
  return { x, y, hit };
}

/**
 * Authoritative boundary collision solver with sub-step anti-tunneling and smooth sliding.
 * Guarantees a token can NEVER pass through walls, closed doors, windows, pillars,
 * or furniture obstacles (`rect` / `circle` / `polygon`) or leave scene bounds.
 *
 * @param {number} startX
 * @param {number} startY
 * @param {number} targetX
 * @param {number} targetY
 * @param {number} [radiusFt=2.5]
 * @param {Array<object>} [walls=[]]
 * @param {Array<object>} [obstacles=[]]
 * @param {{ widthFt?: number, heightFt?: number, minX?: number, minY?: number, maxX?: number, maxY?: number }|null} [bounds=null]
 * @param {{ wallBypass?: boolean }|boolean} [options=false]
 * @returns {{ x: number, y: number, collided: boolean, blockedBy: string[] }}
 */
export function resolveBoundaryCollision(
  startX,
  startY,
  targetX,
  targetY,
  radiusFt = 2.5,
  walls = [],
  obstacles = [],
  bounds = null,
  options = false
) {
  const sx = Number.isFinite(startX) ? startX : 0;
  const sy = Number.isFinite(startY) ? startY : 0;
  const tx = Number.isFinite(targetX) ? targetX : sx;
  const ty = Number.isFinite(targetY) ? targetY : sy;
  const r = Math.max(0.25, Number.isFinite(radiusFt) ? radiusFt : 2.5);
  const normBounds = normalizeBounds(bounds);
  const wallBypass = typeof options === 'boolean' ? options : Boolean(options && options.wallBypass);

  if (wallBypass) {
    const clamped = clampToBounds(tx, ty, r, normBounds);
    return {
      x: Math.round(clamped.x * 10000) / 10000,
      y: Math.round(clamped.y * 10000) / 10000,
      collided: clamped.clamped,
      blockedBy: clamped.clamped ? ['bounds'] : [],
    };
  }

  // Collect all movement-blocking segments & obstacles
  const blockingSegments = [];
  if (Array.isArray(walls)) {
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (!isSegmentBlockingMovement(w)) continue;
      if (!Number.isFinite(w.x1) || !Number.isFinite(w.y1) || !Number.isFinite(w.x2) || !Number.isFinite(w.y2)) {
        continue;
      }
      blockingSegments.push({
        id: w.id || `wall-${i}`,
        x1: w.x1,
        y1: w.y1,
        x2: w.x2,
        y2: w.y2,
      });
    }
  }

  const blockingObstacles = [];
  if (Array.isArray(obstacles)) {
    for (let i = 0; i < obstacles.length; i++) {
      const norm = normalizeBlockingObstacle(obstacles[i], i);
      if (!norm) continue;
      if (norm.kind === 'segment') {
        blockingSegments.push(norm);
      } else {
        blockingObstacles.push(norm);
      }
    }
  }

  const totalDx = tx - sx;
  const totalDy = ty - sy;
  const totalDist = Math.hypot(totalDx, totalDy);

  // Adaptive sub-stepping: <= 0.25 * radiusFt (max 0.4 ft) per sub-step prevents tunneling
  // through even razor-thin walls, closed doors, windows, or furniture edges.
  const stepSize = Math.max(0.15, Math.min(0.4, r * 0.25));
  const steps = totalDist < 1e-6 ? 1 : Math.max(1, Math.min(2048, Math.ceil(totalDist / stepSize)));
  const dvx = totalDx / steps;
  const dvy = totalDy / steps;

  let cx = sx;
  let cy = sy;
  let collided = false;
  const blockedSet = new Set();

  // Apply initial bounds clamp if starting outside bounds
  if (normBounds) {
    const startClamp = clampToBounds(cx, cy, r, normBounds);
    if (startClamp.clamped) {
      cx = startClamp.x;
      cy = startClamp.y;
      collided = true;
      blockedSet.add('bounds');
    }
  }

  for (let s = 0; s < steps; s++) {
    const prevX = cx;
    const prevY = cy;
    const prevPen = computeMaxPenetration(prevX, prevY, r, blockingSegments, blockingObstacles);

    let nx = prevX + dvx;
    let ny = prevY + dvy;

    // Iterative circle-vs-boundary solver (6 passes handle tight multi-wall & furniture corners)
    for (let iter = 0; iter < 6; iter++) {
      let anyHit = false;

      for (let i = 0; i < blockingSegments.length; i++) {
        const res = resolveCircleAgainstSegment(prevX, prevY, nx, ny, r, blockingSegments[i], blockedSet);
        if (res.hit) {
          nx = res.x;
          ny = res.y;
          anyHit = true;
          collided = true;
        }
      }

      for (let i = 0; i < blockingObstacles.length; i++) {
        const res = resolveCircleAgainstObstacle(prevX, prevY, nx, ny, r, blockingObstacles[i], blockedSet);
        if (res.hit) {
          nx = res.x;
          ny = res.y;
          anyHit = true;
          collided = true;
        }
      }

      if (normBounds) {
        const bc = clampToBounds(nx, ny, r, normBounds);
        if (bc.clamped) {
          nx = bc.x;
          ny = bc.y;
          anyHit = true;
          collided = true;
          blockedSet.add('bounds');
        }
      }

      if (!anyHit) break;
    }

    // Final step-integrity failsafe: reject any candidate that still penetrates a barrier
    // (e.g. squeezing into a gap narrower than 2*r) or crosses a zero-thickness wall.
    const nextPen = computeMaxPenetration(nx, ny, r, blockingSegments, blockingObstacles);
    const crossed = moveCrossesAnyBarrier(prevX, prevY, nx, ny, blockingSegments, blockingObstacles);
    if (crossed || (prevPen <= 0.01 && nextPen > 0.01) || (prevPen > 0.01 && nextPen > prevPen + 0.01)) {
      collided = true;
      nx = prevX;
      ny = prevY;
    }

    cx = nx;
    cy = ny;
  }

  return {
    x: Math.round(cx * 10000) / 10000,
    y: Math.round(cy * 10000) / 10000,
    collided,
    blockedBy: Array.from(blockedSet),
  };
}

// ============================================================================
// 3. Accurate 2D Visibility Polygon (Window-Angle Frustums & Endpoint Raycasting)
// ============================================================================

/**
 * Computes a razor-sharp 2D Visibility Polygon around (ox, oy) up to maxRangeFt.
 * Casts jittered rays (angle - 0.0005, angle, angle + 0.0005) to ALL wall, door,
 * window, and pillar endpoints (plus interior wall intersections and maxRangeFt
 * circle intersections) so open doors and glass windows produce physically exact,
 * angle-dependent viewing frustums!
 *
 * @param {number} ox
 * @param {number} oy
 * @param {number} [maxRangeFt=80]
 * @param {Array<object>} [walls=[]]
 * @param {number} [extraRaySamples=96]
 * @returns {Array<{ x: number, y: number }>}
 */
export function computeAccurateVisibilityPolygon(ox, oy, maxRangeFt = 80, walls = [], extraRaySamples = 96) {
  if (!Number.isFinite(ox) || !Number.isFinite(oy)) return [];
  const range = Number(maxRangeFt);
  if (!Number.isFinite(range) || range <= 0) return [];

  const sampleCount = Math.max(12, Math.floor(Number(extraRaySamples) || 96));
  const rawWalls = Array.isArray(walls) ? walls : [];

  // Partition segments:
  //  - sightBlockers actually terminate rays (walls, pillars, closed doors, ethereal)
  //  - endpointSources contribute architectural vertices (ALL walls, doors, windows, pillars)
  const sightBlockers = [];
  const endpointSources = [];
  const minBoxX = ox - range - 1;
  const maxBoxX = ox + range + 1;
  const minBoxY = oy - range - 1;
  const maxBoxY = oy + range + 1;

  for (let i = 0; i < rawWalls.length; i++) {
    const w = rawWalls[i];
    if (!w || !Number.isFinite(w.x1) || !Number.isFinite(w.y1) || !Number.isFinite(w.x2) || !Number.isFinite(w.y2)) {
      continue;
    }
    const segMinX = Math.min(w.x1, w.x2);
    const segMaxX = Math.max(w.x1, w.x2);
    const segMinY = Math.min(w.y1, w.y2);
    const segMaxY = Math.max(w.y1, w.y2);

    const blocksSight = isSegmentBlockingSight(w);
    const type = w.type || 'wall';
    const isArch = type === 'wall' || type === 'door' || type === 'window' || type === 'pillar' || blocksSight;

    if (isArch) {
      endpointSources.push(w);
    }

    if (blocksSight) {
      // AABB cull: segment cannot block any ray within range if its AABB doesn't overlap vision box
      if (segMaxX >= minBoxX && segMinX <= maxBoxX && segMaxY >= minBoxY && segMinY <= maxBoxY) {
        sightBlockers.push({
          x1: w.x1,
          y1: w.y1,
          x2: w.x2,
          y2: w.y2,
          minX: segMinX,
          maxX: segMaxX,
          minY: segMinY,
          maxY: segMaxY,
        });
      }
    }
  }

  const angles = [];

  // 1. Uniform circle perimeter samples strictly in [0, 2π)
  for (let i = 0; i < sampleCount; i++) {
    angles.push((i / sampleCount) * TWO_PI);
  }

  const pushEndpointTriplet = (vx, vy) => {
    const dx = vx - ox;
    const dy = vy - oy;
    if (dx * dx + dy * dy < 1e-10) return;
    const a = Math.atan2(dy, dx);
    angles.push(
      normalizeAngle(a - ENDPOINT_RAY_JITTER),
      normalizeAngle(a),
      normalizeAngle(a + ENDPOINT_RAY_JITTER)
    );
  };

  // 2. Exact endpoint rays to ALL wall, door & window endpoints (window & door frames!)
  for (let i = 0; i < endpointSources.length; i++) {
    const seg = endpointSources[i];
    pushEndpointTriplet(seg.x1, seg.y1);
    pushEndpointTriplet(seg.x2, seg.y2);
  }

  // 3. Sight-blocking wall interior intersections (T-junctions / X-crossings) & vision-circle intersections
  for (let i = 0; i < sightBlockers.length; i++) {
    const a = sightBlockers[i];

    // Points where wall enters/exits maxRangeFt circle
    const circleHits = segmentCircleIntersections(ox, oy, range, a.x1, a.y1, a.x2, a.y2);
    for (let c = 0; c < circleHits.length; c++) {
      pushEndpointTriplet(circleHits[c].x, circleHits[c].y);
    }

    // Interior wall-wall crossings
    for (let j = i + 1; j < sightBlockers.length; j++) {
      const b = sightBlockers[j];
      if (a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY) continue;
      const hit = intersectSegments(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1, b.x2, b.y2, 0);
      if (hit && hit.t > 1e-5 && hit.t < 1 - 1e-5 && hit.u > 1e-5 && hit.u < 1 - 1e-5) {
        pushEndpointTriplet(hit.x, hit.y);
      }
    }
  }

  // Sort strictly ascending in [0, 2π) and deduplicate near-identical angles
  angles.sort((a, b) => a - b);

  const polygon = [];
  let lastAngle = -1;
  for (let i = 0; i < angles.length; i++) {
    const angle = angles[i];
    if (lastAngle >= 0 && angle - lastAngle < 1e-9) continue;
    lastAngle = angle;

    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let bestDist = range;

    for (let j = 0; j < sightBlockers.length; j++) {
      const seg = sightBlockers[j];
      const t = raySegmentDistance(ox, oy, dx, dy, seg.x1, seg.y1, seg.x2, seg.y2, bestDist);
      if (t !== null && t < bestDist) {
        bestDist = t;
      }
    }

    polygon.push({
      x: ox + dx * bestDist,
      y: oy + dy * bestDist,
    });
  }

  return polygon;
}

// ============================================================================
// 4. Point Visibility & Token LoS Filtering (Anti-Cheat / Hidden Monster Culling)
// ============================================================================

/**
 * Checks whether point (targetX, targetY) is directly visible from (viewerX, viewerY)
 * within maxRangeFt, taking sight-blocking walls and closed doors into account while
 * allowing clear Line of Sight through windows, open doors, and low furniture.
 *
 * @param {number} viewerX
 * @param {number} viewerY
 * @param {number} targetX
 * @param {number} targetY
 * @param {number} [maxRangeFt=Infinity]
 * @param {Array<object>} [walls=[]]
 * @returns {boolean}
 */
export function isPointVisible(viewerX, viewerY, targetX, targetY, maxRangeFt = Infinity, walls = []) {
  if (!Number.isFinite(viewerX) || !Number.isFinite(viewerY) || !Number.isFinite(targetX) || !Number.isFinite(targetY)) {
    return false;
  }

  const range = maxRangeFt === undefined || maxRangeFt === null ? Infinity : Number(maxRangeFt);
  if (range < 0) return false;

  const dist = Math.hypot(targetX - viewerX, targetY - viewerY);
  if (dist > range + 1e-6) return false;
  if (dist < 1e-7) return true;

  if (!Array.isArray(walls) || walls.length === 0) return true;

  const rayMinX = Math.min(viewerX, targetX) - 1e-5;
  const rayMaxX = Math.max(viewerX, targetX) + 1e-5;
  const rayMinY = Math.min(viewerY, targetY) - 1e-5;
  const rayMaxY = Math.max(viewerY, targetY) + 1e-5;

  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (!isSegmentBlockingSight(w)) continue;
    if (!Number.isFinite(w.x1) || !Number.isFinite(w.y1) || !Number.isFinite(w.x2) || !Number.isFinite(w.y2)) {
      continue;
    }

    // Fast AABB reject
    if (
      Math.max(w.x1, w.x2) < rayMinX || Math.min(w.x1, w.x2) > rayMaxX
      || Math.max(w.y1, w.y2) < rayMinY || Math.min(w.y1, w.y2) > rayMaxY
    ) {
      continue;
    }

    const hit = intersectSegments(viewerX, viewerY, targetX, targetY, w.x1, w.y1, w.x2, w.y2, SEG_U_EPS);
    if (hit && hit.t > 1e-6 && hit.t < 1 - 1e-6) {
      return false;
    }

    // Collinear wall lying directly along the sight line between viewer and target
    if (collinearSegmentsOverlap(viewerX, viewerY, targetX, targetY, w.x1, w.y1, w.x2, w.y2)) {
      return false;
    }
  }

  return true;
}

/**
 * Filters tokens to only those visible to `viewer` within `maxRangeFt`.
 * Reliably hides enemy monsters/tokens behind walls, closed doors, and outside
 * oblique window viewing angles!
 *
 * @param {{ id?: string, x: number, y: number, team?: string, visionRangeFt?: number }} viewer
 * @param {Array<object>} [tokens=[]]
 * @param {Array<object>} [walls=[]]
 * @param {number} [maxRangeFt]
 * @param {{ alwaysShowAllies?: boolean, gmBypass?: boolean, useTokenRadius?: boolean }} [options={}]
 * @returns {Array<object>}
 */
export function filterVisibleTokens(viewer, tokens = [], walls = [], maxRangeFt, options = {}) {
  if (!viewer || !Number.isFinite(viewer.x) || !Number.isFinite(viewer.y) || !Array.isArray(tokens)) {
    return [];
  }

  if (options && options.gmBypass) {
    return tokens.slice();
  }

  const range = maxRangeFt !== undefined && maxRangeFt !== null
    ? Number(maxRangeFt)
    : (Number.isFinite(viewer.visionRangeFt) ? viewer.visionRangeFt : 80);

  const alwaysShowAllies = Boolean(options && options.alwaysShowAllies);
  const useTokenRadius = Boolean(options && options.useTokenRadius);
  const visible = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok || !Number.isFinite(tok.x) || !Number.isFinite(tok.y)) continue;

    // Viewer's own token is always visible
    if (viewer.id !== undefined && viewer.id !== null && tok.id === viewer.id) {
      visible.push(tok);
      continue;
    }

    // Optional shared party vision for allies
    if (alwaysShowAllies && viewer.team && tok.team === viewer.team) {
      visible.push(tok);
      continue;
    }

    if (isPointVisible(viewer.x, viewer.y, tok.x, tok.y, range, walls)) {
      visible.push(tok);
      continue;
    }

    // Optional multi-point perimeter LoS for large creatures peeking around corners
    if (useTokenRadius && Number.isFinite(tok.radiusFt) && tok.radiusFt > 0) {
      const off = tok.radiusFt * 0.65;
      if (
        isPointVisible(viewer.x, viewer.y, tok.x + off, tok.y, range, walls)
        || isPointVisible(viewer.x, viewer.y, tok.x - off, tok.y, range, walls)
        || isPointVisible(viewer.x, viewer.y, tok.x, tok.y + off, range, walls)
        || isPointVisible(viewer.x, viewer.y, tok.x, tok.y - off, range, walls)
      ) {
        visible.push(tok);
      }
    }
  }

  return visible;
}

// ============================================================================
// 5. 3-Tier Fog of War Exploration Grid (0 = Unexplored, 1 = Explored Dim, 2 = Active Visible)
// ============================================================================

/**
 * Creates a compact 3-tier Fog of War exploration grid in Feet.
 * Cell values in `grid.cells` (Uint8Array):
 *   0 = Unexplored (pitch black)
 *   1 = Explored Dim (static geometry remembered, live enemies hidden)
 *   2 = Active Visible (live line of sight)
 *
 * @param {number} widthFt
 * @param {number} heightFt
 * @param {number} [cellSizeFt=2.5]
 * @returns {{ widthFt: number, heightFt: number, cellSizeFt: number, cols: number, rows: number, cells: Uint8Array, exploredCount: number, visibleCount: number }}
 */
export function createFogExplorationGrid(widthFt, heightFt, cellSizeFt = 2.5) {
  const wFt = Math.max(1, Number(widthFt) || 140);
  const hFt = Math.max(1, Number(heightFt) || 100);
  const cSize = Math.max(0.5, Number(cellSizeFt) || 2.5);
  const cols = Math.ceil(wFt / cSize);
  const rows = Math.ceil(hFt / cSize);

  return {
    widthFt: wFt,
    heightFt: hFt,
    cellSizeFt: cSize,
    cols,
    rows,
    cells: new Uint8Array(cols * rows),
    exploredCount: 0,
    visibleCount: 0,
  };
}

/**
 * Updates the 3-tier Fog of War exploration grid for a viewer's current visibility polygon:
 *  1. Demotes previously Active Visible cells (2) -> Explored Dim (1) (unless `preserveActive: true`).
 *  2. Marks all cells inside `visibilityPolygon` (plus the viewer's own cell) -> Active Visible (2).
 *  3. Never forgets explored terrain (0 -> 2 -> 1; 1 never reverts to 0).
 *
 * Uses fast O(rows * edges + visibleCells) horizontal scanline rasterization.
 *
 * @param {object} grid
 * @param {number} viewerX
 * @param {number} viewerY
 * @param {Array<{ x: number, y: number }>} visibilityPolygon
 * @param {{ preserveActive?: boolean }} [options={}]
 * @returns {object} The updated grid
 */
export function updateFogExploration(grid, viewerX, viewerY, visibilityPolygon, options = {}) {
  if (!grid || !grid.cells || !grid.cols || !grid.rows) return grid;

  const { cols, rows, cellSizeFt, cells } = grid;
  const preserveActive = Boolean(options && options.preserveActive);

  // Step 1: Demote previously Active Visible (2) -> Explored Dim (1)
  if (!preserveActive) {
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] === FOG_STATE.VISIBLE) {
        cells[i] = FOG_STATE.EXPLORED;
      }
    }
  }

  // Step 2: Rasterize visibilityPolygon via exact scanline crossings -> Active Visible (2)
  if (Array.isArray(visibilityPolygon) && visibilityPolygon.length >= 3) {
    const n = visibilityPolygon.length;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < n; i++) {
      const py = visibilityPolygon[i].y;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }

    const minRow = Math.max(0, Math.floor(minY / cellSizeFt));
    const maxRow = Math.min(rows - 1, Math.floor(maxY / cellSizeFt));
    const intersections = [];

    for (let row = minRow; row <= maxRow; row++) {
      const cy = (row + 0.5) * cellSizeFt;
      intersections.length = 0;

      for (let i = 0, j = n - 1; i < n; j = i++) {
        const a = visibilityPolygon[i];
        const b = visibilityPolygon[j];
        if ((a.y > cy) !== (b.y > cy)) {
          const xInt = a.x + ((cy - a.y) * (b.x - a.x)) / (b.y - a.y);
          intersections.push(xInt);
        }
      }

      if (intersections.length < 2) continue;
      intersections.sort((u, v) => u - v);

      const rowOffset = row * cols;
      for (let k = 0; k + 1 < intersections.length; k += 2) {
        const xStart = intersections[k];
        const xEnd = intersections[k + 1];
        const cStart = Math.max(0, Math.ceil(xStart / cellSizeFt - 0.5 - 1e-9));
        const cEnd = Math.min(cols - 1, Math.floor(xEnd / cellSizeFt - 0.5 + 1e-9));
        for (let col = cStart; col <= cEnd; col++) {
          cells[rowOffset + col] = FOG_STATE.VISIBLE;
        }
      }
    }
  }

  // Always guarantee the viewer's own cell is Active Visible (2) if inside map bounds
  if (Number.isFinite(viewerX) && Number.isFinite(viewerY)) {
    const vCol = Math.floor(viewerX / cellSizeFt);
    const vRow = Math.floor(viewerY / cellSizeFt);
    if (vCol >= 0 && vCol < cols && vRow >= 0 && vRow < rows) {
      cells[vRow * cols + vCol] = FOG_STATE.VISIBLE;
    }
  }

  // Step 3: Refresh explored/visible counters
  let exploredCount = 0;
  let visibleCount = 0;
  for (let i = 0; i < cells.length; i++) {
    const state = cells[i];
    if (state === FOG_STATE.VISIBLE) {
      visibleCount += 1;
      exploredCount += 1;
    } else if (state === FOG_STATE.EXPLORED) {
      exploredCount += 1;
    }
  }
  grid.exploredCount = exploredCount;
  grid.visibleCount = visibleCount;

  return grid;
}

/**
 * Reads the Fog of War state (0 = Unexplored, 1 = Explored Dim, 2 = Active Visible)
 * at world coordinate (xFt, yFt). Out-of-bounds points return 0 (Unexplored).
 *
 * @param {object} grid
 * @param {number} xFt
 * @param {number} yFt
 * @returns {0|1|2}
 */
export function getFogStateAt(grid, xFt, yFt) {
  if (!grid || !grid.cells || !Number.isFinite(xFt) || !Number.isFinite(yFt)) {
    return FOG_STATE.UNEXPLORED;
  }
  const col = Math.floor(xFt / grid.cellSizeFt);
  const row = Math.floor(yFt / grid.cellSizeFt);
  if (col < 0 || col >= grid.cols || row < 0 || row >= grid.rows) {
    return FOG_STATE.UNEXPLORED;
  }
  return grid.cells[row * grid.cols + col];
}

// ============================================================================
// 6. Scene Collision Hitbox Inspection & Sittable Prop Queries
// ============================================================================

function normalizeBoxShape(item) {
  if (item.shape === 'circle' || item.shape === 'rect' || item.shape === 'segment') {
    return item.shape;
  }
  if (item.shape === 'box' || item.shape === 'rectangle') {
    return 'rect';
  }
  if (
    Number.isFinite(item.x1) && Number.isFinite(item.y1)
    && Number.isFinite(item.x2) && Number.isFinite(item.y2)
    && !Number.isFinite(item.w ?? item.widthFt ?? item.width)
  ) {
    return 'segment';
  }
  const r = item.r ?? item.radiusFt ?? item.radius;
  const w = item.w ?? item.widthFt ?? item.width;
  if (Number.isFinite(r) && r > 0 && !Number.isFinite(w)) {
    return 'circle';
  }
  return 'rect';
}

function buildSeatOrObstacleDescriptor(item, fallbackId, defaults) {
  const shape = normalizeBoxShape(item);
  const id = item.id || fallbackId;
  const label = item.label || item.name || id;
  const category = item.category || item.kind || defaults.category;
  const blocksMovement = defaults.forceNonBlocking
    ? false
    : (item.blocksMovement !== false && item.blocksMove !== false);
  const blocksSight = defaults.forceNonBlocking ? false : item.blocksSight === true;
  const sittable = defaults.forceSittable ? true : Boolean(item.sittable);
  const seatFacingRad = Number.isFinite(item.seatFacingRad) ? item.seatFacingRad : 0;

  if (shape === 'circle') {
    const x = Number(item.x ?? item.cx ?? 0);
    const y = Number(item.y ?? item.cy ?? 0);
    const r = Math.max(0, Number(item.r ?? item.radiusFt ?? item.radius ?? defaults.defaultRadius ?? 1.8));
    const seatPos = sittable
      ? (item.seatPos && Number.isFinite(item.seatPos.x) && Number.isFinite(item.seatPos.y)
        ? { x: Number(item.seatPos.x), y: Number(item.seatPos.y) }
        : { x, y })
      : null;

    return {
      id,
      label,
      category,
      shape: 'circle',
      blocksMovement,
      blocksSight,
      sittable,
      open: false,
      x,
      y,
      w: r * 2,
      h: r * 2,
      r,
      x1: x - r,
      y1: y - r,
      x2: x + r,
      y2: y + r,
      seatPos,
      seatFacingRad,
    };
  }

  // Rect descriptor
  let x;
  let y;
  let w;
  let h;
  if (
    Number.isFinite(item.x1) && Number.isFinite(item.y1)
    && Number.isFinite(item.x2) && Number.isFinite(item.y2)
    && !Number.isFinite(item.w ?? item.widthFt ?? item.width)
  ) {
    x = Math.min(item.x1, item.x2);
    y = Math.min(item.y1, item.y2);
    w = Math.abs(item.x2 - item.x1);
    h = Math.abs(item.y2 - item.y1);
  } else {
    w = Math.max(0, Number(item.w ?? item.widthFt ?? item.width ?? 0));
    h = Math.max(0, Number(item.h ?? item.heightFt ?? item.height ?? 0));
    const rawX = Number(item.x ?? 0);
    const rawY = Number(item.y ?? 0);
    x = item.centered === true ? rawX - w * 0.5 : rawX;
    y = item.centered === true ? rawY - h * 0.5 : rawY;
  }

  const seatPos = sittable
    ? (item.seatPos && Number.isFinite(item.seatPos.x) && Number.isFinite(item.seatPos.y)
      ? { x: Number(item.seatPos.x), y: Number(item.seatPos.y) }
      : { x: x + w * 0.5, y: y + h * 0.5 })
    : null;

  return {
    id,
    label,
    category,
    shape: 'rect',
    blocksMovement,
    blocksSight,
    sittable,
    open: false,
    x,
    y,
    w,
    h,
    r: 0,
    x1: x,
    y1: y,
    x2: x + w,
    y2: y + h,
    seatPos,
    seatFacingRad,
  };
}

/**
 * Normalizes all placed geometry on a scene (`walls`, `obstacles`, `seats`, and
 * `interactables`) into a unified list of inspectable hitbox descriptors in Feet.
 *
 * @param {object|null|undefined} scene
 * @returns {Array<{
 *   id: string,
 *   label: string,
 *   category: string,
 *   shape: 'segment'|'rect'|'circle',
 *   blocksMovement: boolean,
 *   blocksSight: boolean,
 *   sittable: boolean,
 *   open: boolean,
 *   x: number,
 *   y: number,
 *   w: number,
 *   h: number,
 *   r: number,
 *   x1: number,
 *   y1: number,
 *   x2: number,
 *   y2: number,
 *   seatPos: { x: number, y: number } | null,
 *   seatFacingRad: number,
 * }>}
 */
export function getSceneCollisionBoxes(scene) {
  if (!scene || typeof scene !== 'object') return [];

  const boxes = [];
  const seenIds = new Set();

  // 1. Walls, doors, windows, and partition segments
  if (Array.isArray(scene.walls)) {
    for (let i = 0; i < scene.walls.length; i++) {
      const w = scene.walls[i];
      if (!w || !Number.isFinite(w.x1) || !Number.isFinite(w.y1) || !Number.isFinite(w.x2) || !Number.isFinite(w.y2)) {
        continue;
      }
      const id = w.id || `wall-${i}`;
      seenIds.add(id);
      const category = w.type || 'wall';
      boxes.push({
        id,
        label: w.label || w.name || id,
        category,
        shape: 'segment',
        blocksMovement: isSegmentBlockingMovement(w),
        blocksSight: isSegmentBlockingSight(w),
        sittable: false,
        open: category === 'door' ? isDoorOpen(w) : false,
        x: (w.x1 + w.x2) * 0.5,
        y: (w.y1 + w.y2) * 0.5,
        w: Math.abs(w.x2 - w.x1),
        h: Math.abs(w.y2 - w.y1),
        r: 0,
        x1: w.x1,
        y1: w.y1,
        x2: w.x2,
        y2: w.y2,
        seatPos: null,
        seatFacingRad: 0,
      });
    }
  }

  // 2. Furniture, counters, tables, trees, rocks, and other obstacles
  if (Array.isArray(scene.obstacles)) {
    for (let i = 0; i < scene.obstacles.length; i++) {
      const o = scene.obstacles[i];
      if (!o || typeof o !== 'object') continue;
      const desc = buildSeatOrObstacleDescriptor(o, `obstacle-${i}`, {
        category: 'prop',
        forceNonBlocking: false,
        forceSittable: false,
        defaultRadius: 2.0,
      });
      if (seenIds.has(desc.id)) continue;
      seenIds.add(desc.id);
      boxes.push(desc);
    }
  }

  // 3. Dedicated sittable seats
  if (Array.isArray(scene.seats)) {
    for (let i = 0; i < scene.seats.length; i++) {
      const s = scene.seats[i];
      if (!s || typeof s !== 'object') continue;
      const desc = buildSeatOrObstacleDescriptor(s, `seat-${i}`, {
        category: 'chair',
        forceNonBlocking: true,
        forceSittable: true,
        defaultRadius: 1.85,
      });
      if (seenIds.has(desc.id)) continue;
      seenIds.add(desc.id);
      boxes.push(desc);
    }
  }

  // 4. Additional interactables (deduplicated against walls, obstacles, and seats)
  if (Array.isArray(scene.interactables)) {
    for (let i = 0; i < scene.interactables.length; i++) {
      const item = scene.interactables[i];
      if (!item || typeof item !== 'object') continue;
      const itemId = item.id || `interactable-${i}`;
      if (seenIds.has(itemId)) continue;
      const isSeat = item.sittable === true || item.kind === 'seat';
      const desc = buildSeatOrObstacleDescriptor(item, itemId, {
        category: isSeat ? 'chair' : 'prop',
        forceNonBlocking: isSeat,
        forceSittable: isSeat,
        defaultRadius: 1.85,
      });
      seenIds.add(desc.id);
      boxes.push(desc);
    }
  }

  return boxes;
}

/**
 * Hit-tests a world coordinate `(fx, fy)` in Feet against all collision boxes
 * on `scene`. Selection priority favors interactive sittable chairs & doors first,
 * then furniture/obstacles, then walls & windows, breaking ties by closest distance.
 *
 * @param {object} scene
 * @param {number} fx
 * @param {number} fy
 * @param {number} [padFt=0.85]
 * @returns {object|null}
 */
export function hitTestCollisionBox(scene, fx, fy, padFt = 0.85) {
  if (!scene || !Number.isFinite(fx) || !Number.isFinite(fy)) return null;
  const pad = Math.max(0, Number.isFinite(padFt) ? Number(padFt) : 0.85);
  const boxes = getSceneCollisionBoxes(scene);

  let best = null;
  let bestTier = Infinity;
  let bestEdgeDist = Infinity;
  let bestCenterDist = Infinity;

  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i];
    let edgeDist = Infinity;
    let centerDist = Infinity;

    if (box.shape === 'circle') {
      centerDist = Math.hypot(fx - box.x, fy - box.y);
      if (centerDist > box.r + pad) continue;
      edgeDist = Math.max(0, centerDist - box.r);
    } else if (box.shape === 'rect') {
      const qx = Math.max(box.x, Math.min(box.x + box.w, fx));
      const qy = Math.max(box.y, Math.min(box.y + box.h, fy));
      edgeDist = Math.hypot(fx - qx, fy - qy);
      if (edgeDist > pad) continue;
      centerDist = Math.hypot(fx - (box.x + box.w * 0.5), fy - (box.y + box.h * 0.5));
    } else if (box.shape === 'segment') {
      const cp = closestPointOnSegment(fx, fy, box.x1, box.y1, box.x2, box.y2);
      edgeDist = Math.hypot(fx - cp.x, fy - cp.y);
      if (edgeDist > pad) continue;
      centerDist = Math.hypot(fx - box.x, fy - box.y);
    } else {
      continue;
    }

    let tier = 2;
    if (box.sittable || box.category === 'door') {
      tier = 0;
    } else if (box.shape !== 'segment') {
      tier = 1;
    }

    const betterTier = tier < bestTier;
    const sameTier = tier === bestTier;
    const betterEdge = sameTier && edgeDist < bestEdgeDist - 1e-6;
    const sameEdge = sameTier && Math.abs(edgeDist - bestEdgeDist) <= 1e-6;
    const betterCenter = sameEdge && centerDist < bestCenterDist;

    if (betterTier || betterEdge || betterCenter) {
      best = box;
      bestTier = tier;
      bestEdgeDist = edgeDist;
      bestCenterDist = centerDist;
    }
  }

  return best;
}

/**
 * Finds the nearest sittable seat descriptor on `scene` within `maxDistFt`
 * of world coordinate `(fx, fy)`. Returns `null` if no seat is within range.
 *
 * @param {object} scene
 * @param {number} fx
 * @param {number} fy
 * @param {number} [maxDistFt=6.5]
 * @returns {object|null}
 */
export function findNearestSeat(scene, fx, fy, maxDistFt = 6.5) {
  if (!scene || !Number.isFinite(fx) || !Number.isFinite(fy)) return null;
  const maxDist = Math.max(0, Number.isFinite(maxDistFt) ? Number(maxDistFt) : 6.5);
  const boxes = getSceneCollisionBoxes(scene);

  let nearest = null;
  let nearestDist = Infinity;

  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i];
    if (!box.sittable) continue;
    const sp = box.seatPos || { x: box.x, y: box.y };
    const dist = Math.hypot(fx - sp.x, fy - sp.y);
    if (dist <= maxDist && dist < nearestDist) {
      nearest = box;
      nearestDist = dist;
    }
  }

  return nearest;
}

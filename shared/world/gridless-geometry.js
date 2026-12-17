/**
 * AETHERFALL // Gridless Feet Geometry Engine (1.0 World Unit = 1.0 ft)
 * Exact Euclidean feet distances, Circle-vs-Wall sliding collision, Line-of-Sight raycasting,
 * 2D Visibility Polygon, Gridless Flanking, Cover, AoE Templates (Burst/Emanation/Cone/Line),
 * and Spiral Safe-Unstuck Position Finder!
 */

import { SIZE_METRICS } from '../pf2e/constants.js';

export function getTokenRadiusFt(size = 'medium') {
  return (SIZE_METRICS[size] || SIZE_METRICS.medium).radiusFt;
}

export function distanceFt(ax, ay, bx, by) {
  return Math.hypot((bx || 0) - (ax || 0), (by || 0) - (ay || 0));
}

export function edgeToEdgeDistanceFt(a, b) {
  const ra = a.radiusFt ?? getTokenRadiusFt(a.size);
  const rb = b.radiusFt ?? getTokenRadiusFt(b.size);
  return Math.max(0, distanceFt(a.x, a.y, b.x, b.y) - (ra + rb));
}

/** PF2e Step-invariant reach check (Medium 5 ft step escapes 5 ft reach) */
export function isWithinMeleeReachFt(attacker, target, reachFt = 5) {
  const d = edgeToEdgeDistanceFt(attacker, target);
  if (reachFt <= 0) return d <= 0.05; // Tiny creatures share space
  return d <= reachFt + 0.05;
}

/** Closest point on line segment (x1,y1)-(x2,y2) to point (px,py) */
export function closestPointOnSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) return { x: x1, y: y1, t: 0 };
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return { x: x1 + t * dx, y: y1 + t * dy, t };
}

/** Checks if segment AB intersects segment CD */
export function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const denom = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(denom) < 1e-9) return null;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / denom;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { t, u, x: ax + t * (bx - ax), y: ay + t * (by - ay) };
  }
  return null;
}

export function isWallBlockingMovement(w) {
  if (!w) return false;
  if (w.type === 'door' && w.open) return false;
  if (w.type === 'ethereal') return false;
  return true;
}

export function isWallBlockingSight(w) {
  if (!w) return false;
  if (w.type === 'window') return false;
  if (w.type === 'door' && w.open) return false;
  return true;
}

/**
 * Authoritative Gridless Circle-vs-Walls Slide Collision (sub-stepped against tunneling!)
 * Used identically on Client Prediction and Server Validation.
 */
export function resolveCircleWallSlide(startX, startY, targetX, targetY, radiusFt, walls = [], bounds = { widthFt: 160, heightFt: 120 }, wallBypass = false) {
  const r = Math.max(0.5, radiusFt || 2.5);
  const clampX = (x) => Math.max(r, Math.min((bounds.widthFt || 160) - r, x));
  const clampY = (y) => Math.max(r, Math.min((bounds.heightFt || 120) - r, y));

  if (wallBypass) {
    return { x: Number(clampX(targetX).toFixed(2)), y: Number(clampY(targetY).toFixed(2)), collided: false };
  }

  const blockingWalls = walls.filter(isWallBlockingMovement);
  const totalDist = distanceFt(startX, startY, targetX, targetY);
  const steps = Math.max(1, Math.min(24, Math.ceil(totalDist / Math.max(1.0, r * 0.5))));
  let cx = startX;
  let cy = startY;
  let collided = false;

  for (let s = 1; s <= steps; s++) {
    const stepX = startX + ((targetX - startX) * s) / steps;
    const stepY = startY + ((targetY - startY) * s) / steps;
    let nx = stepX;
    let ny = stepY;

    // Iterative circle push-out against all blocking segments
    for (let iter = 0; iter < 3; iter++) {
      for (const w of blockingWalls) {
        const hitSeg = segmentsIntersect(cx, cy, nx, ny, w.x1, w.y1, w.x2, w.y2);
        if (hitSeg && hitSeg.t < 0.999) {
          nx = cx + (nx - cx) * Math.max(0, hitSeg.t - 0.02);
          ny = cy + (ny - cy) * Math.max(0, hitSeg.t - 0.02);
          collided = true;
        }
        const cp = closestPointOnSegment(nx, ny, w.x1, w.y1, w.x2, w.y2);
        const dx = nx - cp.x;
        const dy = ny - cp.y;
        const dist = Math.hypot(dx, dy);
        if (dist < r) {
          collided = true;
          if (dist < 1e-5) {
            nx = cx;
            ny = cy;
          } else {
            const push = r - dist + 0.02;
            nx += (dx / dist) * push;
            ny += (dy / dist) * push;
          }
        }
      }
    }
    cx = clampX(nx);
    cy = clampY(ny);
  }

  return { x: Number(cx.toFixed(2)), y: Number(cy.toFixed(2)), collided };
}

/** Line-of-Sight check between two points against sight-blocking walls */
export function hasLineOfSight(ax, ay, bx, by, walls = []) {
  for (const w of walls) {
    if (!isWallBlockingSight(w)) continue;
    const hit = segmentsIntersect(ax, ay, bx, by, w.x1, w.y1, w.x2, w.y2);
    if (hit && hit.t > 0.001 && hit.t < 0.999) return false;
  }
  return true;
}

/** Computes a fast 2D Visibility Polygon around (ox, oy) up to maxRangeFt */
export function computeVisibilityPolygon(ox, oy, maxRangeFt = 80, walls = [], rayCount = 72) {
  const sightWalls = walls.filter(isWallBlockingSight);
  const angles = [];
  for (let i = 0; i < rayCount; i++) {
    angles.push((i / rayCount) * Math.PI * 2);
  }
  for (const w of sightWalls) {
    for (const [vx, vy] of [[w.x1, w.y1], [w.x2, w.y2]]) {
      const a = Math.atan2(vy - oy, vx - ox);
      angles.push(a - 0.001, a, a + 0.001);
    }
  }
  angles.sort((a, b) => a - b);

  const polygon = [];
  for (const angle of angles) {
    const rx = ox + Math.cos(angle) * maxRangeFt;
    const ry = oy + Math.sin(angle) * maxRangeFt;
    let bestT = 1.0;
    for (const w of sightWalls) {
      const hit = segmentsIntersect(ox, oy, rx, ry, w.x1, w.y1, w.x2, w.y2);
      if (hit && hit.t < bestT) bestT = hit.t;
    }
    polygon.push({
      x: ox + Math.cos(angle) * maxRangeFt * bestT,
      y: oy + Math.sin(angle) * maxRangeFt * bestT,
    });
  }
  return polygon;
}

/** Evaluates PF2e Cover (none / lesser +1 / standard +2 / greater +4 / total) via multi-ray occlusion */
export function evaluateCover(attacker, target, walls = [], otherTokens = []) {
  const r = target.radiusFt ?? 2.5;
  const samplePoints = [
    [target.x, target.y],
    [target.x + r * 0.7, target.y],
    [target.x - r * 0.7, target.y],
    [target.x, target.y + r * 0.7],
    [target.x, target.y - r * 0.7],
  ];
  let blockedByWall = 0;
  for (const [px, py] of samplePoints) {
    if (!hasLineOfSight(attacker.x, attacker.y, px, py, walls)) blockedByWall += 1;
  }
  if (blockedByWall === samplePoints.length) return { level: 'total', acBonus: 0, blocked: true };
  if (blockedByWall >= 3) return { level: 'greater', acBonus: 4, blocked: false };
  if (blockedByWall >= 1) return { level: 'standard', acBonus: 2, blocked: false };

  // Check creature-provided Lesser Cover (+1 AC)
  for (const tok of otherTokens) {
    if (tok.id === attacker.id || tok.id === target.id) continue;
    const cp = closestPointOnSegment(tok.x, tok.y, attacker.x, attacker.y, target.x, target.y);
    if (cp.t > 0.05 && cp.t < 0.95 && distanceFt(tok.x, tok.y, cp.x, cp.y) < (tok.radiusFt ?? 2.5)) {
      return { level: 'lesser', acBonus: 1, blocked: false };
    }
  }
  return { level: 'none', acBonus: 0, blocked: false };
}

/**
 * Gridless AoE Template Hit Detection in Feet!
 * Supports: burst (radiusFt), emanation (casterRadius + radiusFt), cone (90 deg, lengthFt, angleRad), line (lengthFt, widthFt, angleRad)
 */
export function getTokensInTemplate(template, tokens = [], walls = []) {
  const hits = [];
  const ox = template.x ?? 0;
  const oy = template.y ?? 0;

  for (const tok of tokens) {
    const tr = tok.radiusFt ?? getTokenRadiusFt(tok.size);
    let inside = false;

    if (template.shape === 'burst') {
      const d = distanceFt(ox, oy, tok.x, tok.y);
      inside = d <= (template.radiusFt || 20) + tr;
    } else if (template.shape === 'emanation') {
      const d = distanceFt(ox, oy, tok.x, tok.y);
      const outer = (template.casterRadiusFt || 2.5) + (template.radiusFt || 15);
      inside = d <= outer + tr && (template.includeCaster !== false || tok.id !== template.casterId);
    } else if (template.shape === 'cone') {
      const dx = tok.x - ox;
      const dy = tok.y - oy;
      const d = Math.hypot(dx, dy);
      if (d <= (template.lengthFt || 15) + tr && d > 0.01) {
        const ang = Math.atan2(dy, dx);
        let diff = ang - (template.angleRad || 0);
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        inside = Math.abs(diff) <= Math.PI / 4 + Math.atan2(tr, Math.max(1, d));
      }
    } else if (template.shape === 'line') {
      const len = template.lengthFt || 60;
      const halfW = (template.widthFt || 5) / 2;
      const ex = ox + Math.cos(template.angleRad || 0) * len;
      const ey = oy + Math.sin(template.angleRad || 0) * len;
      const cp = closestPointOnSegment(tok.x, tok.y, ox, oy, ex, ey);
      inside = distanceFt(tok.x, tok.y, cp.x, cp.y) <= halfW + tr;
    }

    if (inside && (!template.checkLoE || hasLineOfSight(ox, oy, tok.x, tok.y, walls))) {
      hits.push(tok);
    }
  }
  return hits;
}

/** Checks if a token circle is overlapping any blocking wall (Stuck detection!) */
export function isTokenStuckInWall(x, y, radiusFt = 2.5, walls = []) {
  for (const w of walls) {
    if (!isWallBlockingMovement(w)) continue;
    const cp = closestPointOnSegment(x, y, w.x1, w.y1, w.x2, w.y2);
    if (distanceFt(x, y, cp.x, cp.y) < radiusFt - 0.15) return true;
  }
  return false;
}

/** Spiral Safe-Unstuck Finder: locates nearest wall-free point in Feet (or falls back to safeSpawn) */
export function findSafeUnstuckPosition(x, y, radiusFt = 2.5, walls = [], safeSpawn = { x: 40, y: 50 }, bounds = { widthFt: 160, heightFt: 120 }) {
  const r = Math.max(1.5, radiusFt);
  for (let ring = 1; ring <= 8; ring++) {
    const dist = ring * 4;
    for (let k = 0; k < 12; k++) {
      const ang = (k / 12) * Math.PI * 2;
      const cx = Math.max(r + 2, Math.min(bounds.widthFt - r - 2, x + Math.cos(ang) * dist));
      const cy = Math.max(r + 2, Math.min(bounds.heightFt - r - 2, y + Math.sin(ang) * dist));
      if (!isTokenStuckInWall(cx, cy, r + 0.5, walls)) {
        return { x: Number(cx.toFixed(1)), y: Number(cy.toFixed(1)), usedFallback: false };
      }
    }
  }
  return { x: safeSpawn.x, y: safeSpawn.y, usedFallback: true };
}

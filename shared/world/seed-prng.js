/**
 * AETHERFALL // Deterministic Seed PRNG & 2D/3D Procedural Noise (Isomorphic ESM)
 * Identical outputs on Node.js Server and Browser Client for any worldSeed!
 */

export function canonicalizeSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return (seed >>> 0) || 1;
  const s = String(seed ?? '20261217');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

export function createSeededRng(seed = 20261217) {
  let a = canonicalizeSeed(seed);
  let b = (a ^ 0x9e3779b9) >>> 0;
  let c = (a ^ 0x85ebca6b) >>> 0;
  let d = (a ^ 0xc2b2ae35) >>> 0;

  function nextFloat() {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  }

  // Warmup 12 rounds
  for (let i = 0; i < 12; i++) nextFloat();

  return {
    seed: canonicalizeSeed(seed),
    nextFloat,
    range(min, max) { return min + nextFloat() * (max - min); },
    int(min, max) { return Math.floor(min + nextFloat() * (max - min + 1)); },
    pick(arr) { return arr[Math.floor(nextFloat() * arr.length)]; },
  };
}

function hash3(ix, iy, iz, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed, 1274126177);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Seamless 3D Value Noise on the Unit Sphere (zero polar distortion / seams!) */
export function valueNoise3D(x, y, z, seed = 1) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);
  const fz = smoothstep(z - iz);

  const c000 = hash3(ix, iy, iz, seed);
  const c100 = hash3(ix + 1, iy, iz, seed);
  const c010 = hash3(ix, iy + 1, iz, seed);
  const c110 = hash3(ix + 1, iy + 1, iz, seed);
  const c001 = hash3(ix, iy, iz + 1, seed);
  const c101 = hash3(ix + 1, iy, iz + 1, seed);
  const c011 = hash3(ix, iy + 1, iz + 1, seed);
  const c111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const x00 = lerp(c000, c100, fx);
  const x10 = lerp(c010, c110, fx);
  const x01 = lerp(c001, c101, fx);
  const x11 = lerp(c011, c111, fx);
  const y0 = lerp(x00, x10, fy);
  const y1 = lerp(x01, x11, fy);
  return lerp(y0, y1, fz) * 2 - 1; // [-1, 1]
}

export function fbm3D(x, y, z, seed = 1, octaves = 4, persistence = 0.5, lacunarity = 2.0) {
  let total = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    total += valueNoise3D(x * freq, y * freq, z * freq, seed + i * 1013) * amp;
    norm += amp;
    amp *= persistence;
    freq *= lacunarity;
  }
  return total / (norm || 1);
}

export function latLonToUnitXYZ(latRad, lonRad) {
  const cosLat = Math.cos(latRad);
  return {
    x: cosLat * Math.cos(lonRad),
    y: Math.sin(latRad),
    z: cosLat * Math.sin(lonRad),
  };
}

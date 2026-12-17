/**
 * AETHERFALL // Pathfinder 2E (Remaster) Core Math, RNG, Dice & Bonus-Stacking Engine
 * 100% pure isomorphic ESM (zero Node builtins; RNG is injectable for server crypto or deterministic tests).
 */

import {
  PROFICIENCY,
  DEGREE_OF_SUCCESS,
  DEGREE_LABELS,
  LEVEL_BASED_DCS,
} from './constants.js';

// =============================================================================
// 1. Isomorphic RNG Providers (Mulberry32 deterministic, Fixed queue, WebCrypto/Fallback)
// =============================================================================

export function createMulberry32(seed = 20261217) {
  let state = (Number(seed) >>> 0) || 1;
  return {
    type: 'mulberry32',
    seed: state,
    nextFloat() {
      state = (state + 0x6D2B79F5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    rollDie(sides) {
      const s = Math.max(1, Math.floor(sides));
      return Math.floor(this.nextFloat() * s) + 1;
    },
  };
}

export function createFixedRng(sequence = [10]) {
  const values = Array.isArray(sequence) && sequence.length ? [...sequence] : [10];
  let idx = 0;
  return {
    type: 'fixed',
    nextFloat() {
      const v = values[idx % values.length];
      idx += 1;
      return Math.max(0, Math.min(0.999999, (v - 1) / 20));
    },
    rollDie(sides) {
      const s = Math.max(1, Math.floor(sides));
      const v = values[idx % values.length];
      idx += 1;
      return Math.max(1, Math.min(s, Math.floor(v)));
    },
  };
}

export function createDefaultRng() {
  return {
    type: 'default',
    nextFloat() {
      if (typeof globalThis.crypto?.getRandomValues === 'function') {
        const arr = new Uint32Array(1);
        globalThis.crypto.getRandomValues(arr);
        return arr[0] / 4294967296;
      }
      return Math.random();
    },
    rollDie(sides) {
      const s = Math.max(1, Math.floor(sides));
      return Math.floor(this.nextFloat() * s) + 1;
    },
  };
}

// =============================================================================
// 2. Proficiency & Modifier Stacking Pipeline
// =============================================================================

export function computeProficiencyBonus(rank, level) {
  const r = Number(rank) || PROFICIENCY.UNTRAINED;
  if (r <= PROFICIENCY.UNTRAINED) return 0;
  const lvl = Math.max(0, Math.floor(Number(level) || 1));
  return lvl + r * 2;
}

export function createModifier({
  slug,
  label,
  value,
  type = 'untyped',
  source = 'unknown',
  selector = 'all',
  enabled = true,
  predicate = null,
}) {
  return {
    slug: String(slug || label || 'mod'),
    label: String(label || slug || 'Modifier'),
    value: Math.trunc(Number(value) || 0),
    type: ['circumstance', 'item', 'status', 'untyped'].includes(type) ? type : 'untyped',
    source: String(source),
    selector,
    enabled: Boolean(enabled),
    predicate,
  };
}

/**
 * Resolves Pathfinder 2E Bonus & Penalty Stacking Rules with full audit breakdown:
 * - For each typed category (circumstance, item, status):
 *   - Only the SINGLE HIGHEST positive bonus applies (others are marked suppressed).
 *   - Only the SINGLE LOWEST (most severe) negative penalty applies (others are marked suppressed).
 *   - A bonus and penalty of the same type BOTH apply!
 * - For 'untyped':
 *   - Untyped penalties stack cumulatively (e.g. MAP + Range Increment Penalty).
 *   - Untyped bonuses stack unless sharing identical slug.
 */
export function resolveModifiers(modifiers = [], baseValue = 0) {
  const active = [];
  const suppressed = [];
  const typedBestBonus = { circumstance: null, item: null, status: null };
  const typedWorstPenalty = { circumstance: null, item: null, status: null };
  const seenUntypedSlugs = new Set();

  for (const raw of modifiers) {
    if (!raw || raw.enabled === false) continue;
    const mod = {
      slug: raw.slug || raw.label || 'mod',
      label: raw.label || raw.slug || 'Modifier',
      value: Math.trunc(Number(raw.value) || 0),
      type: ['circumstance', 'item', 'status', 'untyped'].includes(raw.type) ? raw.type : 'untyped',
      source: raw.source || 'rule',
    };
    if (mod.value === 0) continue;

    if (mod.type === 'untyped') {
      if (mod.value > 0 && seenUntypedSlugs.has(mod.slug)) {
        suppressed.push({ ...mod, suppressedBy: mod.slug, reason: 'duplicate-untyped-slug' });
        continue;
      }
      seenUntypedSlugs.add(mod.slug);
      active.push(mod);
      continue;
    }

    if (mod.value > 0) {
      const current = typedBestBonus[mod.type];
      if (!current || mod.value > current.value) {
        if (current) {
          suppressed.push({ ...current, suppressedBy: mod.slug, reason: `higher-${mod.type}-bonus` });
        }
        typedBestBonus[mod.type] = mod;
      } else {
        suppressed.push({ ...mod, suppressedBy: current.slug, reason: `lower-or-equal-${mod.type}-bonus` });
      }
    } else {
      const current = typedWorstPenalty[mod.type];
      if (!current || mod.value < current.value) {
        if (current) {
          suppressed.push({ ...current, suppressedBy: mod.slug, reason: `worse-${mod.type}-penalty` });
        }
        typedWorstPenalty[mod.type] = mod;
      } else {
        suppressed.push({ ...mod, suppressedBy: current.slug, reason: `lesser-or-equal-${mod.type}-penalty` });
      }
    }
  }

  for (const type of ['circumstance', 'item', 'status']) {
    if (typedBestBonus[type]) active.push(typedBestBonus[type]);
    if (typedWorstPenalty[type]) active.push(typedWorstPenalty[type]);
  }

  const modifierSum = active.reduce((acc, m) => acc + m.value, 0);
  const total = Math.trunc(Number(baseValue) || 0) + modifierSum;

  return {
    baseValue: Math.trunc(Number(baseValue) || 0),
    modifierSum,
    total,
    active,
    suppressed,
  };
}

// =============================================================================
// 3. PF2e 4 Degrees of Success (+10 / -10 + Nat 20 / Nat 1 shift)
// =============================================================================

export function evaluateDegreeOfSuccess(dieRoll, total, dc, { isFlatCheck = false } = {}) {
  const diff = total - dc;
  let degree;
  if (diff >= 10) degree = DEGREE_OF_SUCCESS.CRITICAL_SUCCESS;
  else if (diff >= 0) degree = DEGREE_OF_SUCCESS.SUCCESS;
  else if (diff <= -10) degree = DEGREE_OF_SUCCESS.CRITICAL_FAILURE;
  else degree = DEGREE_OF_SUCCESS.FAILURE;

  const baseDegree = degree;
  let shifted = 0;

  if (!isFlatCheck) {
    if (dieRoll === 20 && degree < DEGREE_OF_SUCCESS.CRITICAL_SUCCESS) {
      degree += 1;
      shifted = 1;
    } else if (dieRoll === 1 && degree > DEGREE_OF_SUCCESS.CRITICAL_FAILURE) {
      degree -= 1;
      shifted = -1;
    }
  }

  return {
    degree,
    baseDegree,
    shifted,
    key: DEGREE_LABELS[degree].key,
    labelEn: DEGREE_LABELS[degree].en,
    labelDe: DEGREE_LABELS[degree].de,
    color: DEGREE_LABELS[degree].color,
    dieRoll,
    total,
    dc,
    margin: diff,
    isNatural20: dieRoll === 20,
    isNatural1: dieRoll === 1,
  };
}

/**
 * Performs a complete PF2e d20 check with Fortune/Misfortune support & full stacking breakdown.
 */
export function performCheck({
  baseModifier = 0,
  modifiers = [],
  dc = 15,
  fortune = false,
  misfortune = false,
  forcedDie = null,
  rng = createDefaultRng(),
} = {}) {
  const breakdown = resolveModifiers(modifiers, baseModifier);
  // Fortune and Misfortune cancel each other out in PF2e!
  const effectiveFortune = Boolean(fortune) && !Boolean(misfortune);
  const effectiveMisfortune = Boolean(misfortune) && !Boolean(fortune);

  let rolls;
  let chosen;
  if (forcedDie !== null && forcedDie !== undefined) {
    chosen = Math.max(1, Math.min(20, Math.floor(Number(forcedDie))));
    rolls = [chosen];
  } else if (effectiveFortune) {
    const r1 = rng.rollDie(20);
    const r2 = rng.rollDie(20);
    rolls = [r1, r2];
    chosen = Math.max(r1, r2);
  } else if (effectiveMisfortune) {
    const r1 = rng.rollDie(20);
    const r2 = rng.rollDie(20);
    rolls = [r1, r2];
    chosen = Math.min(r1, r2);
  } else {
    chosen = rng.rollDie(20);
    rolls = [chosen];
  }

  const total = chosen + breakdown.total;
  const result = evaluateDegreeOfSuccess(chosen, total, dc);

  return {
    ...result,
    rolls,
    fortuneApplied: effectiveFortune,
    misfortuneApplied: effectiveMisfortune,
    modifierTotal: breakdown.total,
    breakdown,
  };
}

export function performFlatCheck(dc = 11, { forcedDie = null, rng = createDefaultRng() } = {}) {
  const die = forcedDie !== null && forcedDie !== undefined
    ? Math.max(1, Math.min(20, Math.floor(Number(forcedDie))))
    : rng.rollDie(20);
  return evaluateDegreeOfSuccess(die, die, dc, { isFlatCheck: true });
}

// =============================================================================
// 4. Multiple Attack Penalty (MAP) & Range Increment Penalty
// =============================================================================

export function computeMAP(attackIndex, { agile = false, flurryEdge = false, masterFlurry = false } = {}) {
  const idx = Math.max(0, Math.floor(Number(attackIndex) || 0));
  if (idx === 0) return 0;
  const step = Math.min(2, idx);

  if (flurryEdge) {
    if (masterFlurry) return agile ? -step : -(step * 2);
    return agile ? -(step * 2) : -(step * 3);
  }
  return agile ? -(step * 4) : -(step * 5);
}

export function computeRangePenalty(distanceFt, rangeIncrementFt) {
  if (!rangeIncrementFt || rangeIncrementFt <= 0) return { penalty: 0, increments: 0, outOfRange: false };
  if (distanceFt <= rangeIncrementFt) return { penalty: 0, increments: 0, outOfRange: false };
  const increments = Math.floor((distanceFt - 0.0001) / rangeIncrementFt);
  if (increments >= 6) return { penalty: -10, increments, outOfRange: true };
  return { penalty: -(increments * 2), increments, outOfRange: false };
}

// =============================================================================
// 5. Safe Dice Expression Parser & Roller (e.g. "2d8+4", "1d20+11", "4d6-1")
// =============================================================================

export function parseDiceExpression(formula) {
  const clean = String(formula || '').replace(/\s+/g, '').toLowerCase();
  if (!clean || clean.length > 64) {
    throw new Error(`Invalid dice formula: "${formula}"`);
  }
  const tokenRegex = /([+-]?)(?:(\d*)d(\d+)|(\d+))/g;
  const terms = [];
  let matchedLength = 0;
  let match;

  while ((match = tokenRegex.exec(clean)) !== null) {
    if (match.index !== matchedLength) {
      throw new Error(`Unexpected token in dice formula: "${formula}"`);
    }
    matchedLength += match[0].length;
    const sign = match[1] === '-' ? -1 : 1;
    if (match[3]) {
      const count = match[2] === '' ? 1 : Number(match[2]);
      const sides = Number(match[3]);
      if (count < 1 || count > 100 || sides < 2 || sides > 1000) {
        throw new Error(`Dice term out of bounds: ${match[0]}`);
      }
      terms.push({ type: 'dice', sign, count, sides });
    } else if (match[4]) {
      terms.push({ type: 'flat', sign, value: Number(match[4]) });
    }
  }

  if (matchedLength !== clean.length || terms.length === 0) {
    throw new Error(`Malformed dice formula: "${formula}"`);
  }
  return terms;
}

export function rollDice(formula, rng = createDefaultRng()) {
  const terms = parseDiceExpression(formula);
  let total = 0;
  const details = [];

  for (const term of terms) {
    if (term.type === 'dice') {
      const rolls = [];
      let subtotal = 0;
      for (let i = 0; i < term.count; i++) {
        const r = rng.rollDie(term.sides);
        rolls.push(r);
        subtotal += r;
      }
      total += term.sign * subtotal;
      details.push({ ...term, rolls, subtotal: term.sign * subtotal });
    } else {
      const subtotal = term.sign * term.value;
      total += subtotal;
      details.push({ ...term, subtotal });
    }
  }

  return {
    formula: String(formula),
    total,
    details,
  };
}

/** Exact analytical probability of each PF2e Degree of Success for AI planning & tooltips */
export function computeDegreeProbabilities(modifier, dc) {
  const counts = [0, 0, 0, 0];
  for (let die = 1; die <= 20; die++) {
    const res = evaluateDegreeOfSuccess(die, die + modifier, dc);
    counts[res.degree] += 1;
  }
  return {
    criticalFailure: counts[0] / 20,
    failure: counts[1] / 20,
    success: counts[2] / 20,
    criticalSuccess: counts[3] / 20,
    hitRate: (counts[2] + counts[3]) / 20,
    critRate: counts[3] / 20,
  };
}

export function getLevelDC(level) {
  return LEVEL_BASED_DCS[Math.max(-1, Math.min(25, Math.round(level)))] ?? 14;
}

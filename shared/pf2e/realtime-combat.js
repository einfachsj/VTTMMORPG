/**
 * VTTMMORPG // Simultaneous Real-Time PF2e-ORC 3-Action MMO Combat Engine
 *
 * 100% isomorphic ESM module (zero Node builtins, zero browser globals).
 * 100% ORC-License compliant — uses open PF2e Remaster mechanics only.
 * Operates strictly in continuous Euclidean Feet (1.0 world unit = 1.0 ft)
 * and runs cleanly at 20 Hz (dtSec = 0.05) across 1,000+ simultaneous players.
 */

import { DEGREE_OF_SUCCESS } from './constants.js';
import {
  evaluateDegreeOfSuccess,
  computeMAP,
  parseDiceExpression,
  rollDice,
  createDefaultRng,
} from './math.js';
import { BESTIARY } from './bestiary.js';
import { isPointVisible, resolveBoundaryCollision } from '../world/fog-of-war.js';

const TWO_PI = Math.PI * 2;
const TIMER_EPS = 1e-6;
const PLAYER_REVIVE_SEC = 6.0;
const OOC_REGEN_DELAY_SEC = 5.0;
const OOC_HP_REGEN_PER_SEC = 2.0;
const MONSTER_MELEE_START_FT = 7.5;
const MONSTER_CHASE_THRESHOLD_FT = 7.2;
const MONSTER_STOP_DIST_FT = 6.5;
const FLANK_ALLY_MAX_DIST_FT = 10.0;
const FLANK_OPPOSITE_COS = -0.5; // >= 120 deg separation around defender

let _vfxSequence = 0;

/**
 * Authoritative Real-Time MMO Combat configuration (20 Hz simulation tick).
 */
export const RT_CONFIG = Object.freeze({
  maxPips: 3,
  pipRegenSec: 1.6,
  reactionCooldownSec: 5.0,
  mapWindowSec: 4.5,
  playerSpeedFtPerSec: 34,
  monsterSpeedFtPerSec: 15,
  aggroRangeFt: 36,
  leashRangeFt: 52,
  monsterWindupSec: 0.85,
  respawnSec: 18,
});

/**
 * Real-Time PF2e-ORC Action Pip skill definitions.
 */
export const RT_SKILLS = Object.freeze({
  strike: Object.freeze({
    id: 'strike',
    name: 'Strike',
    icon: '⚔️',
    kind: 'melee',
    costPips: 1,
    rangeFt: 8.5,
    arcDeg: 115,
    isAttack: true,
    damageBonusDice: 0,
    gcdSec: 0.25,
    color: '#f5cf7b',
    description: 'Swift melee Strike in a 115° frontal arc (1 Action Pip; applies rolling MAP).',
  }),
  cleave: Object.freeze({
    id: 'cleave',
    name: 'Power Cleave',
    icon: '🪓',
    kind: 'cleave',
    costPips: 2,
    rangeFt: 10.5,
    arcDeg: 170,
    isAttack: true,
    damageBonusDice: 1,
    gcdSec: 0.35,
    color: '#fb923c',
    description: 'Wide 170° heavy cleave adding +1 weapon damage die (2 Action Pips; applies rolling MAP).',
  }),
  shield: Object.freeze({
    id: 'shield',
    name: 'Raise Shield',
    icon: '🛡️',
    kind: 'defense',
    costPips: 1,
    rangeFt: 0,
    arcDeg: 360,
    durationSec: 4.5,
    acBonus: 2,
    hardness: 5,
    isAttack: false,
    gcdSec: 0.2,
    color: '#38bdf8',
    description: 'Raise your shield for 4.5s (+2 circumstance AC; auto Shield Block reduces hit damage by Hardness 5).',
  }),
  demoralize: Object.freeze({
    id: 'demoralize',
    name: 'Demoralize',
    icon: '😱',
    kind: 'debuff',
    costPips: 1,
    rangeFt: 30,
    arcDeg: 360,
    durationSec: 6.0,
    isAttack: false,
    gcdSec: 0.25,
    color: '#c084fc',
    description: 'Intimidate a visible enemy within 30 ft vs Will DC, inflicting Frightened 1 (or 2 on Crit) for 6.0s.',
  }),
  surge: Object.freeze({
    id: 'surge',
    name: 'Battle Surge',
    icon: '✨',
    kind: 'heal',
    costPips: 2,
    rangeFt: 15,
    arcDeg: 360,
    healFormula: '1d8+4',
    isAttack: false,
    gcdSec: 0.3,
    color: '#4ade80',
    description: 'Pulse restorative energy to heal yourself and nearby allies within 15 ft for 1d8+4 HP (2 Action Pips).',
  }),
});

// =============================================================================
// Internal Math, RNG & Disposition Helpers
// =============================================================================

function nextVfxId(kind, nowMs) {
  _vfxSequence = (_vfxSequence + 1) % 1000000;
  return `vfx-${kind}-${nowMs}-${_vfxSequence}`;
}

function normalizeRng(rng) {
  if (!rng) return createDefaultRng();
  if (typeof rng === 'function') {
    return {
      type: 'fn',
      nextFloat: rng,
      rollDie(sides) {
        const s = Math.max(1, Math.floor(sides));
        const f = Number(rng());
        const clamped = Number.isFinite(f) ? Math.max(0, Math.min(0.9999999, f)) : 0;
        return Math.floor(clamped * s) + 1;
      },
    };
  }
  if (typeof rng === 'object' && typeof rng.rollDie === 'function') {
    return rng;
  }
  if (typeof rng === 'object' && typeof rng.nextFloat === 'function') {
    return {
      type: 'wrapped',
      nextFloat: () => rng.nextFloat(),
      rollDie(sides) {
        const s = Math.max(1, Math.floor(sides));
        const f = Math.max(0, Math.min(0.9999999, Number(rng.nextFloat()) || 0));
        return Math.floor(f * s) + 1;
      },
    };
  }
  return createDefaultRng();
}

function normalizeSignedAngle(rad) {
  let a = (rad + Math.PI) % TWO_PI;
  if (a < 0) a += TWO_PI;
  return a - Math.PI;
}

function rollD20(rngObj) {
  return rngObj.rollDie(20);
}

/**
 * Rolling Multiple Attack Penalty wrapper backed by PF2e core math (`computeMAP`).
 * - Standard weapon: 0 / -5 / -10
 * - Agile weapon:    0 / -4 / -8
 *
 * @param {number} mapCount Number of previous attacks made within the active rolling MAP window.
 * @param {boolean} [agile=false] Whether the weapon has the agile trait.
 * @returns {number}
 */
export function getMapPenalty(mapCount, agile = false) {
  return computeMAP(mapCount, { agile: Boolean(agile) });
}

function rollDamage(formula, { bonusDice = 0, critical = false, rngObj }) {
  const safeFormula = typeof formula === 'string' && formula.trim().length > 0 ? formula.trim() : '1d6+2';
  let terms;
  try {
    terms = parseDiceExpression(safeFormula);
  } catch {
    terms = parseDiceExpression('1d6+2');
  }

  let extraApplied = false;
  const extraDice = Math.max(0, Math.trunc(Number(bonusDice) || 0));
  let total = 0;
  const rolls = [];

  for (let i = 0; i < terms.length; i++) {
    const term = terms[i];
    if (term.type === 'dice') {
      const count = (!extraApplied && term.sign > 0 && extraDice > 0)
        ? (extraApplied = true, term.count + extraDice)
        : term.count;
      let subtotal = 0;
      for (let d = 0; d < count; d++) {
        const r = rngObj.rollDie(term.sides);
        rolls.push(r);
        subtotal += r;
      }
      total += term.sign * subtotal;
    } else {
      total += term.sign * term.value;
    }
  }

  const baseDamage = Math.max(1, total);
  const finalRaw = critical ? baseDamage * 2 : baseDamage;
  return {
    formula: safeFormula,
    bonusDice: extraDice,
    rolls,
    baseDamage,
    total: finalRaw,
  };
}

function isHostileEntity(entity) {
  if (!entity || typeof entity !== 'object') return false;
  if (entity.disposition === 'hostile') return true;
  if (entity.role === 'enemy' || entity.team === 'enemy') return true;
  if (entity.kind === 'monster' && entity.disposition !== 'peaceful' && entity.disposition !== 'npc') {
    return true;
  }
  return false;
}

function isPlayerEntity(entity) {
  if (!entity || typeof entity !== 'object') return false;
  if (isHostileEntity(entity)) return false;
  return (
    entity.disposition === 'player'
    || entity.kind === 'player'
    || entity.kind === 'pc'
    || entity.team === 'player'
    || entity.team === 'party'
  );
}

function areOpponents(a, b) {
  if (!a || !b || a.id === b.id) return false;
  const aPlayer = isPlayerEntity(a);
  const bPlayer = isPlayerEntity(b);
  const aHostile = isHostileEntity(a);
  const bHostile = isHostileEntity(b);

  if ((aPlayer && bHostile) || (aHostile && bPlayer)) return true;
  if (
    a.team && b.team
    && a.team !== b.team
    && a.team !== 'neutral'
    && b.team !== 'neutral'
  ) {
    return true;
  }
  return false;
}

function areAllies(a, b) {
  if (!a || !b) return false;
  if (a.id === b.id) return true;
  if (isPlayerEntity(a) && isPlayerEntity(b)) return true;
  if (isHostileEntity(a) && isHostileEntity(b)) return true;
  if (a.team && b.team && a.team === b.team && a.team !== 'neutral') return true;
  return false;
}

function normalizeEntitiesList(entities) {
  if (!entities) return [];
  if (Array.isArray(entities)) return entities;
  if (entities instanceof Map) return Array.from(entities.values());
  if (typeof entities[Symbol.iterator] === 'function') return Array.from(entities);
  return [];
}

function selectPrimaryStrike(strikes) {
  if (!Array.isArray(strikes) || strikes.length === 0) return null;
  const melee = strikes.find((s) => s && !s.ranged && (!s.rangeFt || s.reachFt));
  return melee || strikes[0];
}

function resolveCombatantDefaults(entity, charStats) {
  const hostile = isHostileEntity(entity);
  const creature = entity.creatureId && BESTIARY[entity.creatureId] ? BESTIARY[entity.creatureId] : null;
  const level = Number.isFinite(charStats?.level)
    ? charStats.level
    : (Number.isFinite(entity.level) ? entity.level : (creature?.level ?? 1));

  const charStrike = selectPrimaryStrike(charStats?.strikes);
  const entityStrike = selectPrimaryStrike(entity.strikes);
  const creatureStrike = selectPrimaryStrike(creature?.strikes);

  const attackBonus = Number.isFinite(charStrike?.attackBonus)
    ? Math.trunc(charStrike.attackBonus)
    : (Number.isFinite(entityStrike?.attackBonus)
      ? Math.trunc(entityStrike.attackBonus)
      : (Number.isFinite(entityStrike?.bonus)
        ? Math.trunc(entityStrike.bonus)
        : (Number.isFinite(creatureStrike?.bonus)
          ? Math.trunc(creatureStrike.bonus)
          : (hostile ? 6 + Math.max(0, level) : 8 + Math.max(0, level - 1)))));

  const damageFormula = charStrike?.damageFormula
    || entityStrike?.damageFormula
    || entityStrike?.damage
    || creatureStrike?.damage
    || (hostile ? '1d6+2' : '1d8+4');

  const strikeTraits = charStrike?.traits || entityStrike?.traits || creatureStrike?.traits || [];
  const agile = Boolean(
    entity.agile === true
    || (Array.isArray(strikeTraits) && strikeTraits.includes('agile'))
  );

  const shieldHardness = Number.isFinite(charStats?.shield?.hardness)
    ? Math.max(0, Math.trunc(charStats.shield.hardness))
    : (Number.isFinite(entity.shield?.hardness)
      ? Math.max(0, Math.trunc(entity.shield.hardness))
      : RT_SKILLS.shield.hardness);

  const intimidationBonus = Number.isFinite(charStats?.skills?.intimidation?.total)
    ? Math.trunc(charStats.skills.intimidation.total)
    : (Number.isFinite(entity.skills?.intimidation)
      ? Math.trunc(entity.skills.intimidation)
      : 5 + Math.max(0, level));

  const willSave = Number.isFinite(charStats?.saves?.will?.total)
    ? Math.trunc(charStats.saves.will.total)
    : (Number.isFinite(entity.saves?.will)
      ? Math.trunc(entity.saves.will)
      : (Number.isFinite(creature?.saves?.will) ? Math.trunc(creature.saves.will) : 4 + Math.max(0, level)));

  const maxHp = Number.isFinite(charStats?.maxHp)
    ? Math.max(1, Math.trunc(charStats.maxHp))
    : (Number.isFinite(entity.maxHp)
      ? Math.max(1, Math.trunc(entity.maxHp))
      : (Number.isFinite(entity.hp) && entity.hp > 0
        ? Math.max(1, Math.trunc(entity.hp))
        : (Number.isFinite(creature?.hp) ? Math.max(1, Math.trunc(creature.hp)) : (hostile ? 16 : 20))));

  const ac = Number.isFinite(charStats?.ac)
    ? Math.max(1, Math.trunc(charStats.ac))
    : (Number.isFinite(entity.ac)
      ? Math.max(1, Math.trunc(entity.ac))
      : (Number.isFinite(creature?.ac) ? Math.max(1, Math.trunc(creature.ac)) : 16));

  return {
    attackBonus,
    damageFormula,
    agile,
    shieldHardness,
    intimidationBonus,
    willDC: 10 + willSave,
    maxHp,
    ac,
  };
}

function isTargetFlanked(attacker, defender, entitiesList) {
  const vxA = attacker.x - defender.x;
  const vyA = attacker.y - defender.y;
  const lenA = Math.hypot(vxA, vyA);
  if (lenA < 1e-6) return false;
  const uxA = vxA / lenA;
  const uyA = vyA / lenA;

  for (let i = 0; i < entitiesList.length; i++) {
    const ally = entitiesList[i];
    if (!ally || ally.id === attacker.id || ally.id === defender.id) continue;
    if (ally.alive === false || ally.hp <= 0) continue;
    if (!areAllies(attacker, ally)) continue;

    const vxB = ally.x - defender.x;
    const vyB = ally.y - defender.y;
    const lenB = Math.hypot(vxB, vyB);
    if (lenB < 1e-6 || lenB > FLANK_ALLY_MAX_DIST_FT + 1e-6) continue;

    const cosTheta = (uxA * vxB + uyA * vyB) / lenB;
    if (cosTheta <= FLANK_OPPOSITE_COS) {
      return true;
    }
  }
  return false;
}

// =============================================================================
// 1. Idempotent Real-Time Combatant State Initializer
// =============================================================================

/**
 * Idempotently attaches or updates `entity.rt` and enforces consistent HP/AC/alive state.
 * Safe to invoke every tick; passing `charStats` refreshes derived combat bonuses without
 * overwriting live pips, timers, or active windups.
 *
 * @param {object} entity
 * @param {object|null} [charStats=null]
 * @returns {object} The attached `entity.rt` state object.
 */
export function ensureCombatantRtState(entity, charStats = null) {
  if (!entity || typeof entity !== 'object') {
    throw new TypeError('ensureCombatantRtState requires a valid entity object');
  }

  // Ultra-fast hot path when already initialized and no charStats refresh is requested
  if (entity.rt && !charStats) {
    const rt = entity.rt;
    if (!Number.isFinite(entity.maxHp) || entity.maxHp < 1) {
      entity.maxHp = Math.max(1, Number.isFinite(entity.hp) ? Math.trunc(entity.hp) : 20);
    }
    if (!Number.isFinite(entity.hp)) {
      entity.hp = entity.alive === false ? 0 : entity.maxHp;
    }
    if (entity.alive === false && entity.hp > 0) {
      entity.hp = 0;
    } else if (entity.hp <= 0) {
      entity.hp = 0;
      entity.alive = false;
    } else {
      if (entity.hp > entity.maxHp) entity.hp = entity.maxHp;
      entity.alive = true;
    }
    if (!Number.isFinite(entity.ac)) entity.ac = 16;
    if (!Number.isFinite(rt.homeX)) rt.homeX = Number.isFinite(entity.x) ? entity.x : 0;
    if (!Number.isFinite(rt.homeY)) rt.homeY = Number.isFinite(entity.y) ? entity.y : 0;
    return rt;
  }

  const defaults = resolveCombatantDefaults(entity, charStats);

  entity.maxHp = defaults.maxHp;
  entity.ac = defaults.ac;

  if (!Number.isFinite(entity.hp)) {
    entity.hp = Number.isFinite(charStats?.hp)
      ? Math.max(0, Math.min(entity.maxHp, Math.trunc(charStats.hp)))
      : (entity.alive === false ? 0 : entity.maxHp);
  } else {
    entity.hp = Math.max(0, Math.min(entity.maxHp, Math.trunc(entity.hp)));
  }

  if (entity.alive === false) {
    entity.hp = 0;
  } else if (entity.hp <= 0) {
    entity.hp = 0;
    entity.alive = false;
  } else {
    entity.alive = true;
  }

  const prev = entity.rt && typeof entity.rt === 'object' ? entity.rt : null;
  const maxPips = Number.isFinite(prev?.maxPips) && prev.maxPips > 0
    ? prev.maxPips
    : RT_CONFIG.maxPips;

  if (!prev) {
    entity.rt = {
      pips: maxPips,
      maxPips,
      reactionCd: 0,
      mapCount: 0,
      mapDecaySec: 0,
      shieldUpSec: 0,
      shieldHardness: defaults.shieldHardness,
      frightened: 0,
      frightenedSec: 0,
      attackBonus: defaults.attackBonus,
      damageFormula: defaults.damageFormula,
      agile: defaults.agile,
      facingRad: Number.isFinite(entity.facingRad) ? entity.facingRad : 0,
      windup: null,
      aiState: entity.alive ? 'idle' : 'dead',
      respawnSec: entity.alive ? 0 : (isPlayerEntity(entity) ? PLAYER_REVIVE_SEC : RT_CONFIG.respawnSec),
      homeX: Number.isFinite(entity.x) ? entity.x : 0,
      homeY: Number.isFinite(entity.y) ? entity.y : 0,
      gcdSec: 0,
      oocSec: 0,
      _regenAccum: 0,
      intimidationBonus: defaults.intimidationBonus,
      willDC: defaults.willDC,
    };
  } else {
    // Idempotent refresh: update derived stats from charStats while keeping live timers intact
    prev.maxPips = maxPips;
    prev.pips = Number.isFinite(prev.pips) ? Math.max(0, Math.min(maxPips, prev.pips)) : maxPips;
    prev.reactionCd = Number.isFinite(prev.reactionCd) ? Math.max(0, prev.reactionCd) : 0;
    prev.mapCount = Number.isFinite(prev.mapCount) ? Math.max(0, Math.trunc(prev.mapCount)) : 0;
    prev.mapDecaySec = Number.isFinite(prev.mapDecaySec) ? Math.max(0, prev.mapDecaySec) : 0;
    prev.shieldUpSec = Number.isFinite(prev.shieldUpSec) ? Math.max(0, prev.shieldUpSec) : 0;
    prev.shieldHardness = charStats ? defaults.shieldHardness : (Number.isFinite(prev.shieldHardness) ? prev.shieldHardness : defaults.shieldHardness);
    prev.frightened = Number.isFinite(prev.frightened) ? Math.max(0, Math.trunc(prev.frightened)) : 0;
    prev.frightenedSec = Number.isFinite(prev.frightenedSec) ? Math.max(0, prev.frightenedSec) : 0;
    prev.attackBonus = charStats ? defaults.attackBonus : (Number.isFinite(prev.attackBonus) ? prev.attackBonus : defaults.attackBonus);
    prev.damageFormula = charStats ? defaults.damageFormula : (prev.damageFormula || defaults.damageFormula);
    prev.agile = charStats ? defaults.agile : (typeof prev.agile === 'boolean' ? prev.agile : defaults.agile);
    prev.facingRad = Number.isFinite(prev.facingRad) ? prev.facingRad : 0;
    if (prev.windup === undefined) prev.windup = null;
    if (!prev.aiState) prev.aiState = entity.alive ? 'idle' : 'dead';
    prev.respawnSec = Number.isFinite(prev.respawnSec) ? Math.max(0, prev.respawnSec) : 0;
    if (!Number.isFinite(prev.homeX)) prev.homeX = Number.isFinite(entity.x) ? entity.x : 0;
    if (!Number.isFinite(prev.homeY)) prev.homeY = Number.isFinite(entity.y) ? entity.y : 0;
    prev.gcdSec = Number.isFinite(prev.gcdSec) ? Math.max(0, prev.gcdSec) : 0;
    prev.oocSec = Number.isFinite(prev.oocSec) ? Math.max(0, prev.oocSec) : 0;
    prev._regenAccum = Number.isFinite(prev._regenAccum) ? Math.max(0, prev._regenAccum) : 0;
    prev.intimidationBonus = charStats ? defaults.intimidationBonus : (Number.isFinite(prev.intimidationBonus) ? prev.intimidationBonus : defaults.intimidationBonus);
    prev.willDC = charStats ? defaults.willDC : (Number.isFinite(prev.willDC) ? prev.willDC : defaults.willDC);
  }

  return entity.rt;
}

// =============================================================================
// 2. Gridless Feet Cone / Arc Hit Detection
// =============================================================================

/**
 * Exact continuous Feet hit test between a circular target token `(tx, ty, targetRadiusFt)`
 * and an oriented circular sector `(ox, oy, angleRad, rangeFt, arcDeg)`.
 *
 * @param {number} ox Attacker origin X in Feet.
 * @param {number} oy Attacker origin Y in Feet.
 * @param {number} angleRad Center aim direction in radians.
 * @param {number} rangeFt Maximum attack reach in Feet.
 * @param {number} arcDeg Total angular width of the attack cone in degrees (0..360).
 * @param {number} tx Target center X in Feet.
 * @param {number} ty Target center Y in Feet.
 * @param {number} [targetRadiusFt=2.5] Target circular footprint radius in Feet.
 * @returns {boolean}
 */
export function isPointInAttackArc(ox, oy, angleRad, rangeFt, arcDeg, tx, ty, targetRadiusFt = 2.5) {
  if (
    !Number.isFinite(ox) || !Number.isFinite(oy)
    || !Number.isFinite(angleRad) || !Number.isFinite(rangeFt)
    || !Number.isFinite(arcDeg) || !Number.isFinite(tx) || !Number.isFinite(ty)
  ) {
    return false;
  }

  const range = Math.max(0, rangeFt);
  const arc = Math.max(0, Math.min(360, arcDeg));
  const r = Math.max(0, Number.isFinite(targetRadiusFt) ? targetRadiusFt : 2.5);

  const dx = tx - ox;
  const dy = ty - oy;
  const dist = Math.hypot(dx, dy);

  // Target footprint lies completely beyond attack radius
  if (dist > range + r + 1e-6) return false;

  // Full 360-degree pulse or attacker overlaps target footprint
  if (arc >= 360 - 1e-6) return true;
  if (dist <= r + 1e-6) return true;

  // Center of target lies strictly inside the cone half-angle
  const halfArcRad = ((arc * Math.PI) / 180) * 0.5;
  const angleToTarget = Math.atan2(dy, dx);
  const angularDiff = Math.abs(normalizeSignedAngle(angleToTarget - angleRad));
  if (angularDiff <= halfArcRad + 1e-6) {
    return true;
  }

  // Circle-vs-bounding-ray check: target body circle may still intersect either edge ray of the cone
  if (r > 0) {
    const rSq = r * r + 1e-6;
    const leftAngle = angleRad - halfArcRad;
    const rightAngle = angleRad + halfArcRad;

    for (let s = 0; s < 2; s++) {
      const rayAngle = s === 0 ? leftAngle : rightAngle;
      const ux = Math.cos(rayAngle);
      const uy = Math.sin(rayAngle);
      const proj = Math.max(0, Math.min(range, dx * ux + dy * uy));
      const ex = dx - ux * proj;
      const ey = dy - uy * proj;
      if (ex * ex + ey * ey <= rSq) {
        return true;
      }
    }
  }

  return false;
}

// =============================================================================
// 3. Shared PF2e Melee Strike Resolution (Used by Player Skills & Monster AI)
// =============================================================================

function resolveMeleeStrike({
  attacker,
  defender,
  entitiesList,
  mapPenalty,
  damageBonusDice = 0,
  nowMs,
  rngObj,
  vfx,
  floatingTexts,
}) {
  const aRt = ensureCombatantRtState(attacker);
  const dRt = ensureCombatantRtState(defender);

  const flanked = isTargetFlanked(attacker, defender, entitiesList);
  const flankingPenalty = flanked ? 2 : 0;
  const shieldBonus = dRt.shieldUpSec > 0 ? RT_SKILLS.shield.acBonus : 0;
  const attackerFrightened = Math.max(0, Math.trunc(aRt.frightened || 0));
  const targetFrightened = Math.max(0, Math.trunc(dRt.frightened || 0));

  const effectiveAC = Math.max(1, defender.ac + shieldBonus - flankingPenalty - targetFrightened);
  const die = rollD20(rngObj);
  const total = die + aRt.attackBonus + mapPenalty - attackerFrightened;
  const degreeRes = evaluateDegreeOfSuccess(die, total, effectiveAC);

  const isHit = degreeRes.degree >= DEGREE_OF_SUCCESS.SUCCESS;
  const isCrit = degreeRes.degree === DEGREE_OF_SUCCESS.CRITICAL_SUCCESS;

  aRt.oocSec = 0;
  dRt.oocSec = 0;

  if (!isHit) {
    floatingTexts.push({
      x: defender.x,
      y: defender.y,
      text: degreeRes.degree === DEGREE_OF_SUCCESS.CRITICAL_FAILURE ? 'CRIT MISS' : 'MISS',
      color: '#94a3b8',
    });

    return {
      attackerId: attacker.id,
      targetId: defender.id,
      targetName: defender.name || defender.id,
      hit: false,
      critical: false,
      die,
      total,
      effectiveAC,
      mapPenalty,
      flanked,
      shieldBonus,
      degree: degreeRes.degree,
      degreeKey: degreeRes.key,
      rawDamage: 0,
      mitigated: 0,
      damage: 0,
      shieldBlocked: false,
      hpAfter: defender.hp,
      defeated: false,
    };
  }

  const dmgRoll = rollDamage(aRt.damageFormula, {
    bonusDice: damageBonusDice,
    critical: isCrit,
    rngObj,
  });

  const rawDamage = dmgRoll.total;
  let mitigated = 0;
  let shieldBlocked = false;

  // Automatic PF2e Shield Block Reaction if Shield is raised and Reaction is off cooldown
  if (dRt.shieldUpSec > 0 && dRt.reactionCd <= 0) {
    const hardness = Math.max(0, Math.trunc(dRt.shieldHardness ?? RT_SKILLS.shield.hardness));
    mitigated = Math.min(rawDamage, hardness);
    dRt.reactionCd = RT_CONFIG.reactionCooldownSec;
    shieldBlocked = true;
  }

  const finalDamage = Math.max(0, rawDamage - mitigated);
  defender.hp = Math.max(0, defender.hp - finalDamage);

  let defeated = false;
  if (defender.hp <= 0) {
    defender.hp = 0;
    defender.alive = false;
    defeated = true;
    dRt.windup = null;
    dRt.aiState = 'dead';
    dRt.respawnSec = isPlayerEntity(defender) ? PLAYER_REVIVE_SEC : RT_CONFIG.respawnSec;
  }

  vfx.push({
    id: nextVfxId('hit', nowMs),
    kind: 'hit',
    actorId: attacker.id,
    targetId: defender.id,
    x: defender.x,
    y: defender.y,
    angleRad: Math.atan2(defender.y - attacker.y, defender.x - attacker.x),
    rangeFt: 3.5,
    arcDeg: 360,
    color: isCrit ? '#facc15' : '#ef4444',
    bornMs: nowMs,
    durationMs: isCrit ? 420 : 260,
  });

  if (shieldBlocked) {
    floatingTexts.push({
      x: defender.x,
      y: defender.y - 1.5,
      text: `SHIELD BLOCK -${mitigated}`,
      color: '#38bdf8',
    });
  }

  if (finalDamage > 0 || !shieldBlocked) {
    floatingTexts.push({
      x: defender.x,
      y: defender.y,
      text: isCrit ? `CRIT -${finalDamage}!` : `-${finalDamage}`,
      color: isCrit ? '#facc15' : (isPlayerEntity(defender) ? '#f87171' : '#ffffff'),
    });
  }

  if (defeated) {
    floatingTexts.push({
      x: defender.x,
      y: defender.y + 1.5,
      text: isPlayerEntity(defender) ? 'DOWNED!' : 'DEFEATED!',
      color: '#ef4444',
    });
  }

  return {
    attackerId: attacker.id,
    targetId: defender.id,
    targetName: defender.name || defender.id,
    hit: true,
    critical: isCrit,
    die,
    total,
    effectiveAC,
    mapPenalty,
    flanked,
    shieldBonus,
    degree: degreeRes.degree,
    degreeKey: degreeRes.key,
    rawDamage,
    mitigated,
    damage: finalDamage,
    shieldBlocked,
    hpAfter: defender.hp,
    defeated,
  };
}

// =============================================================================
// 4. Real-Time Skill Trigger Entrypoint
// =============================================================================

/**
 * Executes a real-time PF2e-ORC skill using regenerating Action Pips and a rolling MAP window.
 *
 * @param {object} actor Combatant performing the skill.
 * @param {string} skillId Key in `RT_SKILLS` (`strike` | `cleave` | `shield` | `demoralize` | `surge`).
 * @param {object} [options={}]
 * @param {number} [options.targetX]
 * @param {number} [options.targetY]
 * @param {string} [options.targetId]
 * @param {Array<object>|Map<string, object>} [options.entities]
 * @param {object} [options.scene]
 * @param {number} [options.nowMs]
 * @param {object|Function} [options.rng]
 * @returns {object}
 */
export function triggerRealtimeSkill(
  actor,
  skillId,
  { targetX, targetY, targetId, entities = [], scene = null, nowMs, rng } = {}
) {
  const skill = RT_SKILLS[skillId];
  if (!skill) {
    return { ok: false, reason: 'unknown_skill', skillId, hits: [], vfx: [], floatingTexts: [] };
  }
  if (!actor || typeof actor !== 'object') {
    return { ok: false, reason: 'invalid_actor', skillId, hits: [], vfx: [], floatingTexts: [] };
  }

  const rt = ensureCombatantRtState(actor);
  const ts = Number.isFinite(nowMs) ? nowMs : Date.now();
  const rngObj = normalizeRng(rng);

  if (actor.alive === false || actor.hp <= 0) {
    return { ok: false, reason: 'actor_defeated', skillId, hits: [], vfx: [], floatingTexts: [] };
  }
  if (rt.gcdSec > TIMER_EPS) {
    return {
      ok: false,
      reason: 'gcd_active',
      gcdRemainingSec: rt.gcdSec,
      skillId,
      hits: [],
      vfx: [],
      floatingTexts: [],
    };
  }
  if (rt.pips + TIMER_EPS < skill.costPips) {
    return {
      ok: false,
      reason: 'insufficient_pips',
      requiredPips: skill.costPips,
      currentPips: rt.pips,
      skillId,
      hits: [],
      vfx: [],
      floatingTexts: [],
    };
  }

  const entitiesList = normalizeEntitiesList(entities);
  const walls = Array.isArray(scene?.walls) ? scene.walls : [];
  const explicitTarget = targetId
    ? entitiesList.find((e) => e && e.id === targetId) || null
    : null;

  let aimX = Number.isFinite(targetX) ? targetX : null;
  let aimY = Number.isFinite(targetY) ? targetY : null;
  if (aimX === null || aimY === null) {
    if (explicitTarget && Number.isFinite(explicitTarget.x) && Number.isFinite(explicitTarget.y)) {
      aimX = explicitTarget.x;
      aimY = explicitTarget.y;
    } else {
      const dir = Number.isFinite(rt.facingRad) ? rt.facingRad : 0;
      const dist = skill.rangeFt > 0 ? skill.rangeFt : 5;
      aimX = actor.x + Math.cos(dir) * dist;
      aimY = actor.y + Math.sin(dir) * dist;
    }
  }

  if (Math.hypot(aimX - actor.x, aimY - actor.y) > 1e-6) {
    rt.facingRad = Math.atan2(aimY - actor.y, aimX - actor.x);
  }
  const angleRad = rt.facingRad;

  // Spend Action Pips & set short GCD
  rt.pips = Math.max(0, rt.pips - skill.costPips);
  rt.gcdSec = skill.gcdSec ?? 0.25;
  rt.oocSec = 0;

  let mapPenalty = 0;
  if (skill.isAttack) {
    mapPenalty = getMapPenalty(rt.mapCount, rt.agile);
    rt.mapCount += 1;
    rt.mapDecaySec = RT_CONFIG.mapWindowSec;
  }

  const vfx = [];
  const floatingTexts = [];
  const hits = [];

  if (skill.kind === 'melee' || skill.kind === 'cleave') {
    const vfxKind = skill.kind === 'cleave' ? 'cleave' : 'slash';
    vfx.push({
      id: nextVfxId(vfxKind, ts),
      kind: vfxKind,
      actorId: actor.id,
      x: actor.x,
      y: actor.y,
      angleRad,
      rangeFt: skill.rangeFt,
      arcDeg: skill.arcDeg,
      color: skill.color,
      bornMs: ts,
      durationMs: skill.kind === 'cleave' ? 380 : 280,
    });

    for (let i = 0; i < entitiesList.length; i++) {
      const target = entitiesList[i];
      if (!target || target.id === actor.id) continue;
      if (!areOpponents(actor, target)) continue;
      ensureCombatantRtState(target);
      if (target.alive === false || target.hp <= 0) continue;

      const targetRadiusFt = Number.isFinite(target.radiusFt) ? target.radiusFt : 2.5;
      if (!isPointInAttackArc(actor.x, actor.y, angleRad, skill.rangeFt, skill.arcDeg, target.x, target.y, targetRadiusFt)) {
        continue;
      }
      if (!isPointVisible(actor.x, actor.y, target.x, target.y, skill.rangeFt + targetRadiusFt + 1, walls)) {
        continue;
      }

      const outcome = resolveMeleeStrike({
        attacker: actor,
        defender: target,
        entitiesList,
        mapPenalty,
        damageBonusDice: skill.damageBonusDice || 0,
        nowMs: ts,
        rngObj,
        vfx,
        floatingTexts,
      });
      hits.push(outcome);
    }
  } else if (skill.kind === 'defense') {
    rt.shieldUpSec = skill.durationSec;
    rt.shieldHardness = Math.max(rt.shieldHardness || 0, skill.hardness);

    vfx.push({
      id: nextVfxId('shield', ts),
      kind: 'shield',
      actorId: actor.id,
      x: actor.x,
      y: actor.y,
      angleRad,
      rangeFt: 4.0,
      arcDeg: 360,
      color: skill.color,
      bornMs: ts,
      durationMs: 450,
    });
    floatingTexts.push({
      x: actor.x,
      y: actor.y,
      text: `SHIELD UP (+${skill.acBonus} AC)`,
      color: skill.color,
    });
  } else if (skill.kind === 'debuff') {
    let chosenTarget = null;
    if (
      explicitTarget
      && explicitTarget.alive !== false
      && explicitTarget.hp > 0
      && areOpponents(actor, explicitTarget)
      && isPointVisible(actor.x, actor.y, explicitTarget.x, explicitTarget.y, skill.rangeFt, walls)
    ) {
      chosenTarget = explicitTarget;
    } else {
      let bestScore = Infinity;
      for (let i = 0; i < entitiesList.length; i++) {
        const cand = entitiesList[i];
        if (!cand || cand.id === actor.id) continue;
        if (!areOpponents(actor, cand)) continue;
        ensureCombatantRtState(cand);
        if (cand.alive === false || cand.hp <= 0) continue;

        const distFromActor = Math.hypot(cand.x - actor.x, cand.y - actor.y);
        if (distFromActor > skill.rangeFt + 1e-6) continue;
        if (!isPointVisible(actor.x, actor.y, cand.x, cand.y, skill.rangeFt, walls)) continue;

        const score = Math.hypot(cand.x - aimX, cand.y - aimY);
        if (score < bestScore) {
          bestScore = score;
          chosenTarget = cand;
        }
      }
    }

    vfx.push({
      id: nextVfxId('demoralize', ts),
      kind: 'demoralize',
      actorId: actor.id,
      targetId: chosenTarget ? chosenTarget.id : null,
      x: chosenTarget ? chosenTarget.x : actor.x,
      y: chosenTarget ? chosenTarget.y : actor.y,
      angleRad: chosenTarget ? Math.atan2(chosenTarget.y - actor.y, chosenTarget.x - actor.x) : angleRad,
      rangeFt: skill.rangeFt,
      arcDeg: 360,
      color: skill.color,
      bornMs: ts,
      durationMs: 500,
    });

    if (chosenTarget) {
      const tRt = ensureCombatantRtState(chosenTarget);
      const die = rollD20(rngObj);
      const intimMod = (rt.intimidationBonus ?? 6) - Math.max(0, Math.trunc(rt.frightened || 0));
      const willDC = Math.max(10, (tRt.willDC ?? 14) - Math.max(0, Math.trunc(tRt.frightened || 0)));
      const deg = evaluateDegreeOfSuccess(die, die + intimMod, willDC);

      let appliedValue = 0;
      if (deg.degree === DEGREE_OF_SUCCESS.CRITICAL_SUCCESS) {
        appliedValue = 2;
      } else if (deg.degree === DEGREE_OF_SUCCESS.SUCCESS) {
        appliedValue = 1;
      }

      if (appliedValue > 0) {
        tRt.frightened = Math.max(tRt.frightened || 0, appliedValue);
        tRt.frightenedSec = Math.max(tRt.frightenedSec || 0, skill.durationSec);
        tRt.oocSec = 0;
        floatingTexts.push({
          x: chosenTarget.x,
          y: chosenTarget.y,
          text: `FRIGHTENED ${appliedValue}${appliedValue >= 2 ? '!' : ''}`,
          color: skill.color,
        });
      } else {
        floatingTexts.push({
          x: chosenTarget.x,
          y: chosenTarget.y,
          text: 'RESISTED',
          color: '#94a3b8',
        });
      }

      hits.push({
        targetId: chosenTarget.id,
        targetName: chosenTarget.name || chosenTarget.id,
        die,
        total: die + intimMod,
        dc: willDC,
        degree: deg.degree,
        degreeKey: deg.key,
        frightenedApplied: appliedValue,
      });
    } else {
      floatingTexts.push({
        x: actor.x,
        y: actor.y,
        text: 'NO TARGET',
        color: '#94a3b8',
      });
    }
  } else if (skill.kind === 'heal') {
    const healRoll = rollDice(skill.healFormula, rngObj);
    const healAmount = Math.max(1, healRoll.total);

    vfx.push({
      id: nextVfxId('heal', ts),
      kind: 'heal',
      actorId: actor.id,
      x: actor.x,
      y: actor.y,
      angleRad,
      rangeFt: skill.rangeFt,
      arcDeg: 360,
      color: skill.color,
      bornMs: ts,
      durationMs: 550,
    });

    const healedIds = new Set();
    const candidates = [actor, ...entitiesList];

    for (let i = 0; i < candidates.length; i++) {
      const ally = candidates[i];
      if (!ally || healedIds.has(ally.id)) continue;
      if (!areAllies(actor, ally)) continue;
      ensureCombatantRtState(ally);
      if (ally.alive === false || ally.hp <= 0) continue;

      if (ally.id !== actor.id) {
        const dist = Math.hypot(ally.x - actor.x, ally.y - actor.y);
        if (dist > skill.rangeFt + 1e-6) continue;
        if (!isPointVisible(actor.x, actor.y, ally.x, ally.y, skill.rangeFt, walls)) continue;
      }

      healedIds.add(ally.id);
      const before = ally.hp;
      ally.hp = Math.min(ally.maxHp, ally.hp + healAmount);
      const actual = ally.hp - before;

      floatingTexts.push({
        x: ally.x,
        y: ally.y,
        text: `+${actual > 0 ? actual : healAmount} HP`,
        color: skill.color,
      });

      hits.push({
        targetId: ally.id,
        targetName: ally.name || ally.id,
        healed: actual,
        rolled: healAmount,
        hpAfter: ally.hp,
        maxHp: ally.maxHp,
      });
    }
  }

  return {
    ok: true,
    skillId: skill.id,
    skillName: skill.name,
    actorId: actor.id,
    costPips: skill.costPips,
    pipsRemaining: rt.pips,
    mapPenalty,
    mapCount: rt.mapCount,
    angleRad,
    hits,
    vfx,
    floatingTexts,
  };
}

// =============================================================================
// 5. Autonomous 20 Hz Real-Time Shard Stepper
// =============================================================================

/**
 * Advances all real-time combat timers, passive recovery, respawns, telegraphs,
 * and autonomous Monster AI for one simulation tick (designed for 20 Hz, `dtSec = 0.05`).
 *
 * @param {object|null} scene Scene descriptor containing `walls`, `obstacles`, `widthFt`, `heightFt`, `safeSpawn`.
 * @param {Array<object>|Map<string, object>} entitiesList Active entities in the shard.
 * @param {number} [dtSec=0.05] Elapsed simulation delta in seconds.
 * @param {number} [nowMs] Current epoch timestamp in ms.
 * @param {object|Function} [rng] Optional deterministic RNG.
 * @returns {{ vfxEvents: Array<object>, floatingTexts: Array<object>, telegraphs: Array<object>, mutated: boolean }}
 */
export function stepRealtimeShard(scene, entitiesList, dtSec = 0.05, nowMs, rng) {
  const dt = Math.max(0, Math.min(0.5, Number.isFinite(dtSec) ? dtSec : 0.05));
  const ts = Number.isFinite(nowMs) ? nowMs : Date.now();
  const rngObj = normalizeRng(rng);

  const entities = normalizeEntitiesList(entitiesList);
  const walls = Array.isArray(scene?.walls) ? scene.walls : [];
  const obstacles = Array.isArray(scene?.obstacles) ? scene.obstacles : [];
  const bounds = scene && Number.isFinite(scene.widthFt) && Number.isFinite(scene.heightFt)
    ? { widthFt: scene.widthFt, heightFt: scene.heightFt }
    : null;

  const vfxEvents = [];
  const floatingTexts = [];
  const telegraphs = [];
  let mutated = false;

  const alivePlayers = [];
  const aliveHostiles = [];

  // Pass 1: Regenerate pips, decay timers, handle revives/respawns, and partition entities
  for (let i = 0; i < entities.length; i++) {
    const ent = entities[i];
    if (!ent || typeof ent !== 'object') continue;
    const rt = ensureCombatantRtState(ent);
    const isPlayer = isPlayerEntity(ent);
    const isHostile = isHostileEntity(ent);

    if (ent.alive === false || ent.hp <= 0) {
      ent.alive = false;
      ent.hp = 0;
      rt.windup = null;
      rt.aiState = 'dead';

      if (rt.respawnSec <= 0) {
        rt.respawnSec = isPlayer ? PLAYER_REVIVE_SEC : RT_CONFIG.respawnSec;
      }

      if (dt > 0) {
        const nextRespawn = rt.respawnSec - dt;
        rt.respawnSec = nextRespawn <= TIMER_EPS ? 0 : nextRespawn;
        mutated = true;

        if (rt.respawnSec <= 0) {
          ent.alive = true;
          ent.hp = ent.maxHp;
          rt.pips = rt.maxPips;
          rt.mapCount = 0;
          rt.mapDecaySec = 0;
          rt.gcdSec = 0;
          rt.reactionCd = 0;
          rt.shieldUpSec = 0;
          rt.frightened = 0;
          rt.frightenedSec = 0;
          rt.windup = null;
          rt.aiState = 'idle';
          rt.oocSec = 0;
          rt._regenAccum = 0;

          if (isPlayer) {
            ent.x = Number.isFinite(scene?.safeSpawn?.x) ? scene.safeSpawn.x : rt.homeX;
            ent.y = Number.isFinite(scene?.safeSpawn?.y) ? scene.safeSpawn.y : rt.homeY;
            floatingTexts.push({ x: ent.x, y: ent.y, text: 'REVIVED', color: '#4ade80' });
            vfxEvents.push({
              id: nextVfxId('heal', ts),
              kind: 'heal',
              actorId: ent.id,
              x: ent.x,
              y: ent.y,
              angleRad: 0,
              rangeFt: 6,
              arcDeg: 360,
              color: '#4ade80',
              bornMs: ts,
              durationMs: 550,
            });
          } else {
            ent.x = rt.homeX;
            ent.y = rt.homeY;
            floatingTexts.push({ x: ent.x, y: ent.y, text: 'RESPAWNED', color: '#f97316' });
          }
        }
      }
      continue;
    }

    if (dt > 0) {
      // Smooth Action Pip regeneration
      if (rt.pips < rt.maxPips) {
        const nextPips = rt.pips + dt / RT_CONFIG.pipRegenSec;
        rt.pips = (rt.maxPips - nextPips) <= TIMER_EPS ? rt.maxPips : nextPips;
        mutated = true;
      }

      // Global cooldown decay
      if (rt.gcdSec > 0) {
        const next = rt.gcdSec - dt;
        rt.gcdSec = next <= TIMER_EPS ? 0 : next;
        mutated = true;
      }

      // Rolling MAP window decay & reset
      if (rt.mapDecaySec > 0) {
        const next = rt.mapDecaySec - dt;
        if (next <= TIMER_EPS) {
          rt.mapDecaySec = 0;
          rt.mapCount = 0;
        } else {
          rt.mapDecaySec = next;
        }
        mutated = true;
      } else if (rt.mapCount > 0) {
        rt.mapCount = 0;
        mutated = true;
      }

      // Raised Shield duration decay
      if (rt.shieldUpSec > 0) {
        const next = rt.shieldUpSec - dt;
        rt.shieldUpSec = next <= TIMER_EPS ? 0 : next;
        mutated = true;
      }

      // Frightened debuff decay
      if (rt.frightenedSec > 0) {
        const next = rt.frightenedSec - dt;
        if (next <= TIMER_EPS) {
          rt.frightenedSec = 0;
          rt.frightened = 0;
        } else {
          rt.frightenedSec = next;
        }
        mutated = true;
      } else if (rt.frightened > 0) {
        rt.frightened = 0;
        mutated = true;
      }

      // Reaction cooldown decay (Shield Block)
      if (rt.reactionCd > 0) {
        const next = rt.reactionCd - dt;
        rt.reactionCd = next <= TIMER_EPS ? 0 : next;
        mutated = true;
      }
    }

    if (isPlayer) {
      alivePlayers.push(ent);
    } else if (isHostile) {
      aliveHostiles.push(ent);
    }
  }

  // Pass 2: Autonomous Monster AI (Windup Telegraphs, LoS Aggro, Boundary Chase, Leashing)
  const aggroRangeFt = RT_CONFIG.aggroRangeFt;
  const aggroRangeSq = aggroRangeFt * aggroRangeFt;
  const leashRangeFt = RT_CONFIG.leashRangeFt;

  for (let i = 0; i < aliveHostiles.length; i++) {
    const m = aliveHostiles[i];
    const rt = m.rt;

    // 2A. Active Windup Telegraph & Execution
    if (rt.windup) {
      rt.aiState = 'windup';
      rt.windup.elapsed += dt;
      mutated = true;

      const duration = Math.max(0.05, rt.windup.duration || RT_CONFIG.monsterWindupSec);
      if (rt.windup.elapsed + TIMER_EPS < duration) {
        telegraphs.push({
          id: rt.windup.id,
          entityId: m.id,
          x: m.x,
          y: m.y,
          angleRad: rt.windup.angleRad,
          rangeFt: rt.windup.rangeFt,
          arcDeg: rt.windup.arcDeg,
          progress: Math.max(0, Math.min(1, rt.windup.elapsed / duration)),
          color: '#ef4444',
        });
        continue;
      }

      // Windup completed -> execute telegraphed cone strike!
      const w = rt.windup;
      rt.windup = null;
      rt.aiState = 'engaged';

      const mapPenalty = getMapPenalty(rt.mapCount, rt.agile);
      rt.mapCount += 1;
      rt.mapDecaySec = RT_CONFIG.mapWindowSec;

      vfxEvents.push({
        id: nextVfxId('slash', ts),
        kind: 'slash',
        actorId: m.id,
        x: m.x,
        y: m.y,
        angleRad: w.angleRad,
        rangeFt: w.rangeFt,
        arcDeg: w.arcDeg,
        color: '#ef4444',
        bornMs: ts,
        durationMs: 320,
      });

      let anyPlayerHit = false;
      for (let pIdx = 0; pIdx < alivePlayers.length; pIdx++) {
        const p = alivePlayers[pIdx];
        if (p.alive === false || p.hp <= 0) continue;
        const pRadius = Number.isFinite(p.radiusFt) ? p.radiusFt : 2.5;
        if (!isPointInAttackArc(m.x, m.y, w.angleRad, w.rangeFt, w.arcDeg, p.x, p.y, pRadius)) {
          continue;
        }
        if (!isPointVisible(m.x, m.y, p.x, p.y, w.rangeFt + pRadius + 1, walls)) {
          continue;
        }
        anyPlayerHit = true;
        resolveMeleeStrike({
          attacker: m,
          defender: p,
          entitiesList: entities,
          mapPenalty,
          damageBonusDice: 0,
          nowMs: ts,
          rngObj,
          vfx: vfxEvents,
          floatingTexts,
        });
      }

      if (!anyPlayerHit) {
        const origTarget = w.targetId ? alivePlayers.find((p) => p.id === w.targetId) : null;
        floatingTexts.push({
          x: origTarget ? origTarget.x : m.x + Math.cos(w.angleRad) * (w.rangeFt * 0.6),
          y: origTarget ? origTarget.y : m.y + Math.sin(w.angleRad) * (w.rangeFt * 0.6),
          text: 'DODGED!',
          color: '#38bdf8',
        });
      }
      continue;
    }

    // 2B. Leash check (prevent infinite kiting across the shard)
    const distFromHome = Math.hypot(m.x - rt.homeX, m.y - rt.homeY);
    if (distFromHome > leashRangeFt) {
      rt.aiState = 'leash';
    }

    if (rt.aiState === 'leash') {
      if (distFromHome <= 3.0) {
        rt.aiState = 'idle';
      } else if (dt > 0) {
        const angleHome = Math.atan2(rt.homeY - m.y, rt.homeX - m.x);
        const stepDist = Math.min(distFromHome, RT_CONFIG.monsterSpeedFtPerSec * 1.15 * dt);
        const desiredX = m.x + Math.cos(angleHome) * stepDist;
        const desiredY = m.y + Math.sin(angleHome) * stepDist;
        const res = resolveBoundaryCollision(
          m.x, m.y, desiredX, desiredY,
          m.radiusFt || 2.5,
          walls, obstacles, bounds
        );
        rt.facingRad = angleHome;
        if (Math.abs(res.x - m.x) > 1e-4 || Math.abs(res.y - m.y) > 1e-4) {
          m.x = Number(res.x.toFixed(3));
          m.y = Number(res.y.toFixed(3));
          mutated = true;
        }
      }
      continue;
    }

    // 2C. Scan for nearest alive player within aggroRangeFt WITH true Line of Sight
    let nearestTarget = null;
    let bestDistSq = aggroRangeSq;

    for (let pIdx = 0; pIdx < alivePlayers.length; pIdx++) {
      const p = alivePlayers[pIdx];
      if (p.alive === false || p.hp <= 0) continue;
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const dSq = dx * dx + dy * dy;
      if (dSq > bestDistSq) continue;
      if (!isPointVisible(m.x, m.y, p.x, p.y, aggroRangeFt, walls)) continue;

      bestDistSq = dSq;
      nearestTarget = p;
    }

    if (nearestTarget) {
      const dist = Math.sqrt(bestDistSq);
      const angleToTarget = Math.atan2(nearestTarget.y - m.y, nearestTarget.x - m.x);
      rt.facingRad = angleToTarget;
      rt.oocSec = 0;
      if (dist <= 16.0) {
        nearestTarget.rt.oocSec = 0;
      }

      if (dist <= MONSTER_MELEE_START_FT && rt.pips + TIMER_EPS >= 1 && rt.gcdSec <= TIMER_EPS) {
        // Initiate visible crimson attack telegraph so players can dodge or Raise Shield!
        rt.pips = Math.max(0, rt.pips - 1);
        rt.gcdSec = 0.2;
        rt.aiState = 'windup';
        rt.windup = {
          id: nextVfxId('telegraph', ts),
          targetId: nearestTarget.id,
          angleRad: angleToTarget,
          rangeFt: 8.5,
          arcDeg: 110,
          elapsed: 0,
          duration: RT_CONFIG.monsterWindupSec,
        };
        telegraphs.push({
          id: rt.windup.id,
          entityId: m.id,
          x: m.x,
          y: m.y,
          angleRad: rt.windup.angleRad,
          rangeFt: rt.windup.rangeFt,
          arcDeg: rt.windup.arcDeg,
          progress: 0,
          color: '#ef4444',
        });
        mutated = true;
      } else if (dist > MONSTER_CHASE_THRESHOLD_FT && dt > 0) {
        // Smooth boundary-aware pursuit toward target
        const maxStep = RT_CONFIG.monsterSpeedFtPerSec * dt;
        const moveDist = Math.min(maxStep, Math.max(0, dist - MONSTER_STOP_DIST_FT));
        if (moveDist > 1e-4) {
          const desiredX = m.x + Math.cos(angleToTarget) * moveDist;
          const desiredY = m.y + Math.sin(angleToTarget) * moveDist;
          const res = resolveBoundaryCollision(
            m.x, m.y, desiredX, desiredY,
            m.radiusFt || 2.5,
            walls, obstacles, bounds
          );
          if (Math.abs(res.x - m.x) > 1e-4 || Math.abs(res.y - m.y) > 1e-4) {
            m.x = Number(res.x.toFixed(3));
            m.y = Number(res.y.toFixed(3));
            mutated = true;
          }
        }
        rt.aiState = 'chase';
      } else {
        rt.aiState = 'engaged';
      }
    } else if (distFromHome > 2.0 && dt > 0) {
      // No target in sight -> calmly return to home patrol anchor
      const angleHome = Math.atan2(rt.homeY - m.y, rt.homeX - m.x);
      const stepDist = Math.min(distFromHome, RT_CONFIG.monsterSpeedFtPerSec * 0.7 * dt);
      const desiredX = m.x + Math.cos(angleHome) * stepDist;
      const desiredY = m.y + Math.sin(angleHome) * stepDist;
      const res = resolveBoundaryCollision(
        m.x, m.y, desiredX, desiredY,
        m.radiusFt || 2.5,
        walls, obstacles, bounds
      );
      rt.facingRad = angleHome;
      rt.aiState = 'return';
      if (Math.abs(res.x - m.x) > 1e-4 || Math.abs(res.y - m.y) > 1e-4) {
        m.x = Number(res.x.toFixed(3));
        m.y = Number(res.y.toFixed(3));
        mutated = true;
      }
    } else {
      rt.aiState = 'idle';
    }
  }

  // Pass 3: Passive Out-of-Combat Player Recovery
  if (dt > 0) {
    for (let i = 0; i < alivePlayers.length; i++) {
      const p = alivePlayers[i];
      if (p.alive === false || p.hp <= 0) continue;
      const rt = p.rt;
      rt.oocSec += dt;

      if (p.hp < p.maxHp && rt.oocSec >= OOC_REGEN_DELAY_SEC) {
        rt._regenAccum += dt * OOC_HP_REGEN_PER_SEC;
        if (rt._regenAccum >= 1) {
          const heal = Math.floor(rt._regenAccum);
          rt._regenAccum -= heal;
          const nextHp = Math.min(p.maxHp, p.hp + heal);
          if (nextHp !== p.hp) {
            p.hp = nextHp;
            mutated = true;
          }
        }
      } else if (p.hp >= p.maxHp) {
        rt._regenAccum = 0;
      }
    }
  }

  return {
    vfxEvents,
    floatingTexts,
    telegraphs,
    mutated,
  };
}

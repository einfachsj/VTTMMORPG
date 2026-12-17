/**
 * AETHERFALL // Pathfinder 2E (Remaster) 3-Action Combat Engine, Tactical AI & Simulator
 * Authoritative, deterministic (injectable RNG), Gridless Feet compliant!
 * Supports: Initiative, 3-Action Turns, MAP, Flanking, Cover, Strikes (Deadly/Fatal),
 * Spells, Skill Actions, IWR (Immunity/Weakness/Resistance), Shield Block,
 * Persistent Damage, Dying/Wounded/Doomed/Recovery Checks, Hero Points & Monte-Carlo AI Sim!
 */

import { DEGREE_OF_SUCCESS, SIZE_METRICS } from './constants.js';
import {
  performCheck,
  performFlatCheck,
  rollDice,
  computeMAP,
  computeRangePenalty,
  createModifier,
  createMulberry32,
  createDefaultRng,
} from './math.js';
import {
  applyCondition,
  removeCondition,
  getActionsAtStartOfTurn,
  reduceConditionsAtEndOfTurn,
  collectConditionModifiers,
  getConditionValue,
  hasCondition,
} from './conditions.js';
import { computeCharacterStats, ICONIC_PRESETS } from './character-engine.js';
import { getCreatureById } from './bestiary.js';
import { SPELLS, resolveHeightenedDamage, applyBasicSaveDamage, rollSpellHealing } from './spells.js';
import { executeSkillAction } from './skills.js';

// =============================================================================
// 1. Combatant Constructors (from Player Character OR Bestiary Creature)
// =============================================================================

export function combatantFromCharacter(char, { id, team = 'party', x = 30, y = 50, color = '#d4a64a' } = {}) {
  const stats = computeCharacterStats(char);
  return {
    id: id || char.id || `pc-${Math.random().toString(36).slice(2, 8)}`,
    name: char.name,
    kind: 'pc',
    team,
    level: stats.level,
    size: stats.size,
    radiusFt: stats.radiusFt,
    x,
    y,
    color,
    hp: stats.hp,
    maxHp: stats.maxHp,
    tempHp: stats.tempHp,
    ac: stats.ac,
    perception: stats.perception,
    initiativeMod: stats.initiative,
    speedFt: stats.speedFt,
    saves: {
      fortitude: stats.saves.fortitude.total,
      reflex: stats.saves.reflex.total,
      will: stats.saves.will.total,
    },
    skills: Object.fromEntries(Object.entries(stats.skills).map(([k, v]) => [k, v.total])),
    strikes: stats.strikes,
    spells: char.spells || [],
    spellDC: stats.spellcasting?.dc || stats.classDC,
    spellAttack: stats.spellcasting?.attack || 0,
    shield: stats.shield ? { ...stats.shield } : null,
    heroPoints: stats.heroPoints,
    classId: char.classId,
    subclassId: char.subclassId,
    feats: char.feats || [],
    resistances: {},
    weaknesses: {},
    immunities: [],
    conditions: [...(char.conditions || [])],
    actionsLeft: 3,
    reactionsLeft: 1,
    attacksMadeThisTurn: 0,
    flourishUsedThisTurn: false,
    hasReactiveStrike: char.classId === 'fighter',
    role: stats.class.role === 'caster' ? 'artillery' : 'brute',
    alive: true,
    initiative: 0,
  };
}

export function combatantFromCreature(creatureId, { id, team = 'enemy', x = 80, y = 50, adjustment = 'normal', suffix = '' } = {}) {
  const c = getCreatureById(creatureId, adjustment);
  if (!c) throw new Error(`Unknown creature: ${creatureId}`);
  const sizeM = SIZE_METRICS[c.size] || SIZE_METRICS.medium;
  return {
    id: id || `${creatureId}-${Math.random().toString(36).slice(2, 7)}`,
    creatureId,
    name: suffix ? `${c.name} ${suffix}` : c.name,
    kind: 'npc',
    team,
    level: c.level,
    size: c.size,
    radiusFt: sizeM.radiusFt,
    x,
    y,
    color: c.color || '#ef4444',
    hp: c.hp,
    maxHp: c.hp,
    tempHp: 0,
    ac: c.ac,
    perception: c.perception,
    initiativeMod: c.perception,
    speedFt: c.speedFt,
    saves: { ...c.saves },
    skills: { athletics: c.level + 6, intimidation: c.level + 5, acrobatics: c.level + 5, deception: c.level + 4, medicine: c.level + 3 },
    strikes: c.strikes.map((s) => ({
      name: s.name,
      attackBonus: s.bonus,
      damageFormula: s.damage,
      damageType: s.type,
      traits: s.traits || [],
      reachFt: s.reachFt || 5,
      rangeFt: s.rangeFt || 0,
      ranged: Boolean(s.rangeFt && !s.reachFt),
      deadlyDie: s.deadlyDie || null,
      fatalDie: s.fatalDie || null,
    })),
    spells: c.spells || [],
    spellDC: 16 + Math.max(0, c.level),
    spellAttack: 7 + Math.max(0, c.level),
    shield: null,
    heroPoints: 0,
    resistances: { ...(c.resistances || {}) },
    weaknesses: { ...(c.weaknesses || {}) },
    immunities: [...(c.immunities || [])],
    conditions: [...(c.conditions || [])],
    actionsLeft: 3,
    reactionsLeft: 1,
    attacksMadeThisTurn: 0,
    flourishUsedThisTurn: false,
    hasReactiveStrike: c.role === 'boss' || c.level >= 4,
    role: c.role || 'brute',
    alive: true,
    initiative: 0,
  };
}

// =============================================================================
// 2. Gridless Distance, Reach & Flanking Helpers (self-contained for pure combat)
// =============================================================================

export function edgeDistanceFt(a, b) {
  const centerDist = Math.hypot((a.x || 0) - (b.x || 0), (a.y || 0) - (b.y || 0));
  return Math.max(0, centerDist - ((a.radiusFt || 2.5) + (b.radiusFt || 2.5)));
}

export function isFlankedBy(target, attacker, allCombatants) {
  if (!target || !attacker || target.team === attacker.team) return false;
  const ax = attacker.x - target.x;
  const ay = attacker.y - target.y;
  const alen = Math.hypot(ax, ay);
  if (alen < 0.01) return false;
  const reachA = attacker.strikes?.[0]?.reachFt || 5;
  if (edgeDistanceFt(attacker, target) > reachA + 0.5) return false;

  for (const ally of allCombatants) {
    if (ally.id === attacker.id || ally.team !== attacker.team || !ally.alive || ally.hp <= 0) continue;
    if (hasCondition(ally.conditions, 'unconscious') || hasCondition(ally.conditions, 'restrained')) continue;
    const reachAlly = ally.strikes?.[0]?.reachFt || 5;
    if (edgeDistanceFt(ally, target) > reachAlly + 0.5) continue;
    const bx = ally.x - target.x;
    const by = ally.y - target.y;
    const blen = Math.hypot(bx, by);
    if (blen < 0.01) continue;
    // Dot product <= -0.866 corresponds to >= 150 degrees opposite sides!
    const cosAngle = (ax * bx + ay * by) / (alen * blen);
    if (cosAngle <= -0.866) return true;
  }
  return false;
}

// =============================================================================
// 3. Damage, IWR (Immunities/Weaknesses/Resistances), Shield Block & Dying
// =============================================================================

export function applyDamageToCombatant(target, { rawDamage, damageType = 'slashing', isCrit = false, nonlethal = false, useShieldBlock = true } = {}) {
  const events = [];
  if (target.immunities?.includes(damageType)) {
    events.push(`${target.name} ist immun gegen ${damageType} (0 Schaden).`);
    return { applied: 0, shieldAbsorbed: 0, killed: false, events };
  }

  let dmg = Math.max(0, Math.trunc(rawDamage));

  // Weakness (applies before Resistance in PF2e!)
  const weakness = target.weaknesses?.[damageType] || 0;
  if (weakness > 0 && dmg > 0) {
    dmg += weakness;
    events.push(`Schwäche (${damageType} +${weakness})`);
  }

  // Resistance (highest matching: specific type vs 'physical' vs 'all')
  const physicalTypes = new Set(['bludgeoning', 'piercing', 'slashing']);
  const resSpecific = target.resistances?.[damageType] || 0;
  const resPhys = physicalTypes.has(damageType) ? (target.resistances?.physical || 0) : 0;
  const resAll = target.resistances?.all || 0;
  const res = Math.max(resSpecific, resPhys, resAll);
  if (res > 0) {
    dmg = Math.max(0, dmg - res);
    events.push(`Resistenz (-${res})`);
  }

  // Shield Block Reaction (if shield raised, intact, reaction left)
  let shieldAbsorbed = 0;
  if (useShieldBlock && dmg > 0 && target.shield && target.shield.currentHp > target.shield.bt && target.reactionsLeft > 0 && hasCondition(target.conditions, 'shield-raised')) {
    const hardness = target.shield.hardness || 5;
    shieldAbsorbed = Math.min(dmg, hardness);
    const overflow = Math.max(0, dmg - hardness);
    target.shield.currentHp = Math.max(0, target.shield.currentHp - overflow);
    target.reactionsLeft -= 1;
    dmg = overflow;
    events.push(`🛡️ Shield Block (Hardness ${hardness}, Schild HP ${target.shield.currentHp}/${target.shield.maxHp})`);
  }

  // Temp HP first, then HP
  let remaining = dmg;
  if (target.tempHp > 0 && remaining > 0) {
    const absorbed = Math.min(target.tempHp, remaining);
    target.tempHp -= absorbed;
    remaining -= absorbed;
  }

  const prevHp = target.hp;
  target.hp = Math.max(0, target.hp - remaining);

  let killed = false;
  if (target.hp === 0 && prevHp > 0) {
    if (target.kind === 'npc') {
      target.alive = false;
      target.conditions = applyCondition(target.conditions, 'unconscious');
      killed = true;
      events.push(`💀 ${target.name} besiegt!`);
    } else {
      // PC Dying Rules: Dying 1 + Wounded (or 2 + Wounded on Crit!)
      const wounded = getConditionValue(target.conditions, 'wounded');
      const doomed = getConditionValue(target.conditions, 'doomed');
      const dieThreshold = (target.feats?.includes('diehard') ? 5 : 4) - doomed;
      const incomingDying = (isCrit ? 2 : 1) + wounded;
      if (nonlethal) {
        target.conditions = applyCondition(target.conditions, 'unconscious');
        events.push(`${target.name} fällt bewusstlos (Nonlethal).`);
      } else {
        target.conditions = applyCondition(target.conditions, 'dying', { value: incomingDying });
        const curDying = getConditionValue(target.conditions, 'dying');
        if (curDying >= dieThreshold) {
          target.alive = false;
          killed = true;
          events.push(`💀 ${target.name} erreicht Dying ${curDying} (>= ${dieThreshold}) und stirbt!`);
        } else {
          events.push(`🩸 ${target.name} fällt auf 0 HP → Dying ${curDying}!`);
        }
      }
    }
  } else if (target.hp === 0 && prevHp === 0 && target.kind === 'pc' && remaining > 0) {
    const cur = getConditionValue(target.conditions, 'dying');
    const inc = isCrit ? 2 : 1;
    target.conditions = applyCondition(target.conditions, 'dying', { value: cur + inc });
    const nextDying = getConditionValue(target.conditions, 'dying');
    const dieThreshold = (target.feats?.includes('diehard') ? 5 : 4) - getConditionValue(target.conditions, 'doomed');
    if (nextDying >= dieThreshold) {
      target.alive = false;
      killed = true;
      events.push(`💀 ${target.name} stirbt bei Dying ${nextDying}!`);
    }
  }

  return { applied: remaining, shieldAbsorbed, killed, events };
}

export function applyHealingToCombatant(target, amount) {
  if (!target.alive) return 0;
  const heal = Math.max(0, Math.trunc(amount));
  const wasDying = hasCondition(target.conditions, 'dying');
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + heal);
  if (wasDying && target.hp > 0) {
    target.conditions = removeCondition(target.conditions, 'dying');
    target.conditions = removeCondition(target.conditions, 'unconscious');
    const curWounded = getConditionValue(target.conditions, 'wounded');
    target.conditions = applyCondition(target.conditions, 'wounded', { value: curWounded + 1 });
  }
  return target.hp - before;
}

// =============================================================================
// 4. Encounter State Machine (Start, Turn Loop, Actions, End Turn)
// =============================================================================

export function createEncounter({ id, combatants = [], seed = 20261217, sceneId = 'ironspire_arena' } = {}) {
  const rng = createMulberry32(seed);
  const list = combatants.map((c) => structuredClone(c));

  for (const c of list) {
    const die = rng.rollDie(20);
    c.initiative = die + (c.initiativeMod || c.perception || 0);
    c.initiativeRoll = die;
  }

  // Sort highest initiative first; PF2e tie-break: NPC/Enemy wins ties or higher perception
  list.sort((a, b) => {
    if (b.initiative !== a.initiative) return b.initiative - a.initiative;
    if (a.kind !== b.kind) return a.kind === 'npc' ? -1 : 1;
    return (b.perception || 0) - (a.perception || 0);
  });

  const enc = {
    id: id || `enc-${Date.now()}`,
    sceneId,
    seed,
    round: 1,
    turnIndex: 0,
    status: 'active',
    winner: null,
    forcedNextDie: null,
    combatants: list,
    log: [{ round: 1, type: 'system', text: `⚔️ Kampf gestartet! Initiative: ${list.map((c) => `${c.name} (${c.initiative})`).join(', ')}` }],
    telemetry: { totalActions: 0, strikes: 0, hits: 0, crits: 0, totalDamage: 0, totalHealing: 0, spellsCast: 0 },
  };

  startCurrentTurn(enc, rng);
  return { encounter: enc, rng };
}

export function getActiveCombatant(enc) {
  return enc.combatants[enc.turnIndex] || null;
}

export function checkEncounterWinner(enc) {
  const teamsAlive = new Set(enc.combatants.filter((c) => c.alive && c.hp > 0).map((c) => c.team));
  if (teamsAlive.size <= 1) {
    enc.status = 'completed';
    enc.winner = [...teamsAlive][0] || 'draw';
    enc.log.push({ round: enc.round, type: 'victory', text: `🏆 Kampf beendet! Sieger: ${enc.winner.toUpperCase()} nach ${enc.round} Runden.` });
    return enc.winner;
  }
  return null;
}

export function startCurrentTurn(enc, rng = createDefaultRng()) {
  const actor = getActiveCombatant(enc);
  if (!actor || !actor.alive) return;

  actor.attacksMadeThisTurn = 0;
  actor.flourishUsedThisTurn = false;

  // Dying Recovery Check at start of turn!
  if (hasCondition(actor.conditions, 'dying')) {
    const dying = getConditionValue(actor.conditions, 'dying');
    const doomed = getConditionValue(actor.conditions, 'doomed');
    const dc = (actor.feats?.includes('toughness') ? 9 : 10) + dying;
    const rec = performFlatCheck(dc, { forcedDie: enc.forcedNextDie, rng });
    enc.forcedNextDie = null;

    if (rec.degree === DEGREE_OF_SUCCESS.CRITICAL_SUCCESS) {
      const next = dying - 2;
      if (next <= 0) {
        actor.conditions = removeCondition(actor.conditions, 'dying');
        actor.conditions = applyCondition(actor.conditions, 'wounded', { value: getConditionValue(actor.conditions, 'wounded') + 1 });
        enc.log.push({ round: enc.round, type: 'recovery', text: `✨ ${actor.name} stabilisiert sich mit Crit Success (d20=${rec.dieRoll} vs DC ${dc})!` });
      } else {
        actor.conditions = applyCondition(removeCondition(actor.conditions, 'dying'), 'dying', { value: next });
      }
    } else if (rec.degree === DEGREE_OF_SUCCESS.SUCCESS) {
      const next = dying - 1;
      if (next <= 0) {
        actor.conditions = removeCondition(actor.conditions, 'dying');
        actor.conditions = applyCondition(actor.conditions, 'wounded', { value: getConditionValue(actor.conditions, 'wounded') + 1 });
        enc.log.push({ round: enc.round, type: 'recovery', text: `💚 ${actor.name} stabilisiert sich (d20=${rec.dieRoll} vs DC ${dc}).` });
      } else {
        actor.conditions = applyCondition(removeCondition(actor.conditions, 'dying'), 'dying', { value: next });
        enc.log.push({ round: enc.round, type: 'recovery', text: `${actor.name} Recovery Erfolg → Dying ${next}.` });
      }
    } else {
      const inc = rec.degree === DEGREE_OF_SUCCESS.CRITICAL_FAILURE ? 2 : 1;
      const next = dying + inc;
      const threshold = (actor.feats?.includes('diehard') ? 5 : 4) - doomed;
      actor.conditions = applyCondition(actor.conditions, 'dying', { value: next });
      if (next >= threshold) {
        actor.alive = false;
        enc.log.push({ round: enc.round, type: 'death', text: `💀 ${actor.name} scheitert am Recovery Check (d20=${rec.dieRoll}) → Dying ${next} (TOD)!` });
      } else {
        enc.log.push({ round: enc.round, type: 'recovery', text: `🩸 ${actor.name} Recovery Fehlschlag (d20=${rec.dieRoll} vs DC ${dc}) → Dying ${next}.` });
      }
    }
    actor.actionsLeft = 0;
    actor.reactionsLeft = 0;
    return;
  }

  const budget = getActionsAtStartOfTurn(actor.conditions);
  actor.actionsLeft = budget.actions;
  actor.reactionsLeft = budget.reactions;
  actor.conditions = budget.updatedConditions;
}

export function endCurrentTurn(enc, rng = createDefaultRng()) {
  const actor = getActiveCombatant(enc);
  if (actor && actor.alive) {
    // Persistent damage rolls at end of turn + DC 15 flat check!
    const persistents = actor.conditions.filter((c) => c.slug === 'persistent-damage');
    for (const p of persistents) {
      const rolled = rollDice(p.formula || `${p.value || 1}d4`, rng).total;
      const res = applyDamageToCombatant(actor, { rawDamage: rolled, damageType: p.damageType || 'bleed', useShieldBlock: false });
      enc.telemetry.totalDamage += res.applied;
      const flat = performFlatCheck(15, { rng });
      if (flat.degree >= DEGREE_OF_SUCCESS.SUCCESS) {
        actor.conditions = removeCondition(actor.conditions, 'persistent-damage', p.damageType);
        enc.log.push({ round: enc.round, type: 'damage', text: `🔥 ${actor.name} erleidet ${res.applied} Persistent ${p.damageType} — Flat Check ${flat.dieRoll} >= 15 (Beendet!).` });
      } else {
        enc.log.push({ round: enc.round, type: 'damage', text: `🔥 ${actor.name} erleidet ${res.applied} Persistent ${p.damageType} (Flat Check ${flat.dieRoll} < 15).` });
      }
    }

    const reduced = reduceConditionsAtEndOfTurn(actor.conditions);
    actor.conditions = reduced.conditions;
  }

  if (checkEncounterWinner(enc)) return enc;

  // Advance to next living combatant
  for (let guard = 0; guard < enc.combatants.length; guard++) {
    enc.turnIndex += 1;
    if (enc.turnIndex >= enc.combatants.length) {
      enc.turnIndex = 0;
      enc.round += 1;
    }
    const next = enc.combatants[enc.turnIndex];
    if (next && next.alive) {
      startCurrentTurn(enc, rng);
      break;
    }
  }
  return enc;
}

// =============================================================================
// 5. Execute PF2e Combat Actions (Strike, Stride, Step, Raise Shield, Spell, Skill)
// =============================================================================

export function performCombatAction(enc, action, rng = createDefaultRng()) {
  if (enc.status !== 'active') return { ok: false, error: 'Kampf bereits beendet.' };
  const actor = enc.combatants.find((c) => c.id === action.actorId) || getActiveCombatant(enc);
  if (!actor || !actor.alive) return { ok: false, error: 'Akteur nicht aktiv.' };

  const cost = action.cost ?? (action.type === 'cast' ? (SPELLS[action.spellId]?.actions ?? 2) : 1);
  if (typeof cost === 'number' && actor.actionsLeft < cost) {
    return { ok: false, error: `Nicht genug Aktionen (${actor.actionsLeft} verfügbar, ${cost} benötigt).` };
  }

  // --- STRIDE (1 Action) ---
  if (action.type === 'stride' || action.type === 'step') {
    const maxDist = action.type === 'step' ? 5 : actor.speedFt;
    const dx = (action.x ?? actor.x) - actor.x;
    const dy = (action.y ?? actor.y) - actor.y;
    const dist = Math.hypot(dx, dy);
    const moveDist = Math.min(dist, maxDist);
    if (dist > 0.01) {
      actor.x = Number((actor.x + (dx / dist) * moveDist).toFixed(1));
      actor.y = Number((actor.y + (dy / dist) * moveDist).toFixed(1));
    }
    actor.actionsLeft -= 1;
    enc.telemetry.totalActions += 1;
    enc.log.push({ round: enc.round, type: 'move', text: `👣 ${actor.name} nutzt ${action.type === 'step' ? 'Step (5 ft, sicher)' : `Stride (${moveDist.toFixed(1)} ft)`} → (${actor.x}, ${actor.y} ft).` });
    return { ok: true, movedFt: moveDist };
  }

  // --- STAND (1 Action) ---
  if (action.type === 'stand') {
    actor.conditions = removeCondition(actor.conditions, 'prone');
    actor.actionsLeft -= 1;
    enc.telemetry.totalActions += 1;
    enc.log.push({ round: enc.round, type: 'action', text: `🧍 ${actor.name} steht aus Prone auf (1 Aktion).` });
    return { ok: true };
  }

  // --- RAISE A SHIELD (1 Action) ---
  if (action.type === 'raise-shield') {
    if (!actor.shield) return { ok: false, error: 'Kein Schild ausgerüstet.' };
    actor.conditions = applyCondition(actor.conditions, 'shield-raised', { value: actor.shield.acBonus || 2, durationRounds: 1 });
    actor.actionsLeft -= 1;
    enc.telemetry.totalActions += 1;
    enc.log.push({ round: enc.round, type: 'buff', text: `🛡️ ${actor.name} hebt ${actor.shield.name} (+${actor.shield.acBonus} Circumstance AC).` });
    return { ok: true };
  }

  // --- STRIKE (1 Action) ---
  if (action.type === 'strike') {
    const target = enc.combatants.find((c) => c.id === action.targetId && c.alive);
    if (!target) return { ok: false, error: 'Kein gültiges Ziel gewählt.' };
    const strike = actor.strikes?.[action.strikeIndex || 0] || actor.strikes?.[0];
    if (!strike) return { ok: false, error: 'Kein Strike verfügbar.' };

    const distFt = edgeDistanceFt(actor, target);
    const isRanged = Boolean(strike.ranged);
    let rangePen = 0;
    if (isRanged) {
      const rp = computeRangePenalty(distFt, strike.rangeFt || 60);
      if (rp.outOfRange) return { ok: false, error: `Ziel außerhalb der maximalen Reichweite (${distFt.toFixed(1)} ft).` };
      rangePen = rp.penalty;
    } else if (distFt > (strike.reachFt || 5) + 0.5) {
      return { ok: false, error: `Ziel außerhalb der Nahkampf-Reichweite (${distFt.toFixed(1)} ft > ${strike.reachFt || 5} ft).` };
    }

    const agile = strike.traits?.includes('agile');
    const flurry = actor.classId === 'ranger' && actor.subclassId === 'flurry';
    const mapPenalty = computeMAP(actor.attacksMadeThisTurn, { agile, flurryEdge: flurry });

    const atkMods = [
      ...collectConditionModifiers(actor.conditions, isRanged ? 'ranged-attack' : 'attack-roll'),
    ];
    if (mapPenalty < 0) atkMods.push(createModifier({ slug: 'map', label: `MAP (#${actor.attacksMadeThisTurn + 1})`, value: mapPenalty, type: 'untyped' }));
    if (rangePen < 0) atkMods.push(createModifier({ slug: 'range-inc', label: 'Range Increment', value: rangePen, type: 'untyped' }));

    // Target effective AC with Off-Guard (incl. automatic Gridless Flanking!)
    const flanked = !isRanged && isFlankedBy(target, actor, enc.combatants);
    const targetConds = flanked ? applyCondition(target.conditions, 'off-guard') : target.conditions;
    const acMods = collectConditionModifiers(targetConds, 'ac');
    const effectiveAC = target.ac + acMods.reduce((s, m) => s + m.value, 0);

    const check = performCheck({
      baseModifier: strike.attackBonus,
      modifiers: atkMods,
      dc: effectiveAC,
      forcedDie: enc.forcedNextDie,
      rng,
    });
    enc.forcedNextDie = null;

    actor.actionsLeft -= 1;
    actor.attacksMadeThisTurn += 1;
    enc.telemetry.totalActions += 1;
    enc.telemetry.strikes += 1;

    let damageApplied = 0;
    let dmgDetail = '';

    if (check.degree >= DEGREE_OF_SUCCESS.SUCCESS) {
      enc.telemetry.hits += 1;
      const isCrit = check.degree === DEGREE_OF_SUCCESS.CRITICAL_SUCCESS;
      if (isCrit) enc.telemetry.crits += 1;

      let baseRoll = rollDice(strike.damageFormula, rng).total;
      // Rogue Sneak Attack (+1d6 when target is off-guard!)
      const isOffGuard = flanked || hasCondition(targetConds, 'off-guard');
      if (actor.classId === 'rogue' && isOffGuard) {
        const sneakDice = actor.level >= 17 ? 4 : actor.level >= 11 ? 3 : actor.level >= 5 ? 2 : 1;
        baseRoll += rollDice(`${sneakDice}d6`, rng).total;
      }

      let rawDmg = Math.max(1, baseRoll);
      if (isCrit) {
        rawDmg *= 2;
        if (strike.deadlyDie) rawDmg += rollDice(`1d${strike.deadlyDie}`, rng).total;
        if (strike.fatalDie) rawDmg += rollDice(`1d${strike.fatalDie}`, rng).total;
      }

      const dmgRes = applyDamageToCombatant(target, { rawDamage: rawDmg, damageType: strike.damageType, isCrit });
      damageApplied = dmgRes.applied;
      enc.telemetry.totalDamage += damageApplied;
      dmgDetail = ` → **${damageApplied} ${strike.damageType}**${dmgRes.events.length ? ` (${dmgRes.events.join(', ')})` : ''}`;
    }

    const flankTag = flanked ? ' [FLANKED!]' : '';
    enc.log.push({
      round: enc.round,
      type: check.degree === 3 ? 'crit' : check.degree === 2 ? 'hit' : 'miss',
      text: `⚔️ ${actor.name} greift ${target.name} mit ${strike.name} an${flankTag}: d20(${check.dieRoll}) + ${check.modifierTotal} = **${check.total}** vs AC ${effectiveAC} → **${check.labelDe}**${dmgDetail}`,
      check,
    });

    checkEncounterWinner(enc);
    return { ok: true, check, damageApplied, flanked };
  }

  // --- CAST SPELL (1-3 Actions) ---
  if (action.type === 'cast') {
    const spell = SPELLS[action.spellId];
    if (!spell) return { ok: false, error: `Unbekannter Zauber: ${action.spellId}` };
    const spellCost = spell.actions || 2;
    if (actor.actionsLeft < spellCost) return { ok: false, error: `Benötigt ${spellCost} Aktionen.` };

    actor.actionsLeft -= spellCost;
    enc.telemetry.totalActions += spellCost;
    enc.telemetry.spellsCast += 1;

    const castRank = Math.max(spell.rank || 1, Math.ceil(actor.level / 2));

    // Heal spell
    if (spell.targetType === 'heal') {
      const target = enc.combatants.find((c) => c.id === action.targetId && c.alive) || actor;
      const healAmt = rollSpellHealing(spell, castRank, rng);
      const actual = applyHealingToCombatant(target, healAmt);
      enc.telemetry.totalHealing += actual;
      enc.log.push({ round: enc.round, type: 'heal', text: `✨ ${actor.name} wirkt **${spell.name}** (Rank ${castRank}) auf ${target.name}: **+${actual} HP** (${target.hp}/${target.maxHp}).` });
      return { ok: true, healed: actual };
    }

    // Buff spell (self / ally / AoE)
    if (spell.targetType === 'self-buff' || spell.targetType === 'ally-buff' || spell.targetType === 'aoe-buff') {
      const targets = spell.targetType === 'aoe-buff'
        ? enc.combatants.filter((c) => c.team === actor.team && c.alive)
        : [enc.combatants.find((c) => c.id === action.targetId && c.alive) || actor];
      for (const t of targets) {
        if (spell.appliesCondition) {
          t.conditions = applyCondition(t.conditions, spell.appliesCondition.slug, spell.appliesCondition);
        }
      }
      enc.log.push({ round: enc.round, type: 'buff', text: `🎵 ${actor.name} wirkt **${spell.name}** auf ${targets.map((t) => t.name).join(', ')}.` });
      return { ok: true, targets: targets.map((t) => t.id) };
    }

    // Auto-hit (Force Barrage!)
    if (spell.targetType === 'auto-hit') {
      const target = enc.combatants.find((c) => c.id === action.targetId && c.alive);
      if (!target) return { ok: false, error: 'Kein Ziel.' };
      const hd = resolveHeightenedDamage(spell, castRank, actor.level);
      const raw = rollDice(hd.formula, rng).total;
      const dmgRes = applyDamageToCombatant(target, { rawDamage: raw, damageType: hd.type, useShieldBlock: false });
      enc.telemetry.totalDamage += dmgRes.applied;
      enc.log.push({ round: enc.round, type: 'spell', text: `🔮 ${actor.name} wirkt **${spell.name}** auf ${target.name}: Automatischer Treffer → **${dmgRes.applied} ${hd.type}**!` });
      checkEncounterWinner(enc);
      return { ok: true, damageApplied: dmgRes.applied };
    }

    // Offensive Save / Attack Spell (single or AoE!)
    let targets = [];
    if (spell.template) {
      const originX = action.x ?? enc.combatants.find((c) => c.id === action.targetId)?.x ?? actor.x;
      const originY = action.y ?? enc.combatants.find((c) => c.id === action.targetId)?.y ?? actor.y;
      const rad = spell.template.radiusFt || spell.template.lengthFt || 20;
      targets = enc.combatants.filter((c) => c.alive && c.team !== actor.team && Math.hypot(c.x - originX, c.y - originY) <= rad + c.radiusFt);
    } else {
      const t = enc.combatants.find((c) => c.id === action.targetId && c.alive);
      if (t) targets = [t];
    }

    const hd = resolveHeightenedDamage(spell, castRank, actor.level);
    const sharedRawDamage = hd ? rollDice(hd.formula, rng).total : 0;
    const summaryParts = [];

    for (const t of targets) {
      if (spell.targetType === 'attack') {
        const chk = performCheck({ baseModifier: actor.spellAttack, dc: t.ac, forcedDie: enc.forcedNextDie, rng });
        enc.forcedNextDie = null;
        if (chk.degree >= DEGREE_OF_SUCCESS.SUCCESS) {
          const isCrit = chk.degree === DEGREE_OF_SUCCESS.CRITICAL_SUCCESS;
          const dmgRes = applyDamageToCombatant(t, { rawDamage: isCrit ? sharedRawDamage * 2 : sharedRawDamage, damageType: hd.type, isCrit, useShieldBlock: false });
          enc.telemetry.totalDamage += dmgRes.applied;
          summaryParts.push(`${t.name}: ${chk.labelDe} (-${dmgRes.applied} ${hd.type})`);
        } else {
          summaryParts.push(`${t.name}: ${chk.labelDe}`);
        }
      } else {
        const saveMod = t.saves?.[spell.save || 'reflex'] ?? 5;
        const saveChk = performCheck({ baseModifier: saveMod, modifiers: collectConditionModifiers(t.conditions, spell.save || 'reflex'), dc: actor.spellDC, rng });
        if (hd) {
          const finalDmg = applyBasicSaveDamage(sharedRawDamage, saveChk.degree);
          const dmgRes = applyDamageToCombatant(t, { rawDamage: finalDmg, damageType: hd.type, isCrit: saveChk.degree === 0, useShieldBlock: false });
          enc.telemetry.totalDamage += dmgRes.applied;
          summaryParts.push(`${t.name}: Save ${saveChk.total} (${saveChk.labelDe}) → -${dmgRes.applied} ${hd.type}`);
        }
        if (spell.conditionsByDegree?.[saveChk.degree]) {
          for (const cond of spell.conditionsByDegree[saveChk.degree]) {
            t.conditions = applyCondition(t.conditions, cond.slug, cond);
          }
          summaryParts.push(`${t.name}: Save ${saveChk.total} (${saveChk.labelDe})`);
        }
      }
    }

    enc.log.push({ round: enc.round, type: 'spell', text: `🔥 ${actor.name} wirkt **${spell.name}** (DC ${actor.spellDC}): ${summaryParts.join(' | ') || 'Keine Ziele im Bereich'}` });
    checkEncounterWinner(enc);
    return { ok: true, targetCount: targets.length };
  }

  // --- SKILL ACTION (Trip, Demoralize, Battle Medicine, Feint, etc.) ---
  if (action.type === 'skill-action') {
    const target = enc.combatants.find((c) => c.id === action.targetId && c.alive) || actor;
    const skillName = action.skill || 'intimidation';
    const mod = actor.skills?.[skillName] ?? 5;
    let dc = 15;
    if (action.actionId === 'trip' || action.actionId === 'disarm') dc = 10 + (target.saves?.reflex ?? 5);
    else if (action.actionId === 'grapple' || action.actionId === 'shove') dc = 10 + (target.saves?.fortitude ?? 5);
    else if (action.actionId === 'demoralize') dc = 10 + (target.saves?.will ?? 5);
    else if (action.actionId === 'feint') dc = 10 + (target.perception ?? 5);

    const isAttackSkill = ['trip', 'grapple', 'shove', 'disarm'].includes(action.actionId);
    const extraMods = [];
    if (isAttackSkill && actor.attacksMadeThisTurn > 0) {
      extraMods.push(createModifier({ slug: 'map', label: 'MAP', value: computeMAP(actor.attacksMadeThisTurn), type: 'untyped' }));
    }

    const res = executeSkillAction({ actionId: action.actionId, actorModifier: mod, targetDC: dc, extraModifiers: extraMods, forcedDie: enc.forcedNextDie, rng });
    enc.forcedNextDie = null;
    actor.actionsLeft -= 1;
    if (isAttackSkill) actor.attacksMadeThisTurn += 1;
    enc.telemetry.totalActions += 1;

    for (const eff of res.effects) {
      const dest = eff.target === 'actor' ? actor : target;
      if (eff.condition) dest.conditions = applyCondition(dest.conditions, eff.condition, { value: eff.value || 1, durationRounds: eff.durationRounds ?? null });
      if (eff.damage) applyDamageToCombatant(dest, { rawDamage: eff.damage, damageType: eff.damageType || 'bludgeoning', useShieldBlock: false });
    }
    if (res.healing > 0) {
      const healed = applyHealingToCombatant(target, res.healing);
      enc.telemetry.totalHealing += healed;
    }

    enc.log.push({
      round: enc.round,
      type: 'skill',
      text: `🎲 ${actor.name} nutzt **${res.action.name}** auf ${target.name}: d20(${res.check.dieRoll})+${res.check.modifierTotal}=${res.check.total} vs DC ${dc} → **${res.check.labelDe}**${res.healing ? ` (+${res.healing} HP)` : ''}`,
    });
    return { ok: true, result: res };
  }

  return { ok: false, error: `Unbekannte Kampfaktion: ${action.type}` };
}

// =============================================================================
// 6. PF2e 3-Action Tactical AI Brain & Interactive Combat Simulator Presets
// =============================================================================

export function stepAiAction(enc, rng = createDefaultRng()) {
  if (enc.status !== 'active') return { done: true };
  const actor = getActiveCombatant(enc);
  if (!actor || !actor.alive || actor.actionsLeft <= 0) {
    endCurrentTurn(enc, rng);
    return { done: enc.status !== 'active', endedTurn: true };
  }

  // Stand up if prone!
  if (hasCondition(actor.conditions, 'prone')) {
    return performCombatAction(enc, { type: 'stand', actorId: actor.id }, rng);
  }

  const enemies = enc.combatants.filter((c) => c.alive && c.hp > 0 && c.team !== actor.team);
  const allies = enc.combatants.filter((c) => c.alive && c.hp > 0 && c.team === actor.team);
  if (enemies.length === 0) {
    checkEncounterWinner(enc);
    return { done: true };
  }

  // Priority 1: Healer heals wounded ally (< 55% HP)
  const woundedAlly = allies.find((a) => a.hp / a.maxHp < 0.55);
  if (woundedAlly && actor.actionsLeft >= 2 && (actor.spells.includes('heal') || actor.spells.includes('soothe'))) {
    const sp = actor.spells.includes('heal') ? 'heal' : 'soothe';
    return performCombatAction(enc, { type: 'cast', actorId: actor.id, spellId: sp, targetId: woundedAlly.id }, rng);
  }

  // Priority 2: Bard casts Courageous Anthem if party not buffed!
  if (actor.spells.includes('courageous-anthem') && !hasCondition(actor.conditions, 'courageous-anthem')) {
    return performCombatAction(enc, { type: 'cast', actorId: actor.id, spellId: 'courageous-anthem' }, rng);
  }

  // Pick nearest living enemy
  enemies.sort((a, b) => edgeDistanceFt(actor, a) - edgeDistanceFt(actor, b));
  const nearest = enemies[0];
  const distFt = edgeDistanceFt(actor, nearest);

  // Priority 3: Caster casts offensive spell when >= 2 actions left
  const offenseSpell = actor.spells.find((id) => ['fireball', 'force-barrage', 'electric-arc', 'ignition', 'telekinetic-projectile', 'divine-lance'].includes(id));
  if (offenseSpell && actor.actionsLeft >= (SPELLS[offenseSpell]?.actions || 2) && actor.attacksMadeThisTurn === 0) {
    return performCombatAction(enc, { type: 'cast', actorId: actor.id, spellId: offenseSpell, targetId: nearest.id, x: nearest.x, y: nearest.y }, rng);
  }

  // Priority 4: Smart 3rd Action — Raise Shield instead of attacking at -10 MAP!
  if (actor.attacksMadeThisTurn >= 2 && actor.shield && !hasCondition(actor.conditions, 'shield-raised')) {
    return performCombatAction(enc, { type: 'raise-shield', actorId: actor.id }, rng);
  }

  // Priority 5: Smart 3rd Action — Demoralize instead of attacking at -10 MAP!
  if (actor.attacksMadeThisTurn >= 2 && distFt <= 30 && !hasCondition(nearest.conditions, 'frightened')) {
    return performCombatAction(enc, { type: 'skill-action', actionId: 'demoralize', skill: 'intimidation', actorId: actor.id, targetId: nearest.id }, rng);
  }

  // Priority 6: Strike if in range (melee or ranged)
  const rangedIdx = actor.strikes.findIndex((s) => s.ranged && distFt <= (s.rangeFt || 60));
  const meleeIdx = actor.strikes.findIndex((s) => !s.ranged && distFt <= (s.reachFt || 5) + 0.5);

  if (meleeIdx >= 0) {
    return performCombatAction(enc, { type: 'strike', actorId: actor.id, targetId: nearest.id, strikeIndex: meleeIdx }, rng);
  }
  if (rangedIdx >= 0) {
    return performCombatAction(enc, { type: 'strike', actorId: actor.id, targetId: nearest.id, strikeIndex: rangedIdx }, rng);
  }

  // Priority 7: Stride towards target (aiming for flanking opposite an ally if possible!)
  const reach = actor.strikes[0]?.reachFt || 5;
  const desiredDist = (actor.radiusFt || 2.5) + (nearest.radiusFt || 2.5) + Math.min(reach, 4);
  const dx = nearest.x - actor.x;
  const dy = nearest.y - actor.y;
  const len = Math.hypot(dx, dy) || 1;
  const targetX = nearest.x - (dx / len) * desiredDist;
  const targetY = nearest.y - (dy / len) * desiredDist;

  return performCombatAction(enc, { type: 'stride', actorId: actor.id, x: targetX, y: targetY }, rng);
}

export function createSimulationPreset(presetId = 'goblin-ambush', seed = 20261217) {
  let combatants = [];
  if (presetId === 'duel-1v1') {
    combatants = [
      combatantFromCharacter(ICONIC_PRESETS.bram_fighter, { id: 'pc-bram', team: 'party', x: 45, y: 50, color: '#d4a64a' }),
      combatantFromCreature('orc-brute', { id: 'npc-orc-1', team: 'enemy', x: 75, y: 50 }),
    ];
  } else if (presetId === 'tavern-skirmish') {
    combatants = [
      combatantFromCharacter(ICONIC_PRESETS.bram_fighter, { id: 'pc-bram', team: 'party', x: 48, y: 52, color: '#d4a64a' }),
      combatantFromCharacter(ICONIC_PRESETS.aelia_wizard, { id: 'pc-aelia', team: 'party', x: 38, y: 34, color: '#a855f7' }),
      combatantFromCreature('goblin-warrior', { id: 'hostile-goblin', team: 'enemy', x: 49, y: 74, suffix: 'Plünderer' }),
      combatantFromCreature('orc-brute', { id: 'hostile-orc', team: 'enemy', x: 98, y: 24, suffix: 'Späher' }),
      combatantFromCreature('skeleton-guard', { id: 'hostile-skeleton', team: 'enemy', x: 74, y: 24, suffix: 'Krypta' }),
    ];
  } else if (presetId === 'crypt-undead') {
    combatants = [
      combatantFromCharacter(ICONIC_PRESETS.bram_fighter, { id: 'pc-bram', team: 'party', x: 35, y: 55, color: '#d4a64a' }),
      combatantFromCharacter(ICONIC_PRESETS.thorin_cleric, { id: 'pc-thorin', team: 'party', x: 35, y: 70, color: '#38bdf8' }),
      combatantFromCreature('skeleton-guard', { id: 'npc-skel-1', team: 'enemy', x: 80, y: 55, suffix: 'A' }),
      combatantFromCreature('skeleton-guard', { id: 'npc-skel-2', team: 'enemy', x: 80, y: 70, suffix: 'B' }),
      combatantFromCreature('zombie-shambler', { id: 'npc-zomb-1', team: 'enemy', x: 92, y: 62 }),
    ];
  } else if (presetId === 'boss-owlbear') {
    combatants = [
      combatantFromCharacter(ICONIC_PRESETS.bram_fighter, { id: 'pc-bram', team: 'party', x: 40, y: 50, color: '#d4a64a' }),
      combatantFromCharacter(ICONIC_PRESETS.aelia_wizard, { id: 'pc-aelia', team: 'party', x: 25, y: 65, color: '#a855f7' }),
      combatantFromCharacter(ICONIC_PRESETS.thorin_cleric, { id: 'pc-thorin', team: 'party', x: 35, y: 72, color: '#38bdf8' }),
      combatantFromCharacter(ICONIC_PRESETS.vexa_rogue, { id: 'pc-vexa', team: 'party', x: 48, y: 40, color: '#22c55e' }),
      combatantFromCreature('owlbear', { id: 'npc-owlbear', team: 'enemy', x: 78, y: 58, adjustment: 'weak' }),
    ];
  } else {
    // Default: 4v4 Goblin Ambush
    combatants = [
      combatantFromCharacter(ICONIC_PRESETS.bram_fighter, { id: 'pc-bram', team: 'party', x: 40, y: 52, color: '#d4a64a' }),
      combatantFromCharacter(ICONIC_PRESETS.aelia_wizard, { id: 'pc-aelia', team: 'party', x: 26, y: 62, color: '#a855f7' }),
      combatantFromCharacter(ICONIC_PRESETS.thorin_cleric, { id: 'pc-thorin', team: 'party', x: 32, y: 70, color: '#38bdf8' }),
      combatantFromCharacter(ICONIC_PRESETS.korrak_ranger, { id: 'pc-korrak', team: 'party', x: 28, y: 44, color: '#22c55e' }),
      combatantFromCreature('goblin-warrior', { id: 'npc-gob-1', team: 'enemy', x: 78, y: 48, suffix: '1' }),
      combatantFromCreature('goblin-warrior', { id: 'npc-gob-2', team: 'enemy', x: 78, y: 64, suffix: '2' }),
      combatantFromCreature('goblin-pyro', { id: 'npc-gob-pyro', team: 'enemy', x: 92, y: 56 }),
      combatantFromCreature('goblin-commando', { id: 'npc-gob-cmd', team: 'enemy', x: 84, y: 56 }),
    ];
  }
  return createEncounter({ combatants, seed });
}

export function runAutoCombat(presetId = 'goblin-ambush', { seed = 20261217, maxRounds = 25 } = {}) {
  const { encounter, rng } = createSimulationPreset(presetId, seed);
  let steps = 0;
  while (encounter.status === 'active' && encounter.round <= maxRounds && steps < 600) {
    stepAiAction(encounter, rng);
    steps += 1;
  }
  return encounter;
}

export function runMonteCarloBatch(presetId = 'goblin-ambush', runs = 50, baseSeed = 1000) {
  let partyWins = 0;
  let enemyWins = 0;
  let totalRounds = 0;
  let totalCrits = 0;
  let totalStrikes = 0;

  for (let i = 0; i < runs; i++) {
    const enc = runAutoCombat(presetId, { seed: baseSeed + i * 7919 });
    if (enc.winner === 'party') partyWins += 1;
    else if (enc.winner === 'enemy') enemyWins += 1;
    totalRounds += enc.round;
    totalCrits += enc.telemetry.crits;
    totalStrikes += enc.telemetry.strikes;
  }

  return {
    presetId,
    runs,
    partyWinRate: Number(((partyWins / runs) * 100).toFixed(1)),
    enemyWinRate: Number(((enemyWins / runs) * 100).toFixed(1)),
    avgRounds: Number((totalRounds / runs).toFixed(2)),
    critRatePct: totalStrikes > 0 ? Number(((totalCrits / totalStrikes) * 100).toFixed(1)) : 0,
  };
}

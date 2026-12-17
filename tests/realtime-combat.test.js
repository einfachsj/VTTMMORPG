import test from 'node:test';
import assert from 'node:assert/strict';

import {
  RT_CONFIG,
  RT_SKILLS,
  ensureCombatantRtState,
  isPointInAttackArc,
  getMapPenalty,
  triggerRealtimeSkill,
  stepRealtimeShard,
} from '../shared/pf2e/realtime-combat.js';
import { createFixedRng, createMulberry32 } from '../shared/pf2e/math.js';
import { createTavernBattleMap } from '../shared/world/tavern-map.js';

function makePlayer(id, overrides = {}) {
  const player = {
    id,
    name: `Hero ${id}`,
    kind: 'player',
    disposition: 'player',
    team: 'player',
    x: 40,
    y: 40,
    radiusFt: 2.5,
    hp: 24,
    maxHp: 24,
    ac: 16,
    level: 1,
    ...overrides,
  };
  ensureCombatantRtState(player);
  return player;
}

function makeMonster(id, overrides = {}) {
  const monster = {
    id,
    name: `Raider ${id}`,
    kind: 'monster',
    disposition: 'hostile',
    team: 'enemy',
    x: 46,
    y: 40,
    radiusFt: 2.5,
    hp: 30,
    maxHp: 30,
    ac: 16,
    level: 1,
    ...overrides,
  };
  ensureCombatantRtState(monster);
  return monster;
}

function advanceTicks(scene, entities, ticks, dtSec = 0.05, startMs = 10000, rng = createMulberry32(42)) {
  const allVfx = [];
  const allFloating = [];
  const allTelegraphs = [];
  let now = startMs;
  for (let i = 0; i < ticks; i++) {
    now += Math.round(dtSec * 1000);
    const out = stepRealtimeShard(scene, entities, dtSec, now, rng);
    allVfx.push(...out.vfxEvents);
    allFloating.push(...out.floatingTexts);
    allTelegraphs.push(...out.telegraphs);
  }
  return { nowMs: now, vfxEvents: allVfx, floatingTexts: allFloating, telegraphs: allTelegraphs };
}

test('Action Economy: 3-pip regeneration refills smoothly at 1.6s/pip and rejects insufficient pips', () => {
  const player = makePlayer('p1', { x: 20, y: 20 });
  const target = makeMonster('m1', { x: 25, y: 20, hp: 100, maxHp: 100 });
  const scene = { widthFt: 120, heightFt: 90, walls: [], obstacles: [] };
  const entities = [player, target];
  const rng = createFixedRng([15, 6, 15, 6, 15, 6]);

  assert.equal(player.rt.pips, 3);
  assert.equal(RT_CONFIG.maxPips, 3);
  assert.equal(RT_CONFIG.pipRegenSec, 1.6);

  // Spend 2 pips with Power Cleave -> 1 pip left
  const cleaveRes = triggerRealtimeSkill(player, 'cleave', {
    targetX: target.x,
    targetY: target.y,
    entities,
    scene,
    nowMs: 1000,
    rng,
  });
  assert.equal(cleaveRes.ok, true);
  assert.equal(player.rt.pips, 1);

  // Wait out GCD (0.35s -> 7 ticks of 0.05s) without regaining a full 2nd pip
  advanceTicks(scene, entities, 7, 0.05, 1000, rng);
  assert.ok(player.rt.pips > 1.2 && player.rt.pips < 1.3, `Expected ~1.21875 pips, got ${player.rt.pips}`);

  // Power Cleave requires 2 pips -> MUST reject!
  const rejectedCleave = triggerRealtimeSkill(player, 'cleave', {
    targetX: target.x,
    targetY: target.y,
    entities,
    scene,
    nowMs: 1400,
    rng,
  });
  assert.equal(rejectedCleave.ok, false);
  assert.equal(rejectedCleave.reason, 'insufficient_pips');

  // Drain remaining pips to 0 and measure exact 1.6s/pip refill
  player.rt.pips = 0;
  player.rt.gcdSec = 0;

  // Reject 1-pip Strike at 0 pips
  const rejectedStrike = triggerRealtimeSkill(player, 'strike', {
    targetX: target.x,
    targetY: target.y,
    entities,
    scene,
    nowMs: 1500,
    rng,
  });
  assert.equal(rejectedStrike.ok, false);
  assert.equal(rejectedStrike.reason, 'insufficient_pips');

  // Step 16 ticks (0.80s = half of 1.6s) -> exactly 0.5 pips
  advanceTicks(scene, entities, 16, 0.05, 1500, rng);
  assert.ok(Math.abs(player.rt.pips - 0.5) < 1e-6, `Expected 0.5 pips, got ${player.rt.pips}`);

  // Step another 16 ticks (total 1.60s) -> exactly 1.0 pip
  advanceTicks(scene, entities, 16, 0.05, 2300, rng);
  assert.ok(Math.abs(player.rt.pips - 1.0) < 1e-6, `Expected 1.0 pip, got ${player.rt.pips}`);

  // Step 64 more ticks (total 4.80s = 3 * 1.6s) -> capped cleanly at maxPips (3.0)
  advanceTicks(scene, entities, 64, 0.05, 3100, rng);
  assert.equal(player.rt.pips, 3);
});

test('Rolling PF2e MAP: applies 0 / -5 / -10 (and 0 / -4 / -8 agile) within 4.5s window and resets after 4.5s', () => {
  assert.equal(getMapPenalty(0, false), 0);
  assert.equal(getMapPenalty(1, false), -5);
  assert.equal(getMapPenalty(2, false), -10);
  assert.equal(getMapPenalty(3, false), -10);
  assert.equal(getMapPenalty(0, true), 0);
  assert.equal(getMapPenalty(1, true), -4);
  assert.equal(getMapPenalty(2, true), -8);
  assert.equal(getMapPenalty(3, true), -8);

  const scene = { widthFt: 120, heightFt: 90, walls: [], obstacles: [] };
  const fighter = makePlayer('fighter-std', { x: 30, y: 30 });
  fighter.rt.attackBonus = 10;
  fighter.rt.agile = false;

  const dummy = makeMonster('dummy-1', { x: 35, y: 30, hp: 200, maxHp: 200, ac: 18 });
  const entities = [fighter, dummy];

  // Strike 1: MAP 0 (d20=10 + 10 + 0 = 20 vs AC 18 -> Hit)
  const s1 = triggerRealtimeSkill(fighter, 'strike', {
    targetX: dummy.x,
    targetY: dummy.y,
    entities,
    scene,
    nowMs: 1000,
    rng: createFixedRng([10, 5]),
  });
  assert.equal(s1.ok, true);
  assert.equal(s1.mapPenalty, 0);
  assert.equal(s1.hits[0].total, 20);
  assert.equal(s1.hits[0].hit, true);
  assert.equal(fighter.rt.mapCount, 1);
  assert.equal(fighter.rt.mapDecaySec, RT_CONFIG.mapWindowSec);

  // Advance 0.30s (6 ticks) -> GCD cleared, still well inside 4.5s MAP window
  advanceTicks(scene, entities, 6, 0.05, 1000);
  const s2 = triggerRealtimeSkill(fighter, 'strike', {
    targetX: dummy.x,
    targetY: dummy.y,
    entities,
    scene,
    nowMs: 1300,
    rng: createFixedRng([13, 5]),
  });
  assert.equal(s2.ok, true);
  assert.equal(s2.mapPenalty, -5);
  assert.equal(s2.hits[0].total, 18); // 13 + 10 - 5 = 18 -> Hit!
  assert.equal(fighter.rt.mapCount, 2);

  // Advance 0.30s -> Strike 3 at MAP -10
  advanceTicks(scene, entities, 6, 0.05, 1300);
  const s3 = triggerRealtimeSkill(fighter, 'strike', {
    targetX: dummy.x,
    targetY: dummy.y,
    entities,
    scene,
    nowMs: 1600,
    rng: createFixedRng([15, 5]),
  });
  assert.equal(s3.ok, true);
  assert.equal(s3.mapPenalty, -10);
  assert.equal(s3.hits[0].total, 15); // 15 + 10 - 10 = 15 vs AC 18 -> Miss!
  assert.equal(s3.hits[0].hit, false);
  assert.equal(fighter.rt.mapCount, 3);

  // Wait 4.45s (89 ticks) -> MAP window still barely active (0.05s remaining)
  advanceTicks(scene, entities, 89, 0.05, 1600);
  assert.equal(fighter.rt.mapCount, 3);
  assert.ok(fighter.rt.mapDecaySec > 0);

  // Step 1 final tick (total 4.50s) -> MAP cleanly resets to 0!
  advanceTicks(scene, entities, 1, 0.05, 6050);
  assert.equal(fighter.rt.mapCount, 0);
  assert.equal(fighter.rt.mapDecaySec, 0);

  // Next strike uses MAP 0 again!
  const s4 = triggerRealtimeSkill(fighter, 'strike', {
    targetX: dummy.x,
    targetY: dummy.y,
    entities,
    scene,
    nowMs: 6200,
    rng: createFixedRng([10, 5]),
  });
  assert.equal(s4.ok, true);
  assert.equal(s4.mapPenalty, 0);

  // Agile weapon progression: 0 / -4 / -8
  const rogue = makePlayer('rogue-agile', { x: 30, y: 34 });
  rogue.rt.attackBonus = 10;
  rogue.rt.agile = true;
  const entitiesAgile = [rogue, dummy];

  const a1 = triggerRealtimeSkill(rogue, 'strike', {
    targetX: dummy.x, targetY: dummy.y, entities: entitiesAgile, scene, nowMs: 7000, rng: createFixedRng([10, 4]),
  });
  advanceTicks(scene, entitiesAgile, 6, 0.05, 7000);
  const a2 = triggerRealtimeSkill(rogue, 'strike', {
    targetX: dummy.x, targetY: dummy.y, entities: entitiesAgile, scene, nowMs: 7300, rng: createFixedRng([10, 4]),
  });
  advanceTicks(scene, entitiesAgile, 6, 0.05, 7300);
  const a3 = triggerRealtimeSkill(rogue, 'strike', {
    targetX: dummy.x, targetY: dummy.y, entities: entitiesAgile, scene, nowMs: 7600, rng: createFixedRng([10, 4]),
  });

  assert.equal(a1.mapPenalty, 0);
  assert.equal(a2.mapPenalty, -4);
  assert.equal(a3.mapPenalty, -8);
});

test('Monster AI Windup: Closed door blocks aggro, opening door triggers chase & crimson telegraph, sidestep emits DODGED!', () => {
  const tavern = createTavernBattleMap();
  const studyDoor = tavern.walls.find((w) => w.id === 'door-tav-office');
  assert.ok(studyDoor);
  assert.equal(studyDoor.open, false);

  // Place player just outside the closed NE Study door (distance to skeleton at 74.5, 23.5 is ~20.5 ft < 36 ft aggro)
  const player = makePlayer('scout-1', { x: 54.0, y: 22.5, hp: 30, maxHp: 30, ac: 16 });
  const skeleton = tavern.npcs.find((n) => n.id === 'hostile-skeleton');
  assert.ok(skeleton);
  ensureCombatantRtState(skeleton);
  const startSkelX = skeleton.x;
  const startSkelY = skeleton.y;
  const entities = [player, skeleton];

  // Phase 1: Door is CLOSED -> run 20 ticks (1.0s) -> Skeleton MUST NOT aggro, move, or emit telegraphs!
  const closedRun = advanceTicks(tavern, entities, 20, 0.05, 1000);
  assert.equal(skeleton.x, startSkelX);
  assert.equal(skeleton.y, startSkelY);
  assert.equal(skeleton.rt.aiState, 'idle');
  assert.equal(skeleton.rt.windup, null);
  assert.equal(closedRun.telegraphs.length, 0);

  // Phase 2: Open the NE Study door -> Skeleton spots player, chases through doorway, and begins windup telegraph!
  studyDoor.open = true;
  let sawTelegraph = false;
  let telegraphSnap = null;
  let now = closedRun.nowMs;

  for (let tick = 0; tick < 60; tick++) {
    now += 50;
    const step = stepRealtimeShard(tavern, entities, 0.05, now, createFixedRng([18, 6]));
    if (step.telegraphs.length > 0) {
      sawTelegraph = true;
      telegraphSnap = step.telegraphs[0];
      break;
    }
  }

  assert.equal(sawTelegraph, true, 'Skeleton should chase through open door and start telegraphed windup');
  assert.ok(skeleton.x < startSkelX - 5, 'Skeleton should have moved west toward player through the open door');
  assert.equal(telegraphSnap.entityId, skeleton.id);
  assert.equal(telegraphSnap.rangeFt, 8.5);
  assert.equal(telegraphSnap.arcDeg, 110);
  assert.ok(telegraphSnap.progress >= 0 && telegraphSnap.progress < 1);

  // Advance a few ticks mid-windup and verify progress increases strictly inside (0, 1)
  now += 50;
  const midStep = stepRealtimeShard(tavern, entities, 0.05, now, createFixedRng([18, 6]));
  assert.equal(midStep.telegraphs.length, 1);
  assert.ok(midStep.telegraphs[0].progress > telegraphSnap.progress);

  // Phase 3: Player walks cleanly out of the crimson attack cone BEFORE the 0.85s windup finishes!
  player.x = 40.0;
  player.y = 40.0;
  const hpBeforeDodge = player.hp;

  // Finish remaining windup ticks (~18 ticks = 0.9s)
  const dodgeRun = advanceTicks(tavern, entities, 18, 0.05, now, createFixedRng([20, 6]));
  assert.equal(player.hp, hpBeforeDodge, 'Player who walked out of the red telegraph must take 0 damage');
  assert.ok(
    dodgeRun.floatingTexts.some((ft) => ft.text === 'DODGED!'),
    'Dodging a telegraphed monster strike must emit DODGED! floating text'
  );
});

test('Raise Shield: Grants +2 AC and automatic Shield Block Hardness mitigation (5 damage reduced + 5s reaction CD)', () => {
  const scene = { widthFt: 120, heightFt: 90, walls: [], obstacles: [] };

  // Test A: +2 AC turns an exact hit into a clean MISS
  const defenderA = makePlayer('tank-a', { x: 30, y: 30, hp: 30, maxHp: 30, ac: 16 });
  const attackerA = makeMonster('brute-a', { x: 35, y: 30, hp: 30, maxHp: 30, ac: 15 });
  attackerA.rt.attackBonus = 7;
  attackerA.rt.damageFormula = '1d8+4';

  // Raise Shield: effective AC becomes 16 + 2 = 18!
  const shieldRes = triggerRealtimeSkill(defenderA, 'shield', { entities: [defenderA, attackerA], scene, nowMs: 1000 });
  assert.equal(shieldRes.ok, true);
  assert.equal(defenderA.rt.shieldUpSec, RT_SKILLS.shield.durationSec);
  assert.equal(defenderA.rt.shieldHardness, 5);

  // Monster rolls d20 = 10 -> total 10 + 7 = 17 (would hit base AC 16, MISSES raised shield AC 18!)
  const missRes = triggerRealtimeSkill(attackerA, 'strike', {
    targetX: defenderA.x,
    targetY: defenderA.y,
    entities: [defenderA, attackerA],
    scene,
    nowMs: 1100,
    rng: createFixedRng([10, 6]),
  });
  assert.equal(missRes.ok, true);
  assert.equal(missRes.hits[0].effectiveAC, 18);
  assert.equal(missRes.hits[0].hit, false);
  assert.equal(defenderA.hp, 30);

  // Test B: When a stronger blow lands against raised shield, Shield Block mitigates by Hardness (5) and starts 5s reaction CD
  const defenderB = makePlayer('tank-b', { x: 50, y: 30, hp: 30, maxHp: 30, ac: 16 });
  const attackerB = makeMonster('brute-b', { x: 55, y: 30, hp: 30, maxHp: 30, ac: 15 });
  attackerB.rt.attackBonus = 9;
  attackerB.rt.damageFormula = '1d8+4';

  triggerRealtimeSkill(defenderB, 'shield', { entities: [defenderB, attackerB], scene, nowMs: 2000 });

  // d20 = 12 -> total 21 vs AC 18 (Success, not crit); damage roll d8 = 6 -> 6 + 4 = 10 raw damage -> mitigated by 5 Hardness -> 5 final damage!
  const hitRes = triggerRealtimeSkill(attackerB, 'strike', {
    targetX: defenderB.x,
    targetY: defenderB.y,
    entities: [defenderB, attackerB],
    scene,
    nowMs: 2100,
    rng: createFixedRng([12, 6]),
  });
  assert.equal(hitRes.ok, true);
  assert.equal(hitRes.hits[0].hit, true);
  assert.equal(hitRes.hits[0].rawDamage, 10);
  assert.equal(hitRes.hits[0].shieldBlocked, true);
  assert.equal(hitRes.hits[0].mitigated, 5);
  assert.equal(hitRes.hits[0].damage, 5);
  assert.equal(defenderB.hp, 25);
  assert.equal(defenderB.rt.reactionCd, RT_CONFIG.reactionCooldownSec);

  // Follow-up hit while reactionCd > 0: still gets +2 AC, but CANNOT Shield Block a second time!
  // Step only defender timers (0.3s) so monster AI does not inject an extra autonomous windup here
  advanceTicks(scene, [defenderB], 6, 0.05, 2100);
  attackerB.rt.gcdSec = 0;
  attackerB.rt.mapCount = 0; // isolate reaction CD behavior
  const secondHit = triggerRealtimeSkill(attackerB, 'strike', {
    targetX: defenderB.x,
    targetY: defenderB.y,
    entities: [defenderB, attackerB],
    scene,
    nowMs: 2500,
    rng: createFixedRng([12, 6]),
  });
  assert.equal(secondHit.ok, true);
  assert.equal(secondHit.hits[0].shieldBlocked, false);
  assert.equal(secondHit.hits[0].mitigated, 0);
  assert.equal(secondHit.hits[0].damage, 10);
  assert.equal(defenderB.hp, 15);

  // Test C: Raise Shield during an autonomous Monster AI windup reduces incoming telegraphed damage by Hardness 5
  const defenderC = makePlayer('tank-c', { x: 70, y: 30, hp: 30, maxHp: 30, ac: 16 });
  const attackerC = makeMonster('brute-c', { x: 75, y: 30, hp: 30, maxHp: 30, ac: 15 });
  attackerC.rt.attackBonus = 9;
  attackerC.rt.damageFormula = '1d8+4';
  const liveEntities = [defenderC, attackerC];

  // Tick 1: monster starts 0.85s windup telegraph
  const startWindup = stepRealtimeShard(scene, liveEntities, 0.05, 3000, createFixedRng([12, 6]));
  assert.equal(startWindup.telegraphs.length, 1);

  // Player reacts to crimson telegraph by raising their shield!
  const reactShield = triggerRealtimeSkill(defenderC, 'shield', { entities: liveEntities, scene, nowMs: 3050 });
  assert.equal(reactShield.ok, true);

  // Finish windup (17 ticks = 0.85s) -> d20=12 + 9 = 21 vs AC 18 -> d8=6 + 4 = 10 raw -> Shield Block -5 -> 5 final damage!
  const resolvedWindup = advanceTicks(scene, liveEntities, 17, 0.05, 3050, createFixedRng([12, 6]));
  assert.equal(defenderC.hp, 25);
  assert.ok(resolvedWindup.floatingTexts.some((ft) => ft.text === 'SHIELD BLOCK -5'));
});

test('State Initialization: ensureCombatantRtState is idempotent, enforces HP/alive consistency, and syncs charStats', () => {
  const hero = { id: 'hero-sync', name: 'Alden Ironhand', kind: 'player', x: 12, y: 18 };
  const rt1 = ensureCombatantRtState(hero);
  assert.equal(hero.alive, true);
  assert.equal(hero.hp, hero.maxHp);
  assert.equal(rt1.homeX, 12);
  assert.equal(rt1.homeY, 18);

  // Mutate runtime pips/timers and verify idempotent call does NOT overwrite them
  rt1.pips = 1.25;
  rt1.mapCount = 2;
  rt1.mapDecaySec = 3.0;
  const rt2 = ensureCombatantRtState(hero);
  assert.equal(rt2, rt1);
  assert.equal(rt2.pips, 1.25);
  assert.equal(rt2.mapCount, 2);

  // Sync updated charStats (e.g., equipment upgrade) without losing live pips
  ensureCombatantRtState(hero, {
    level: 2,
    maxHp: 32,
    hp: 32,
    ac: 19,
    shield: { hardness: 7 },
    strikes: [{ attackBonus: 11, damageFormula: '1d8+5', traits: ['agile'] }],
    skills: { intimidation: { total: 8 } },
    saves: { will: { total: 7 } },
  });
  assert.equal(hero.maxHp, 32);
  assert.equal(hero.ac, 19);
  assert.equal(hero.rt.attackBonus, 11);
  assert.equal(hero.rt.damageFormula, '1d8+5');
  assert.equal(hero.rt.agile, true);
  assert.equal(hero.rt.shieldHardness, 7);
  assert.equal(hero.rt.pips, 1.25);

  // Consistency check: setting hp = 0 marks alive = false
  hero.hp = 0;
  ensureCombatantRtState(hero);
  assert.equal(hero.alive, false);
});

test('Tactical PF2e Mechanics: Flanking (-2 Off-Guard), Demoralize (Frightened), Battle Surge Heal, and Respawn/Revive', () => {
  const scene = { widthFt: 120, heightFt: 90, walls: [], obstacles: [], safeSpawn: { x: 49.5, y: 51.5 } };
  const p1 = makePlayer('flanker-1', { x: 20, y: 30, hp: 10, maxHp: 24, ac: 16 });
  const p2 = makePlayer('flanker-2', { x: 30, y: 30, hp: 12, maxHp: 24, ac: 16 });
  const foe = makeMonster('foe-1', { x: 25, y: 30, hp: 10, maxHp: 10, ac: 18 });
  p1.rt.attackBonus = 8;
  p1.rt.damageFormula = '1d8+4';
  const entities = [p1, p2, foe];

  // p1 (20,30) and p2 (30,30) are directly opposite around foe (25,30) within 10 ft -> Off-Guard (-2 AC -> effective AC 16)!
  // d20=8 + 8 = 16 -> hits flanked AC 16; roll d8=6 -> 10 damage -> defeats foe!
  const flankStrike = triggerRealtimeSkill(p1, 'strike', {
    targetX: foe.x,
    targetY: foe.y,
    entities,
    scene,
    nowMs: 1000,
    rng: createFixedRng([8, 6]),
  });
  assert.equal(flankStrike.ok, true);
  assert.equal(flankStrike.hits[0].flanked, true);
  assert.equal(flankStrike.hits[0].effectiveAC, 16);
  assert.equal(flankStrike.hits[0].defeated, true);
  assert.equal(foe.alive, false);
  assert.equal(foe.rt.respawnSec, RT_CONFIG.respawnSec);

  // Battle Surge heals p1 AND nearby ally p2 (10 ft away <= 15 ft range)
  advanceTicks(scene, entities, 6, 0.05, 1000);
  const surgeRes = triggerRealtimeSkill(p1, 'surge', {
    entities,
    scene,
    nowMs: 1400,
    rng: createFixedRng([5]), // 1d8+4 -> 5+4 = 9 HP
  });
  assert.equal(surgeRes.ok, true);
  assert.equal(p1.hp, 19);
  assert.equal(p2.hp, 21);

  // Advance 18s (360 ticks) -> defeated monster respawns at homeX/homeY with full HP!
  foe.x = 80;
  foe.y = 80;
  advanceTicks(scene, entities, 360, 0.05, 1500);
  assert.equal(foe.alive, true);
  assert.equal(foe.hp, foe.maxHp);
  assert.equal(foe.x, foe.rt.homeX);
  assert.equal(foe.y, foe.rt.homeY);

  // Demoralize inflicts Frightened on visible foe within 30 ft
  const demRes = triggerRealtimeSkill(p2, 'demoralize', {
    targetId: foe.id,
    entities,
    scene,
    nowMs: 20000,
    rng: createFixedRng([15]),
  });
  assert.equal(demRes.ok, true);
  assert.ok(foe.rt.frightened >= 1);
  assert.equal(foe.rt.frightenedSec, RT_SKILLS.demoralize.durationSec);

  // Downed player auto-revives at scene.safeSpawn after 6.0s (120 ticks)
  p1.hp = 0;
  p1.alive = false;
  p1.rt.respawnSec = 6.0;
  advanceTicks(scene, entities, 120, 0.05, 20000);
  assert.equal(p1.alive, true);
  assert.equal(p1.hp, p1.maxHp);
  assert.equal(p1.x, scene.safeSpawn.x);
  assert.equal(p1.y, scene.safeSpawn.y);
});

test('Geometry: isPointInAttackArc accurately evaluates cones, radii, and behind-attacker misses', () => {
  // Aiming East (0 rad), range 8.5 ft, 115 deg arc
  assert.equal(isPointInAttackArc(0, 0, 0, 8.5, 115, 6, 0, 2.5), true);
  assert.equal(isPointInAttackArc(0, 0, 0, 8.5, 115, 10.5, 0, 2.5), true); // edge of 2.5 ft radius touches 8.5 ft reach
  assert.equal(isPointInAttackArc(0, 0, 0, 8.5, 115, 12.0, 0, 2.5), false); // out of reach
  assert.equal(isPointInAttackArc(0, 0, 0, 8.5, 115, -5.0, 0, 2.5), false); // behind attacker
  assert.equal(isPointInAttackArc(0, 0, 0, 8.5, 360, -5.0, 0, 2.5), true); // 360 deg aura hits behind
});

test('Concurrent Stress Test: 100 players + 20 monsters ticking simultaneously at 20 Hz finishes in < 15 ms/tick', () => {
  const tavern = createTavernBattleMap();
  // Open doors so monsters actively run LoS scans, movement collision, and windups across the full map!
  for (const w of tavern.walls) {
    if (w.type === 'door') w.open = true;
  }

  const rng = createMulberry32(20261217);
  const entities = [];

  for (let i = 0; i < 100; i++) {
    const col = i % 10;
    const row = Math.floor(i / 10);
    entities.push(makePlayer(`stress-p-${i}`, {
      x: 15 + col * 9.5,
      y: 14 + row * 7.0,
      hp: 30,
      maxHp: 30,
    }));
  }

  for (let m = 0; m < 20; m++) {
    entities.push(makeMonster(`stress-m-${m}`, {
      x: 20 + (m % 5) * 20,
      y: 20 + Math.floor(m / 5) * 16,
      hp: 45,
      maxHp: 45,
    }));
  }

  // Warmup JIT (5 ticks)
  for (let w = 0; w < 5; w++) {
    stepRealtimeShard(tavern, entities, 0.05, 50000 + w * 50, rng);
  }

  // Benchmark 40 consecutive 20 Hz ticks (2 full seconds of live MMO combat!)
  const tickCount = 40;
  let maxTickMs = 0;
  const totalStart = performance.now();

  for (let t = 0; t < tickCount; t++) {
    const t0 = performance.now();
    stepRealtimeShard(tavern, entities, 0.05, 60000 + t * 50, rng);
    const elapsed = performance.now() - t0;
    if (elapsed > maxTickMs) maxTickMs = elapsed;
  }

  const avgTickMs = (performance.now() - totalStart) / tickCount;
  assert.ok(
    avgTickMs < 15,
    `Average 20 Hz tick exceeded 15 ms budget (avg=${avgTickMs.toFixed(2)} ms, max=${maxTickMs.toFixed(2)} ms)`
  );
  assert.ok(
    maxTickMs < 15,
    `Worst-case 20 Hz tick exceeded 15 ms budget (max=${maxTickMs.toFixed(2)} ms, avg=${avgTickMs.toFixed(2)} ms)`
  );
});

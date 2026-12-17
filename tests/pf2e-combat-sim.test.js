import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createSimulationPreset,
  performCombatAction,
  runAutoCombat,
  runMonteCarloBatch,
  isFlankedBy,
  applyDamageToCombatant,
} from '../shared/pf2e/combat-engine.js';
import { applyCondition } from '../shared/pf2e/conditions.js';

test('Deterministic Combat Simulation: identical seed produces identical battle outcome', () => {
  const runA = runAutoCombat('goblin-ambush', { seed: 991234 });
  const runB = runAutoCombat('goblin-ambush', { seed: 991234 });
  assert.equal(runA.winner, runB.winner);
  assert.equal(runA.round, runB.round);
  assert.equal(runA.telemetry.totalDamage, runB.telemetry.totalDamage);
  assert.ok(runA.telemetry.strikes > 0);
});

test('Gridless Flanking geometry & Shield Block Hardness mitigation', () => {
  const target = { id: 'orc', team: 'enemy', x: 50, y: 50, radiusFt: 2.5, alive: true, hp: 20, maxHp: 20, ac: 16, strikes: [{ reachFt: 5 }], conditions: [] };
  const allyA = { id: 'a', team: 'party', x: 43, y: 50, radiusFt: 2.5, alive: true, hp: 20, strikes: [{ reachFt: 5 }], conditions: [] };
  const allyB = { id: 'b', team: 'party', x: 57, y: 50, radiusFt: 2.5, alive: true, hp: 20, strikes: [{ reachFt: 5 }], conditions: [] };
  assert.equal(isFlankedBy(target, allyA, [target, allyA, allyB]), true);

  // Shield Block Hardness 5 reduces 12 incoming damage to 7!
  const hero = {
    id: 'h', name: 'Hero', kind: 'pc', hp: 20, maxHp: 20, tempHp: 0, alive: true, reactionsLeft: 1,
    shield: { name: 'Steel Shield', hardness: 5, currentHp: 20, maxHp: 20, bt: 10 },
    conditions: applyCondition([], 'shield-raised', { value: 2 }),
  };
  const dmg = applyDamageToCombatant(hero, { rawDamage: 12, damageType: 'slashing' });
  assert.equal(dmg.shieldAbsorbed, 5);
  assert.equal(dmg.applied, 7);
  assert.equal(hero.hp, 13);
  assert.equal(hero.shield.currentHp, 13);
});

test('Forced Nat 20 Critical Strike & 25x Monte-Carlo AI Combat Simulation', () => {
  const { encounter, rng } = createSimulationPreset('duel-1v1', 777);
  const hero = encounter.combatants.find((c) => c.team === 'party');
  const enemy = encounter.combatants.find((c) => c.team === 'enemy');
  hero.x = 50; hero.y = 60; enemy.x = 56; enemy.y = 60;
  encounter.forcedNextDie = 20;
  const res = performCombatAction(encounter, { type: 'strike', actorId: hero.id, targetId: enemy.id }, rng);
  assert.equal(res.ok, true);
  assert.equal(res.check.isNatural20, true);
  assert.ok(res.damageApplied > 0);

  const mc = runMonteCarloBatch('duel-1v1', 25, 42);
  assert.equal(mc.runs, 25);
  assert.ok(mc.avgRounds >= 1);
  assert.equal(Number((mc.partyWinRate + mc.enemyWinRate).toFixed(0)), 100);
});

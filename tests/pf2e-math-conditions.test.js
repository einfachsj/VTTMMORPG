import test from 'node:test';
import assert from 'node:assert/strict';

import {
  evaluateDegreeOfSuccess,
  resolveModifiers,
  createModifier,
  performCheck,
  computeMAP,
  parseDiceExpression,
  rollDice,
  createMulberry32,
  createFixedRng,
} from '../shared/pf2e/math.js';
import {
  CONDITIONS_CATALOG,
  expandConditions,
  applyCondition,
  getActionsAtStartOfTurn,
  reduceConditionsAtEndOfTurn,
  collectConditionModifiers,
} from '../shared/pf2e/conditions.js';
import { DEGREE_OF_SUCCESS } from '../shared/pf2e/constants.js';

test('PF2e Degrees of Success: exact +10/-10 and Nat 20/Nat 1 shift edge cases', () => {
  // Normal beats DC by >=10 -> Crit Success
  assert.equal(evaluateDegreeOfSuccess(15, 30, 20).degree, DEGREE_OF_SUCCESS.CRITICAL_SUCCESS);
  // Nat 20 on an impossible DC (20+1 = 21 vs DC 35 -> Crit Fail shifted up to Failure!)
  assert.equal(evaluateDegreeOfSuccess(20, 21, 35).degree, DEGREE_OF_SUCCESS.FAILURE);
  // Nat 20 on Failure (20+5 = 25 vs DC 30 -> Failure shifted up to Success, NOT Crit!)
  assert.equal(evaluateDegreeOfSuccess(20, 25, 30).degree, DEGREE_OF_SUCCESS.SUCCESS);
  // Nat 1 on easy DC (1+25 = 26 vs DC 15 -> Crit Success shifted down to Success!)
  assert.equal(evaluateDegreeOfSuccess(1, 26, 15).degree, DEGREE_OF_SUCCESS.SUCCESS);
  // Flat check ignores Nat 20/Nat 1 shift
  assert.equal(evaluateDegreeOfSuccess(20, 20, 35, { isFlatCheck: true }).degree, DEGREE_OF_SUCCESS.CRITICAL_FAILURE);
});

test('PF2e Modifier Stacking: typed bonuses/penalties never stack, untyped penalties do stack', () => {
  const mods = [
    createModifier({ slug: 'bless', label: 'Bless', value: 1, type: 'status' }),
    createModifier({ slug: 'heroism', label: 'Heroism', value: 2, type: 'status' }),
    createModifier({ slug: 'frightened', label: 'Frightened 1', value: -1, type: 'status' }),
    createModifier({ slug: 'sickened', label: 'Sickened 2', value: -2, type: 'status' }),
    createModifier({ slug: 'shield', label: 'Shield', value: 2, type: 'circumstance' }),
    createModifier({ slug: 'map', label: 'MAP', value: -5, type: 'untyped' }),
    createModifier({ slug: 'range', label: 'Range', value: -2, type: 'untyped' }),
  ];
  const res = resolveModifiers(mods, 10);
  // Base 10 + Status(+2, -2) + Circumstance(+2) + Untyped(-5, -2) = 5
  assert.equal(res.total, 5);
  assert.equal(res.suppressed.length, 2); // bless (+1) and frightened (-1) suppressed!
});

test('PF2e Fortune & Misfortune cancel each other out', () => {
  const res = performCheck({ baseModifier: 5, dc: 15, fortune: true, misfortune: true, rng: createFixedRng([12, 2]) });
  assert.equal(res.fortuneApplied, false);
  assert.equal(res.misfortuneApplied, false);
  assert.equal(res.rolls.length, 1);
  assert.equal(res.dieRoll, 12);
});

test('PF2e MAP: Standard, Agile & Flurry Ranger progressions', () => {
  assert.deepEqual([0, 1, 2, 3].map((i) => computeMAP(i)), [0, -5, -10, -10]);
  assert.deepEqual([0, 1, 2].map((i) => computeMAP(i, { agile: true })), [0, -4, -8]);
  assert.deepEqual([0, 1, 2].map((i) => computeMAP(i, { flurryEdge: true })), [0, -3, -6]);
  assert.deepEqual([0, 1, 2].map((i) => computeMAP(i, { flurryEdge: true, agile: true })), [0, -2, -4]);
});

test('PF2e Conditions DAG: 45+ conditions, Restrained implications, Slowed/Stunned overlap & Frightened decay', () => {
  assert.ok(Object.keys(CONDITIONS_CATALOG).length >= 45);
  const expanded = expandConditions([{ slug: 'restrained' }]);
  const slugs = new Set(expanded.map((c) => c.slug));
  assert.ok(slugs.has('restrained'));
  assert.ok(slugs.has('grabbed'));
  assert.ok(slugs.has('off-guard'));
  assert.ok(slugs.has('immobilized'));

  // Slowed 1 + Stunned 2 overlap via max() -> loses 2 actions (not 3!), 0 reactions, stunned consumed!
  const budget = getActionsAtStartOfTurn([{ slug: 'slowed', value: 1 }, { slug: 'stunned', value: 2 }]);
  assert.equal(budget.actions, 1);
  assert.equal(budget.reactions, 0);
  assert.equal(budget.stunnedConsumed, 2);

  // Frightened 2 reduces to Frightened 1 at end of turn
  const conds = applyCondition([], 'frightened', { value: 2 });
  const after = reduceConditionsAtEndOfTurn(conds);
  assert.equal(after.conditions.find((c) => c.slug === 'frightened')?.value, 1);

  // Off-Guard applies -2 circumstance AC
  const acMods = collectConditionModifiers([{ slug: 'flat-footed' }], 'ac');
  assert.equal(acMods[0].value, -2);
  assert.equal(acMods[0].type, 'circumstance');
});

test('Safe Dice Parser & Deterministic Mulberry32 PRNG', () => {
  const rng1 = createMulberry32(424242);
  const rng2 = createMulberry32(424242);
  assert.equal(rollDice('3d8+5', rng1).total, rollDice('3d8+5', rng2).total);
  assert.throws(() => parseDiceExpression('999d999'));
  assert.throws(() => parseDiceExpression('process.exit(1)'));
});

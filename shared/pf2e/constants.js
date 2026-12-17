/**
 * AETHERFALL // Pathfinder 2E (Remaster) Core Constants
 * 100% isomorphic ESM — zero Node builtins or browser globals.
 */

export const PF2E_VERSION = 'remaster-2026.1';

export const ATTRIBUTES = Object.freeze(['str', 'dex', 'con', 'int', 'wis', 'cha']);

export const ATTRIBUTE_LABELS = Object.freeze({
  str: { en: 'Strength', de: 'Stärke', short: 'STR' },
  dex: { en: 'Dexterity', de: 'Geschicklichkeit', short: 'DEX' },
  con: { en: 'Constitution', de: 'Konstitution', short: 'CON' },
  int: { en: 'Intelligence', de: 'Intelligenz', short: 'INT' },
  wis: { en: 'Wisdom', de: 'Weisheit', short: 'WIS' },
  cha: { en: 'Charisma', de: 'Charisma', short: 'CHA' },
});

export const PROFICIENCY = Object.freeze({
  UNTRAINED: 0,
  TRAINED: 1,
  EXPERT: 2,
  MASTER: 3,
  LEGENDARY: 4,
});

export const PROFICIENCY_LABELS = Object.freeze({
  0: { code: 'U', en: 'Untrained', de: 'Ungeübt', bonus: 0 },
  1: { code: 'T', en: 'Trained', de: 'Geübt', bonus: 2 },
  2: { code: 'E', en: 'Expert', de: 'Experte', bonus: 4 },
  3: { code: 'M', en: 'Master', de: 'Meister', bonus: 6 },
  4: { code: 'L', en: 'Legendary', de: 'Legendär', bonus: 8 },
});

export const DEGREE_OF_SUCCESS = Object.freeze({
  CRITICAL_FAILURE: 0,
  FAILURE: 1,
  SUCCESS: 2,
  CRITICAL_SUCCESS: 3,
});

export const DEGREE_LABELS = Object.freeze({
  0: { key: 'criticalFailure', en: 'Critical Failure', de: 'Kritischer Fehlschlag', color: '#ef4444' },
  1: { key: 'failure', en: 'Failure', de: 'Fehlschlag', color: '#f97316' },
  2: { key: 'success', en: 'Success', de: 'Erfolg', color: '#22c55e' },
  3: { key: 'criticalSuccess', en: 'Critical Success', de: 'Kritischer Erfolg', color: '#f5cf7b' },
});

export const MODIFIER_TYPES = Object.freeze(['circumstance', 'item', 'status', 'untyped']);

export const SIMPLE_DCS = Object.freeze({
  untrained: 10,
  trained: 15,
  expert: 20,
  master: 30,
  legendary: 40,
});

/** Official PF2e Level-Based DCs (Levels -1 through 25) */
export const LEVEL_BASED_DCS = Object.freeze({
  '-1': 13, 0: 14, 1: 15, 2: 16, 3: 18, 4: 19, 5: 20,
  6: 22, 7: 23, 8: 24, 9: 26, 10: 27, 11: 28, 12: 30,
  13: 31, 14: 32, 15: 34, 16: 35, 17: 36, 18: 38, 19: 39,
  20: 40, 21: 42, 22: 44, 23: 46, 24: 48, 25: 50,
});

export const DC_ADJUSTMENTS = Object.freeze({
  incrediblyEasy: -10,
  veryEasy: -5,
  easy: -2,
  standard: 0,
  hard: 2,
  veryHard: 5,
  incrediblyHard: 10,
});

export const DAMAGE_TYPES = Object.freeze([
  'bludgeoning', 'piercing', 'slashing', 'bleed',
  'acid', 'cold', 'electricity', 'fire', 'sonic',
  'vitality', 'void', 'spirit', 'mental', 'poison', 'force', 'precision',
]);

export const SPELL_TRADITIONS = Object.freeze(['arcane', 'divine', 'occult', 'primal']);

export const SAVES = Object.freeze(['fortitude', 'reflex', 'will']);

export const SAVE_ATTRIBUTES = Object.freeze({
  fortitude: 'con',
  reflex: 'dex',
  will: 'wis',
});

/** Gridless token radii & reach in exact Feet (1.0 world unit = 1.0 ft) */
export const SIZE_METRICS = Object.freeze({
  tiny: { label: 'Tiny', spaceFt: 2.5, radiusFt: 1.25, defaultReachFt: 0 },
  small: { label: 'Small', spaceFt: 5.0, radiusFt: 2.5, defaultReachFt: 5 },
  medium: { label: 'Medium', spaceFt: 5.0, radiusFt: 2.5, defaultReachFt: 5 },
  large: { label: 'Large', spaceFt: 10.0, radiusFt: 5.0, defaultReachFt: 10 },
  huge: { label: 'Huge', spaceFt: 15.0, radiusFt: 7.5, defaultReachFt: 15 },
  gargantuan: { label: 'Gargantuan', spaceFt: 20.0, radiusFt: 10.0, defaultReachFt: 20 },
});

export const ACTION_COSTS = Object.freeze({
  FREE: 'free',
  REACTION: 'reaction',
  ONE: 1,
  TWO: 2,
  THREE: 3,
});

/** Currency strictly integer cp (1 sp = 10 cp, 1 gp = 100 cp, 1 pp = 1000 cp) */
export const COIN_VALUES_CP = Object.freeze({
  cp: 1,
  sp: 10,
  gp: 100,
  pp: 1000,
});

export const STARTING_WEALTH_L1_CP = 1500; // 15 gp
export const BULK_UNITS_PER_BULK = 10; // 1 Light = 1, 1 Bulk = 10
export const COINS_PER_BULK = 1000;
export const MAX_INVESTED_ITEMS = 10;

/** Official PF2e Item-Level Reference Prices in Copper Pieces (Permanent Items) */
export const ITEM_LEVEL_PRICE_CP = Object.freeze({
  0: 100, 1: 1500, 2: 3500, 3: 6000, 4: 10000, 5: 16000,
  6: 25000, 7: 36000, 8: 50000, 9: 70000, 10: 100000,
  11: 140000, 12: 200000, 13: 300000, 14: 450000, 15: 650000,
  16: 1000000, 17: 1500000, 18: 2400000, 19: 4000000, 20: 7000000,
});

/** Official PF2e Remaster Earn Income Daily Rates in Copper Pieces (Task Level 0..20) */
export const EARN_INCOME_TABLE_CP = Object.freeze({
  0:  { fail: 1,    trained: 5,     expert: 5,     master: 5,      legendary: 5 },
  1:  { fail: 2,    trained: 20,    expert: 20,    master: 20,     legendary: 20 },
  2:  { fail: 4,    trained: 30,    expert: 30,    master: 30,     legendary: 30 },
  3:  { fail: 8,    trained: 50,    expert: 50,    master: 50,     legendary: 50 },
  4:  { fail: 10,   trained: 70,    expert: 80,    master: 80,     legendary: 80 },
  5:  { fail: 20,   trained: 90,    expert: 100,   master: 100,    legendary: 100 },
  6:  { fail: 30,   trained: 150,   expert: 200,   master: 200,    legendary: 200 },
  7:  { fail: 40,   trained: 200,   expert: 250,   master: 250,    legendary: 250 },
  8:  { fail: 50,   trained: 250,   expert: 300,   master: 300,    legendary: 300 },
  9:  { fail: 60,   trained: 300,   expert: 400,   master: 400,    legendary: 400 },
  10: { fail: 70,   trained: 400,   expert: 500,   master: 600,    legendary: 600 },
  11: { fail: 80,   trained: 500,   expert: 600,   master: 800,    legendary: 800 },
  12: { fail: 90,   trained: 600,   expert: 800,   master: 1000,   legendary: 1000 },
  13: { fail: 100,  trained: 700,   expert: 1000,  master: 1500,   legendary: 1500 },
  14: { fail: 150,  trained: 800,   expert: 1500,  master: 2000,   legendary: 2000 },
  15: { fail: 200,  trained: 1000,  expert: 2000,  master: 2800,   legendary: 2800 },
  16: { fail: 250,  trained: 1300,  expert: 2500,  master: 3600,   legendary: 4000 },
  17: { fail: 300,  trained: 1500,  expert: 3000,  master: 4500,   legendary: 5500 },
  18: { fail: 400,  trained: 2000,  expert: 4500,  master: 7000,   legendary: 9000 },
  19: { fail: 600,  trained: 3000,  expert: 6000,  master: 10000,  legendary: 13000 },
  20: { fail: 800,  trained: 4000,  expert: 7500,  master: 15000,  legendary: 20000 },
});

/** PF2e Party Treasure by Level (in cp, 4-player benchmark) */
export const PARTY_TREASURE_BY_LEVEL_CP = Object.freeze({
  1: 17500, 2: 30000, 3: 50000, 4: 85000, 5: 135000,
  6: 200000, 7: 290000, 8: 400000, 9: 570000, 10: 800000,
  11: 1150000, 12: 1650000, 13: 2500000, 14: 3650000, 15: 5450000,
  16: 8250000, 17: 12800000, 18: 20800000, 19: 35500000, 20: 49000000,
});

/** Creature XP by relative delta (creatureLevel - partyLevel) */
export const CREATURE_XP_BY_DELTA = Object.freeze({
  '-4': 10, '-3': 15, '-2': 20, '-1': 30, 0: 40,
  1: 60, 2: 80, 3: 120, 4: 160,
});

export function getLevelBasedDC(level, adjustment = 0) {
  const clamped = Math.max(-1, Math.min(25, Math.round(Number(level) || 0)));
  return (LEVEL_BASED_DCS[clamped] ?? 14) + (Number(adjustment) || 0);
}

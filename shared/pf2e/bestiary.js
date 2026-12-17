/**
 * AETHERFALL // Pathfinder 2E (Remaster) Bestiary, Hazards & Encounter Budget
 * 24 curated PF2e creatures (Level -1 to Level 20) with tactical AI profiles,
 * Elite/Weak adjustments, Encounter XP budgets, and Hazards.
 */

import { CREATURE_XP_BY_DELTA } from './constants.js';

export const BESTIARY = Object.freeze({
  'giant-rat': {
    id: 'giant-rat', name: 'Giant Rat', de: 'Riesenratte', level: -1, size: 'small', role: 'skirmisher',
    hp: 8, ac: 15, perception: 5, speedFt: 30, saves: { fortitude: 6, reflex: 7, will: 3 },
    strikes: [{ name: 'Jaws', bonus: 7, damage: '1d6+1', type: 'piercing', traits: ['agile', 'finesse'], reachFt: 5 }],
    lootCp: 50, traits: ['animal'], color: '#8d6e63',
  },
  'goblin-warrior': {
    id: 'goblin-warrior', name: 'Goblin Warrior', de: 'Goblin-Krieger', level: -1, size: 'small', role: 'skirmisher',
    hp: 6, ac: 16, perception: 2, speedFt: 25, saves: { fortitude: 5, reflex: 7, will: 3 },
    strikes: [
      { name: 'Dogslicer', bonus: 8, damage: '1d6', type: 'slashing', traits: ['agile', 'backstabber', 'finesse'], reachFt: 5 },
      { name: 'Shortbow', bonus: 8, damage: '1d6', type: 'piercing', traits: ['deadly-d10'], rangeFt: 60 },
    ],
    abilities: ['Goblin Scuttle'], lootCp: 120, traits: ['goblin', 'humanoid'], color: '#4caf50',
  },
  'skeleton-guard': {
    id: 'skeleton-guard', name: 'Skeleton Guard', de: 'Skelettwächter', level: -1, size: 'medium', role: 'brute',
    hp: 4, ac: 16, perception: 2, speedFt: 25, saves: { fortitude: 2, reflex: 8, will: 2 },
    resistances: { cold: 5, electricity: 5, fire: 5, piercing: 5, slashing: 5 }, immunities: ['bleed', 'poison', 'mental'],
    strikes: [
      { name: 'Scimitar', bonus: 6, damage: '1d6+2', type: 'slashing', traits: ['forceful', 'sweep'], reachFt: 5 },
      { name: 'Claw', bonus: 6, damage: '1d4+2', type: 'slashing', traits: ['agile', 'finesse'], reachFt: 5 },
    ],
    lootCp: 100, traits: ['skeleton', 'undead'], color: '#cfd8dc',
  },
  'zombie-shambler': {
    id: 'zombie-shambler', name: 'Zombie Shambler', de: 'Schlurfender Zombie', level: -1, size: 'medium', role: 'brute',
    hp: 20, ac: 12, perception: 0, speedFt: 25, saves: { fortitude: 6, reflex: 0, will: 2 },
    weaknesses: { vitality: 5, slashing: 5 }, immunities: ['bleed', 'poison', 'mental'],
    conditions: [{ slug: 'slowed', value: 1 }],
    strikes: [{ name: 'Fist', bonus: 7, damage: '1d6+3', type: 'bludgeoning', traits: [], reachFt: 5 }],
    lootCp: 80, traits: ['undead', 'zombie'], color: '#689f38',
  },
  'orc-brute': {
    id: 'orc-brute', name: 'Orc Brute', de: 'Ork-Schläger', level: 0, size: 'medium', role: 'brute',
    hp: 15, ac: 15, perception: 5, speedFt: 25, saves: { fortitude: 7, reflex: 4, will: 2 },
    strikes: [
      { name: 'Fist', bonus: 7, damage: '1d4+3', type: 'bludgeoning', traits: ['agile'], reachFt: 5 },
      { name: 'Javelin', bonus: 5, damage: '1d6+3', type: 'piercing', traits: ['thrown-30'], rangeFt: 30 },
    ],
    abilities: ['Ferocity'], lootCp: 250, traits: ['orc', 'humanoid'], color: '#558b2f',
  },
  'bandit-scout': {
    id: 'bandit-scout', name: 'Bandit Scout', de: 'Banditen-Späher', level: 1, size: 'medium', role: 'skirmisher',
    hp: 18, ac: 17, perception: 7, speedFt: 25, saves: { fortitude: 5, reflex: 9, will: 6 },
    strikes: [
      { name: 'Shortsword', bonus: 9, damage: '1d6+3', type: 'piercing', traits: ['agile', 'finesse'], reachFt: 5 },
      { name: 'Shortbow', bonus: 9, damage: '1d6+1', type: 'piercing', traits: ['deadly-d10'], rangeFt: 60 },
    ],
    lootCp: 450, traits: ['human', 'humanoid'], color: '#a1887f',
  },
  'goblin-pyro': {
    id: 'goblin-pyro', name: 'Goblin Pyro', de: 'Goblin-Pyromant', level: 1, size: 'small', role: 'artillery',
    hp: 15, ac: 16, perception: 4, speedFt: 25, saves: { fortitude: 5, reflex: 7, will: 6 },
    strikes: [
      { name: 'Torch', bonus: 7, damage: '1d4+1', type: 'fire', traits: [], reachFt: 5 },
      { name: 'Ignition Bolt', bonus: 8, damage: '2d4+2', type: 'fire', traits: [], rangeFt: 30 },
    ],
    spells: ['ignition', 'breathe-fire'], lootCp: 600, traits: ['goblin', 'humanoid'], color: '#ff7043',
  },
  'goblin-commando': {
    id: 'goblin-commando', name: 'Goblin Commando', de: 'Goblin-Kommando', level: 1, size: 'small', role: 'skirmisher',
    hp: 18, ac: 17, perception: 5, speedFt: 25, saves: { fortitude: 6, reflex: 8, will: 5 },
    strikes: [{ name: 'Horsechopper', bonus: 8, damage: '1d8+3', type: 'slashing', traits: ['reach', 'trip'], reachFt: 10 }],
    lootCp: 550, traits: ['goblin', 'humanoid'], color: '#66bb6a',
  },
  wolf: {
    id: 'wolf', name: 'Wolf', de: 'Wolf', level: 1, size: 'medium', role: 'skirmisher',
    hp: 24, ac: 15, perception: 7, speedFt: 35, saves: { fortitude: 7, reflex: 9, will: 5 },
    strikes: [{ name: 'Jaws', bonus: 9, damage: '1d6+2', type: 'piercing', traits: ['knockdown'], reachFt: 5 }],
    abilities: ['Pack Attack (+1d4 vs flanked)'], lootCp: 200, traits: ['animal'], color: '#90a4ae',
  },
  'hobgoblin-soldier': {
    id: 'hobgoblin-soldier', name: 'Hobgoblin Soldier', de: 'Hobgoblin-Soldat', level: 1, size: 'medium', role: 'brute',
    hp: 20, ac: 18, perception: 7, speedFt: 25, saves: { fortitude: 8, reflex: 7, will: 5 },
    strikes: [{ name: 'Longsword', bonus: 8, damage: '1d8+3', type: 'slashing', traits: ['versatile-p'], reachFt: 5 }],
    abilities: ['Formation (+1 AC near ally)'], lootCp: 500, traits: ['hobgoblin', 'humanoid'], color: '#ef5350',
  },
  'bugbear-thug': {
    id: 'bugbear-thug', name: 'Bugbear Thug', de: 'Grottenschrat-Schläger', level: 2, size: 'medium', role: 'brute',
    hp: 34, ac: 18, perception: 8, speedFt: 25, saves: { fortitude: 9, reflex: 7, will: 6 },
    strikes: [{ name: 'Bastard Sword', bonus: 10, damage: '1d12+4', type: 'slashing', traits: [], reachFt: 5 }],
    lootCp: 900, traits: ['goblin', 'humanoid'], color: '#795548',
  },
  ghoul: {
    id: 'ghoul', name: 'Ghoul', de: 'Ghul', level: 1, size: 'medium', role: 'skirmisher',
    hp: 20, ac: 16, perception: 7, speedFt: 30, saves: { fortitude: 4, reflex: 9, will: 5 },
    immunities: ['bleed', 'poison'],
    strikes: [
      { name: 'Jaws', bonus: 9, damage: '1d6+1', type: 'piercing', traits: ['finesse'], reachFt: 5 },
      { name: 'Claw', bonus: 9, damage: '1d4+1', type: 'slashing', traits: ['agile', 'finesse'], reachFt: 5 },
    ],
    lootCp: 450, traits: ['ghoul', 'undead'], color: '#80cbc4',
  },
  'ogre-warrior': {
    id: 'ogre-warrior', name: 'Ogre Warrior', de: 'Oger-Krieger', level: 3, size: 'large', role: 'brute',
    hp: 50, ac: 17, perception: 6, speedFt: 25, saves: { fortitude: 12, reflex: 6, will: 6 },
    strikes: [{ name: 'Ogre Hook', bonus: 12, damage: '1d10+7', type: 'piercing', traits: ['deadly-d10', 'reach', 'trip'], deadlyDie: 10, reachFt: 10 }],
    lootCp: 1600, traits: ['giant', 'humanoid'], color: '#8d6e63',
  },
  minotaur: {
    id: 'minotaur', name: 'Minotaur', de: 'Minotaurus', level: 4, size: 'large', role: 'brute',
    hp: 70, ac: 20, perception: 12, speedFt: 25, saves: { fortitude: 13, reflex: 10, will: 10 },
    strikes: [
      { name: 'Greataxe', bonus: 14, damage: '1d12+8', type: 'slashing', traits: ['reach', 'sweep'], reachFt: 10 },
      { name: 'Horns', bonus: 14, damage: '1d8+6', type: 'piercing', traits: [], reachFt: 5 },
    ],
    lootCp: 2400, traits: ['beast', 'humanoid'], color: '#a1432c',
  },
  owlbear: {
    id: 'owlbear', name: 'Owlbear', de: 'Eulenbär', level: 4, size: 'large', role: 'boss',
    hp: 70, ac: 21, perception: 13, speedFt: 25, saves: { fortitude: 13, reflex: 9, will: 11 },
    strikes: [
      { name: 'Talon', bonus: 14, damage: '1d10+6', type: 'piercing', traits: ['agile'], reachFt: 5 },
      { name: 'Beak', bonus: 14, damage: '1d12+6', type: 'piercing', traits: [], reachFt: 5 },
    ],
    abilities: ['Bloodcurdling Screech (AoE Frightened)', 'Gnaw'], lootCp: 2800, traits: ['animal'], color: '#d4a64a',
  },
  troll: {
    id: 'troll', name: 'Troll', de: 'Troll', level: 5, size: 'large', role: 'brute',
    hp: 115, ac: 20, perception: 11, speedFt: 30, saves: { fortitude: 16, reflex: 11, will: 8 },
    weaknesses: { fire: 10, acid: 10 }, regeneration: 20,
    strikes: [
      { name: 'Jaws', bonus: 14, damage: '2d10+5', type: 'piercing', traits: ['reach'], reachFt: 10 },
      { name: 'Claw', bonus: 14, damage: '2d8+5', type: 'slashing', traits: ['agile', 'reach'], reachFt: 10 },
    ],
    lootCp: 4200, traits: ['giant', 'troll'], color: '#388e3c',
  },
  wyvern: {
    id: 'wyvern', name: 'Wyvern', de: 'Wyvern', level: 6, size: 'large', role: 'boss',
    hp: 95, ac: 24, perception: 14, speedFt: 40, saves: { fortitude: 16, reflex: 14, will: 12 },
    strikes: [
      { name: 'Fangs', bonus: 17, damage: '2d8+6', type: 'piercing', traits: ['reach'], reachFt: 10 },
      { name: 'Stinger', bonus: 17, damage: '2d6+6', type: 'poison', traits: ['agile', 'reach'], reachFt: 10 },
    ],
    lootCp: 6500, traits: ['dragon'], color: '#7b1fa2',
  },
  'young-red-dragon': {
    id: 'young-red-dragon', name: 'Young Cinder Dragon', de: 'Junger Glutdrache', level: 10, size: 'large', role: 'boss',
    hp: 210, ac: 30, perception: 20, speedFt: 40, saves: { fortitude: 21, reflex: 19, will: 20 },
    immunities: ['fire'], weaknesses: { cold: 10 },
    strikes: [
      { name: 'Jaws', bonus: 23, damage: '2d12+12', type: 'piercing', traits: ['fire', 'reach'], reachFt: 10 },
      { name: 'Claw', bonus: 23, damage: '2d10+12', type: 'slashing', traits: ['agile'], reachFt: 5 },
    ],
    spells: ['fireball'], lootCp: 25000, traits: ['dragon', 'fire'], color: '#d32f2f',
  },
  lich: {
    id: 'lich', name: 'Ancient Lich', de: 'Uralter Lich', level: 12, size: 'medium', role: 'controller',
    hp: 190, ac: 31, perception: 22, speedFt: 25, saves: { fortitude: 19, reflex: 22, will: 25 },
    resistances: { cold: 10, physical: 10 }, immunities: ['poison', 'bleed'],
    strikes: [{ name: 'Paralyzing Hand', bonus: 24, damage: '4d8', type: 'void', traits: ['finesse'], reachFt: 5 }],
    spells: ['chain-lightning', 'fireball', 'slow', 'fear'], lootCp: 50000, traits: ['undead'], color: '#7c4dff',
  },
  'pit-fiend': {
    id: 'pit-fiend', name: 'Pit Fiend Overlord', de: 'Grubenunhold', level: 20, size: 'large', role: 'boss',
    hp: 400, ac: 46, perception: 37, speedFt: 35, saves: { fortitude: 38, reflex: 35, will: 34 },
    immunities: ['fire', 'poison'], weaknesses: { holy: 15 },
    strikes: [
      { name: 'Jaws', bonus: 40, damage: '4d10+18', type: 'piercing', traits: ['reach'], reachFt: 10 },
      { name: 'Wing', bonus: 38, damage: '4d6+16', type: 'slashing', traits: ['agile', 'reach'], reachFt: 15 },
    ],
    spells: ['falling-stars', 'fireball'], lootCp: 250000, traits: ['fiend', 'devil'], color: '#b71c1c',
  },
});

export const HAZARDS = Object.freeze({
  'poisoned-dart-gallery': {
    id: 'poisoned-dart-gallery', name: 'Poisoned Dart Trap', level: 1, complex: false,
    stealthDC: 17, disableDC: 17, attackBonus: 11, damage: '1d6+2', damageType: 'piercing',
    summary: 'Ausgelöst bei Betreten der Druckplatte (Stealth/Thievery DC 17).',
  },
  'necrotic-rune-circle': {
    id: 'necrotic-rune-circle', name: 'Void Rune Circle', level: 2, complex: true,
    stealthDC: 18, disableDC: 18, save: 'fortitude', saveDC: 18, damage: '2d6', damageType: 'void', radiusFt: 10,
    summary: 'Komplexe Krypta-Falle: Pulsiert jede Runde 2d6 Void-Schaden (10 ft Burst).',
  },
  'arena-lava-grate': {
    id: 'arena-lava-grate', name: 'Molten Grate Vent', level: 3, complex: true,
    stealthDC: 15, disableDC: 20, save: 'reflex', saveDC: 19, damage: '2d6', damageType: 'fire', radiusFt: 10,
    summary: 'Feuergitter in der Ironspire Arena — verursacht 2d6 Feuer am Zugende.',
  },
});

export function getCreatureById(id, adjustment = 'normal') {
  const base = BESTIARY[id];
  if (!base) return null;
  if (adjustment === 'normal') return structuredClone(base);

  const delta = adjustment === 'elite' ? 1 : adjustment === 'weak' ? -1 : 0;
  const hpDelta = base.level <= 1 ? 10 : base.level <= 4 ? 15 : base.level <= 19 ? 20 : 30;
  return {
    ...structuredClone(base),
    name: `${adjustment === 'elite' ? 'Elite ' : 'Weak '}${base.name}`,
    level: base.level + delta,
    ac: base.ac + delta * 2,
    hp: Math.max(1, base.hp + delta * hpDelta),
    perception: base.perception + delta * 2,
    saves: {
      fortitude: base.saves.fortitude + delta * 2,
      reflex: base.saves.reflex + delta * 2,
      will: base.saves.will + delta * 2,
    },
    strikes: base.strikes.map((s) => ({ ...s, bonus: s.bonus + delta * 2 })),
  };
}

/** Official PF2e Encounter XP Budget & Threat Assessment */
export function evaluateEncounterBudget(partyLevel = 1, partySize = 4, creatureLevels = []) {
  let totalXp = 0;
  for (const lvl of creatureLevels) {
    const delta = Math.max(-4, Math.min(4, Math.round(lvl - partyLevel)));
    totalXp += CREATURE_XP_BY_DELTA[delta] ?? 40;
  }
  const scale = partySize / 4;
  const thresholds = {
    trivial: Math.round(40 * scale),
    low: Math.round(60 * scale),
    moderate: Math.round(80 * scale),
    severe: Math.round(120 * scale),
    extreme: Math.round(160 * scale),
  };
  let threat = 'trivial';
  if (totalXp >= thresholds.extreme) threat = 'extreme';
  else if (totalXp >= thresholds.severe) threat = 'severe';
  else if (totalXp >= thresholds.moderate) threat = 'moderate';
  else if (totalXp >= thresholds.low) threat = 'low';

  return { partyLevel, partySize, totalXp, threat, thresholds };
}

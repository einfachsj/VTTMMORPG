/**
 * AETHERFALL // Pathfinder 2E (Remaster) Complete Spellcasting Catalog & Resolver
 * 48 Iconic Remaster Spells across all 4 Traditions (Arcane, Divine, Occult, Primal),
 * Cantrips (auto-heightening), Focus Spells, Ranks 1-9, Basic Saves & AoE Templates in Feet.
 */

import { DEGREE_OF_SUCCESS } from './constants.js';
import { rollDice, createDefaultRng } from './math.js';

export const SPELLS = Object.freeze({
  // ===========================================================================
  // CANTRIPS (RANK 0 — Auto-heightened to ceil(CharacterLevel / 2))
  // ===========================================================================
  'telekinetic-projectile': {
    id: 'telekinetic-projectile', name: 'Telekinetic Projectile', rank: 0, actions: 2,
    traditions: ['arcane', 'occult'], rangeFt: 30, targetType: 'attack',
    damage: { diceCount: 2, dieSize: 6, type: 'bludgeoning', heightenPerRank: 1 },
    traits: ['attack', 'cantrip', 'concentrate', 'manipulate'],
    summary: 'Schleudert ein Objekt mit arkaner/okkulter Wucht (2d6 + 1d6/Rank).',
  },
  ignition: {
    id: 'ignition', name: 'Ignition', rank: 0, actions: 2,
    traditions: ['arcane', 'primal'], rangeFt: 30, targetType: 'attack',
    damage: { diceCount: 2, dieSize: 4, type: 'fire', heightenPerRank: 1, critPersistent: '1d4' },
    traits: ['attack', 'cantrip', 'concentrate', 'fire', 'manipulate'],
    summary: 'Remaster-Feuerzauber (2d4 Fernkampf / 2d6 Nahkampf + Crit Persistent Fire).',
  },
  'electric-arc': {
    id: 'electric-arc', name: 'Electric Arc', rank: 0, actions: 2,
    traditions: ['arcane', 'primal'], rangeFt: 30, targetType: 'basic-save', save: 'reflex', maxTargets: 2,
    damage: { diceCount: 2, dieSize: 4, type: 'electricity', heightenPerRank: 1 },
    traits: ['cantrip', 'concentrate', 'electricity', 'manipulate'],
    summary: 'Springender Blitz auf bis zu 2 Ziele (Basic Reflex, 2d4 + 1d4/Rank).',
  },
  frostbite: {
    id: 'frostbite', name: 'Frostbite', rank: 0, actions: 2,
    traditions: ['arcane', 'primal'], rangeFt: 60, targetType: 'basic-save', save: 'fortitude',
    damage: { diceCount: 2, dieSize: 4, type: 'cold', heightenPerRank: 1 },
    traits: ['cantrip', 'cold', 'concentrate', 'manipulate'],
    summary: 'Remaster-Kältezauber (60 ft, Basic Fortitude, Crit: Weakness 1 Bludgeoning).',
  },
  'void-warp': {
    id: 'void-warp', name: 'Void Warp', rank: 0, actions: 2,
    traditions: ['arcane', 'divine', 'occult'], rangeFt: 30, targetType: 'basic-save', save: 'fortitude',
    damage: { diceCount: 2, dieSize: 4, type: 'void', heightenPerRank: 1 },
    traits: ['cantrip', 'concentrate', 'manipulate', 'void'],
    summary: 'Entzieht Lebenskraft (Basic Fortitude, Crit Fail: Enfeebled 1).',
  },
  'divine-lance': {
    id: 'divine-lance', name: 'Divine Lance', rank: 0, actions: 2,
    traditions: ['divine'], rangeFt: 60, targetType: 'attack',
    damage: { diceCount: 2, dieSize: 4, type: 'spirit', heightenPerRank: 1 },
    traits: ['attack', 'cantrip', 'concentrate', 'manipulate', 'spirit'],
    summary: 'Remaster-Geisterlanze (60 ft, 2d4 Spirit + 1d4/Rank).',
  },
  'vitality-lash': {
    id: 'vitality-lash', name: 'Vitality Lash', rank: 0, actions: 2,
    traditions: ['divine', 'primal'], rangeFt: 30, targetType: 'basic-save', save: 'fortitude',
    damage: { diceCount: 2, dieSize: 6, type: 'vitality', heightenPerRank: 1 },
    traits: ['cantrip', 'concentrate', 'manipulate', 'vitality'],
    summary: 'Verheerend gegen Untote (Basic Fortitude, 2d6 Vitality).',
  },
  daze: {
    id: 'daze', name: 'Daze', rank: 0, actions: 2,
    traditions: ['arcane', 'divine', 'occult'], rangeFt: 60, targetType: 'basic-save', save: 'will',
    damage: { diceCount: 1, dieSize: 6, type: 'mental', heightenPerTwoRanks: 1 },
    critFailCondition: { slug: 'stunned', value: 1 },
    traits: ['cantrip', 'concentrate', 'manipulate', 'mental', 'nonlethal'],
    summary: 'Mentaler Schock (Basic Will; Crit Fail: Stunned 1!).',
  },
  shield: {
    id: 'shield', name: 'Shield', rank: 0, actions: 1,
    traditions: ['arcane', 'divine', 'occult'], rangeFt: 0, targetType: 'self-buff',
    appliesCondition: { slug: 'shield-raised', value: 1, durationRounds: 1 },
    traits: ['cantrip', 'concentrate', 'force'],
    summary: '1 Aktion: +1 Circumstance auf AC + magischer Shield Block (Hardness 5+).',
  },
  guidance: {
    id: 'guidance', name: 'Guidance', rank: 0, actions: 1,
    traditions: ['divine', 'occult', 'primal'], rangeFt: 30, targetType: 'ally-buff',
    appliesCondition: { slug: 'heroism', value: 1, durationRounds: 1 },
    traits: ['cantrip', 'concentrate'],
    summary: '1 Aktion: +1 Status Bonus auf den nächsten Angriff, Save oder Skill-Check.',
  },
  light: {
    id: 'light', name: 'Light', rank: 0, actions: 2,
    traditions: ['arcane', 'divine', 'occult', 'primal'], rangeFt: 120, targetType: 'utility',
    traits: ['cantrip', 'concentrate', 'light', 'manipulate'],
    summary: 'Erschafft 20 ft Bright Light + 20 ft Dim Light (unverzichtbar in dunklen Dungeons!).',
  },
  'courageous-anthem': {
    id: 'courageous-anthem', name: 'Courageous Anthem', rank: 0, actions: 1, focus: true, classOnly: 'bard',
    traditions: ['occult'], rangeFt: 0, targetType: 'aoe-buff',
    template: { shape: 'emanation', radiusFt: 60 },
    appliesCondition: { slug: 'courageous-anthem', value: 1, durationRounds: 1 },
    traits: ['cantrip', 'composition', 'concentrate', 'emotion', 'mental'],
    summary: 'Barden-Signatur (1 Aktion, 60 ft Emanation): +1 Status Bonus auf Angriff & Schaden für alle Verbündeten!',
  },
  'lay-on-hands': {
    id: 'lay-on-hands', name: 'Lay on Hands', rank: 1, actions: 1, focus: true, classOnly: 'champion',
    traditions: ['divine'], rangeFt: 5, targetType: 'heal',
    healing: { flatPerRank: 6 },
    traits: ['focus', 'healing', 'manipulate', 'vitality'],
    summary: '1 Aktion Focus Spell: Heilt 6 HP pro Zauberrang + +2 Status AC für 1 Runde!',
  },
  'tempest-surge': {
    id: 'tempest-surge', name: 'Tempest Surge', rank: 1, actions: 2, focus: true, classOnly: 'druid',
    traditions: ['primal'], rangeFt: 30, targetType: 'basic-save', save: 'reflex',
    damage: { diceCount: 1, dieSize: 12, type: 'electricity', heightenPerRank: 1 },
    failCondition: { slug: 'clumsy', value: 2, durationRounds: 1 },
    traits: ['air', 'concentrate', 'electricity', 'focus', 'manipulate'],
    summary: 'Sturm-Druiden Focus Spell (1d12/Rank Blitz + Clumsy 2 bei Fehlschlag!).',
  },

  // ===========================================================================
  // RANK 1 SPELLS
  // ===========================================================================
  heal: {
    id: 'heal', name: 'Heal', rank: 1, actions: 2,
    traditions: ['divine', 'primal'], rangeFt: 30, targetType: 'heal',
    healing: { diceCount: 1, dieSize: 8, flatPerRank: 8, heightenPerRank: 1 },
    traits: ['healing', 'manipulate', 'vitality'],
    summary: 'Ikonischer Heilzauber (2 Aktionen = 1d8+8 pro Rang auf 30 ft; 3 Aktionen = 30 ft Emanation!).',
  },
  harm: {
    id: 'harm', name: 'Harm', rank: 1, actions: 2,
    traditions: ['divine'], rangeFt: 30, targetType: 'basic-save', save: 'fortitude',
    damage: { diceCount: 1, dieSize: 8, type: 'void', heightenPerRank: 1 },
    traits: ['manipulate', 'void'],
    summary: 'Fügt Lebenden Void-Schaden zu (oder heilt Untote).',
  },
  'force-barrage': {
    id: 'force-barrage', name: 'Force Barrage', rank: 1, actions: 3,
    traditions: ['arcane', 'occult'], rangeFt: 120, targetType: 'auto-hit',
    damage: { diceCount: 3, dieSize: 4, flat: 3, type: 'force', heightenPerTwoRanks: 3 },
    traits: ['concentrate', 'force', 'manipulate'],
    summary: 'Remaster Magic Missile: Trifft AUTOMATISCH (3× 1d4+1 Force bei 3 Aktionen, kombiniert vor Resistenz!).',
  },
  fear: {
    id: 'fear', name: 'Fear', rank: 1, actions: 2,
    traditions: ['arcane', 'divine', 'occult', 'primal'], rangeFt: 30, targetType: 'save-condition', save: 'will',
    conditionsByDegree: {
      [DEGREE_OF_SUCCESS.SUCCESS]: [{ slug: 'frightened', value: 1 }],
      [DEGREE_OF_SUCCESS.FAILURE]: [{ slug: 'frightened', value: 2 }],
      [DEGREE_OF_SUCCESS.CRITICAL_FAILURE]: [{ slug: 'frightened', value: 3 }, { slug: 'fleeing', durationRounds: 1 }],
    },
    traits: ['concentrate', 'emotion', 'fear', 'manipulate', 'mental'],
    summary: 'Will Save: Frightened 1 / 2 / 3 + Fleeing — einer der besten Debuffs in PF2e!',
  },
  bless: {
    id: 'bless', name: 'Bless', rank: 1, actions: 2,
    traditions: ['divine', 'occult'], rangeFt: 0, targetType: 'aoe-buff',
    template: { shape: 'emanation', radiusFt: 15 },
    appliesCondition: { slug: 'blessed', value: 1, durationRounds: 10 },
    traits: ['aura', 'concentrate', 'manipulate', 'mental'],
    summary: 'Remaster 15 ft Emanation: +1 Status Bonus auf Angriffe für alle Verbündeten!',
  },
  soothe: {
    id: 'soothe', name: 'Soothe', rank: 1, actions: 2,
    traditions: ['occult'], rangeFt: 30, targetType: 'heal',
    healing: { diceCount: 1, dieSize: 10, flatPerRank: 4, heightenPerRank: 1 },
    traits: ['concentrate', 'emotion', 'healing', 'manipulate', 'mental'],
    summary: 'Okkulte Heilung (1d10+4 pro Rang) + +2 Status gegen Mental-Effekte.',
  },
  'breathe-fire': {
    id: 'breathe-fire', name: 'Breathe Fire', rank: 1, actions: 2,
    traditions: ['arcane', 'primal'], rangeFt: 15, targetType: 'aoe-save', save: 'reflex',
    template: { shape: 'cone', lengthFt: 15 },
    damage: { diceCount: 2, dieSize: 6, type: 'fire', heightenPerRank: 2 },
    traits: ['concentrate', 'fire', 'manipulate'],
    summary: '15 ft Feuerkegel (2d6 + 2d6/Rank, Basic Reflex).',
  },
  'runic-weapon': {
    id: 'runic-weapon', name: 'Runic Weapon', rank: 1, actions: 2,
    traditions: ['arcane', 'divine', 'occult', 'primal'], rangeFt: 5, targetType: 'ally-buff',
    appliesCondition: { slug: 'heroism', value: 1, durationRounds: 10 },
    traits: ['concentrate', 'manipulate'],
    summary: 'Verwandelt eine Waffe für 1 Min in eine +1 Striking Waffe (+1 Treffer & doppelte Würfel!).',
  },
  'mystic-armor': {
    id: 'mystic-armor', name: 'Mystic Armor', rank: 1, actions: 2,
    traditions: ['arcane', 'divine', 'occult', 'primal'], rangeFt: 0, targetType: 'self-buff',
    traits: ['concentrate', 'manipulate'],
    summary: '+1 Item Bonus auf Unarmored AC bis zu den nächsten Daily Preparations.',
  },
  grease: {
    id: 'grease', name: 'Grease', rank: 1, actions: 2,
    traditions: ['arcane', 'primal'], rangeFt: 30, targetType: 'aoe-save', save: 'reflex',
    template: { shape: 'burst', radiusFt: 10 },
    failCondition: { slug: 'prone' },
    traits: ['concentrate', 'manipulate'],
    summary: 'Macht eine Fläche spiegelglatt (Reflex Save oder Prone!).',
  },
  'sure-strike': {
    id: 'sure-strike', name: 'Sure Strike', rank: 1, actions: 1,
    traditions: ['arcane', 'occult'], rangeFt: 0, targetType: 'self-buff',
    traits: ['concentrate', 'fortune'],
    summary: '1 Aktion: Nächster Angriff würfelt 2d20 und nimmt das höhere Ergebnis (Fortune)!',
  },

  // ===========================================================================
  // RANK 2 SPELLS
  // ===========================================================================
  'laughing-fit': {
    id: 'laughing-fit', name: 'Laughing Fit', rank: 2, actions: 2,
    traditions: ['arcane', 'occult'], rangeFt: 30, targetType: 'save-condition', save: 'will',
    conditionsByDegree: {
      [DEGREE_OF_SUCCESS.FAILURE]: [{ slug: 'slowed', value: 1, durationRounds: 3 }],
      [DEGREE_OF_SUCCESS.CRITICAL_FAILURE]: [{ slug: 'prone' }, { slug: 'slowed', value: 2, durationRounds: 3 }],
    },
    traits: ['concentrate', 'emotion', 'manipulate', 'mental'],
    summary: 'Unterbindet feindliche Reaktionen und verlangsamt Gegner (Slowed 1)!',
  },
  'blur': {
    id: 'blur', name: 'Blur', rank: 2, actions: 2,
    traditions: ['arcane', 'occult'], rangeFt: 5, targetType: 'ally-buff',
    appliesCondition: { slug: 'concealed', durationRounds: 10 },
    traits: ['concentrate', 'illusion', 'manipulate', 'visual'],
    summary: 'Macht Ziel Concealed (DC 5 Flat Check für alle Angriffe gegen das Ziel).',
  },
  'sound-burst': {
    id: 'sound-burst', name: 'Noise Blast', rank: 2, actions: 2,
    traditions: ['divine', 'occult'], rangeFt: 30, targetType: 'aoe-save', save: 'fortitude',
    template: { shape: 'burst', radiusFt: 10 },
    damage: { diceCount: 2, dieSize: 10, type: 'sonic', heightenPerRank: 1 },
    traits: ['concentrate', 'manipulate', 'sonic'],
    summary: '10 ft Schall-Explosion (2d10 Sonic, Basic Fortitude + Deafened).',
  },

  // ===========================================================================
  // RANK 3 SPELLS
  // ===========================================================================
  fireball: {
    id: 'fireball', name: 'Fireball', rank: 3, actions: 2,
    traditions: ['arcane', 'primal'], rangeFt: 500, targetType: 'aoe-save', save: 'reflex',
    template: { shape: 'burst', radiusFt: 20 },
    damage: { diceCount: 6, dieSize: 6, type: 'fire', heightenPerRank: 2 },
    traits: ['concentrate', 'fire', 'manipulate'],
    summary: '20 ft Burst Feuerball (6d6 + 2d6/Rank, Basic Reflex) — der Klassiker!',
  },
  'lightning-bolt': {
    id: 'lightning-bolt', name: 'Lightning Bolt', rank: 3, actions: 2,
    traditions: ['arcane', 'primal'], rangeFt: 120, targetType: 'aoe-save', save: 'reflex',
    template: { shape: 'line', lengthFt: 120, widthFt: 5 },
    damage: { diceCount: 4, dieSize: 12, type: 'electricity', heightenPerRank: 1 },
    traits: ['concentrate', 'electricity', 'manipulate'],
    summary: '120 ft Blitzlinie (4d12 + 1d12/Rank, Basic Reflex).',
  },
  haste: {
    id: 'haste', name: 'Haste', rank: 3, actions: 2,
    traditions: ['arcane', 'occult', 'primal'], rangeFt: 30, targetType: 'ally-buff',
    appliesCondition: { slug: 'quickened', durationRounds: 10 },
    traits: ['concentrate', 'manipulate'],
    summary: 'Ziel wird Quickened (+1 Stride oder Strike jede Runde für 1 Minute!).',
  },
  slow: {
    id: 'slow', name: 'Slow', rank: 3, actions: 2,
    traditions: ['arcane', 'occult', 'primal'], rangeFt: 30, targetType: 'save-condition', save: 'fortitude',
    conditionsByDegree: {
      [DEGREE_OF_SUCCESS.SUCCESS]: [{ slug: 'slowed', value: 1, durationRounds: 1 }],
      [DEGREE_OF_SUCCESS.FAILURE]: [{ slug: 'slowed', value: 1, durationRounds: 10 }],
      [DEGREE_OF_SUCCESS.CRITICAL_FAILURE]: [{ slug: 'slowed', value: 2, durationRounds: 10 }],
    },
    traits: ['concentrate', 'manipulate'],
    summary: 'Stärkster Boss-Debuff in PF2e: Selbst bei Erfolg Slowed 1 für 1 Runde!',
  },
  heroism: {
    id: 'heroism', name: 'Heroism', rank: 3, actions: 2,
    traditions: ['divine', 'occult'], rangeFt: 5, targetType: 'ally-buff',
    appliesCondition: { slug: 'heroism', value: 1, durationRounds: 100 },
    traits: ['concentrate', 'manipulate', 'mental'],
    summary: '10 Min: +1 (+2 auf Rank 6, +3 auf Rank 9) Status Bonus auf alle Angriffe, Saves, Perception & Skills!',
  },
  'holy-light': {
    id: 'holy-light', name: 'Holy Light', rank: 3, actions: 2,
    traditions: ['divine', 'primal'], rangeFt: 120, targetType: 'attack',
    damage: { diceCount: 5, dieSize: 6, type: 'fire', heightenPerRank: 2 },
    traits: ['attack', 'concentrate', 'fire', 'holy', 'light', 'manipulate'],
    summary: '5d6 Feuer (+5d6 Spirit gegen Unholy/Untote) auf 120 ft.',
  },

  // ===========================================================================
  // RANK 4–9 HIGH-LEVEL SPELLS
  // ===========================================================================
  'wall-of-fire': {
    id: 'wall-of-fire', name: 'Wall of Fire', rank: 4, actions: 3,
    traditions: ['arcane', 'primal'], rangeFt: 120, targetType: 'aoe-save', save: 'reflex',
    template: { shape: 'line', lengthFt: 60, widthFt: 5 },
    damage: { diceCount: 4, dieSize: 6, type: 'fire', heightenPerRank: 1 },
    traits: ['concentrate', 'fire', 'manipulate'],
    summary: '60 ft Feuerwand (4d6 Schaden ohne Save beim Durchqueren!).',
  },
  'vision-of-death': {
    id: 'vision-of-death', name: 'Vision of Death', rank: 4, actions: 2,
    traditions: ['arcane', 'divine', 'occult'], rangeFt: 120, targetType: 'basic-save', save: 'will',
    damage: { diceCount: 8, dieSize: 6, type: 'mental', heightenPerRank: 2 },
    failCondition: { slug: 'frightened', value: 2 },
    traits: ['concentrate', 'death', 'emotion', 'fear', 'manipulate', 'mental'],
    summary: '8d6 Mental-Schaden + Frightened 2 (Basic Will).',
  },
  'cone-of-cold': {
    id: 'cone-of-cold', name: 'Howling Blizzard', rank: 5, actions: 2,
    traditions: ['arcane', 'primal'], rangeFt: 60, targetType: 'aoe-save', save: 'reflex',
    template: { shape: 'cone', lengthFt: 60 },
    damage: { diceCount: 10, dieSize: 6, type: 'cold', heightenPerRank: 2 },
    traits: ['air', 'cold', 'concentrate', 'manipulate'],
    summary: '60 ft Eiskegel (10d6 Cold, Basic Reflex) + Difficult Terrain.',
  },
  synesthesia: {
    id: 'synesthesia', name: 'Synesthesia', rank: 5, actions: 2,
    traditions: ['occult'], rangeFt: 30, targetType: 'save-condition', save: 'will',
    conditionsByDegree: {
      [DEGREE_OF_SUCCESS.SUCCESS]: [{ slug: 'clumsy', value: 3, durationRounds: 1 }],
      [DEGREE_OF_SUCCESS.FAILURE]: [{ slug: 'clumsy', value: 3, durationRounds: 10 }],
      [DEGREE_OF_SUCCESS.CRITICAL_FAILURE]: [{ slug: 'clumsy', value: 3, durationRounds: 10 }, { slug: 'stunned', value: 2 }],
    },
    traits: ['concentrate', 'manipulate', 'mental'],
    summary: 'Legendarischer Okkult-Debuff: Clumsy 3 (-3 AC!) selbst bei erfolgreichem Save!',
  },
  'chain-lightning': {
    id: 'chain-lightning', name: 'Chain Lightning', rank: 6, actions: 2,
    traditions: ['arcane', 'primal'], rangeFt: 500, targetType: 'aoe-save', save: 'reflex',
    template: { shape: 'burst', radiusFt: 30 },
    damage: { diceCount: 8, dieSize: 12, type: 'electricity', heightenPerRank: 1 },
    traits: ['concentrate', 'electricity', 'manipulate'],
    summary: '8d12 Kettenblitz, der von Gegner zu Gegner springt!',
  },
  'sunburst': {
    id: 'sunburst', name: 'Sunburst', rank: 7, actions: 2,
    traditions: ['divine', 'primal'], rangeFt: 500, targetType: 'aoe-save', save: 'reflex',
    template: { shape: 'burst', radiusFt: 60 },
    damage: { diceCount: 8, dieSize: 10, type: 'fire', heightenPerRank: 1 },
    traits: ['concentrate', 'fire', 'light', 'manipulate', 'vitality'],
    summary: '60 ft Sonnenexplosion (8d10 Fire + 8d10 Vitality gegen Untote).',
  },
  'falling-stars': {
    id: 'falling-stars', name: 'Falling Stars', rank: 9, actions: 2,
    traditions: ['arcane', 'primal'], rangeFt: 500, targetType: 'aoe-save', save: 'reflex',
    template: { shape: 'burst', radiusFt: 40 },
    damage: { diceCount: 14, dieSize: 6, type: 'fire', heightenPerRank: 2 },
    traits: ['concentrate', 'fire', 'manipulate'],
    summary: 'Remaster Meteor Swarm: Vier 40 ft Einschläge mit 14d6 Feuer + 6d10 Bludgeoning!',
  },
});

export function getSpellById(id) {
  return SPELLS[id] || null;
}

export function getSpellsForTradition(tradition, maxRank = 10) {
  if (!tradition) return [];
  return Object.values(SPELLS).filter(
    (s) => s.traditions.includes(tradition) && s.rank <= maxRank && !s.focus
  );
}

/** Resolves heightened dice formula for any spell cast at effectiveRank */
export function resolveHeightenedDamage(spell, castRank, casterLevel = 1) {
  if (!spell?.damage) return null;
  const effRank = spell.rank === 0 ? Math.max(1, Math.ceil(casterLevel / 2)) : Math.max(spell.rank, castRank);
  const delta = Math.max(0, effRank - Math.max(1, spell.rank));
  let diceCount = spell.damage.diceCount;
  if (spell.damage.heightenPerRank) diceCount += delta * spell.damage.heightenPerRank;
  if (spell.damage.heightenPerTwoRanks) diceCount += Math.floor(delta / 2) * spell.damage.heightenPerTwoRanks;
  const flat = spell.damage.flat || 0;
  return {
    formula: flat ? `${diceCount}d${spell.damage.dieSize}+${flat}` : `${diceCount}d${spell.damage.dieSize}`,
    type: spell.damage.type,
    effectiveRank: effRank,
  };
}

/** Applies PF2e Basic Saving Throw multiplier (Crit Success 0x, Success 0.5x, Fail 1x, Crit Fail 2x) */
export function applyBasicSaveDamage(rawDamage, saveDegree) {
  if (saveDegree === DEGREE_OF_SUCCESS.CRITICAL_SUCCESS) return 0;
  if (saveDegree === DEGREE_OF_SUCCESS.SUCCESS) return Math.floor(rawDamage / 2);
  if (saveDegree === DEGREE_OF_SUCCESS.CRITICAL_FAILURE) return rawDamage * 2;
  return rawDamage;
}

export function rollSpellHealing(spell, castRank, rng = createDefaultRng()) {
  if (!spell?.healing) return 0;
  const effRank = Math.max(spell.rank || 1, castRank || 1);
  const diceCount = (spell.healing.diceCount || 0) + (spell.healing.heightenPerRank ? (effRank - Math.max(1, spell.rank)) * spell.healing.heightenPerRank : 0);
  const rolled = diceCount > 0 ? rollDice(`${diceCount}d${spell.healing.dieSize}`, rng).total : 0;
  const flat = (spell.healing.flatPerRank || 0) * effRank;
  return rolled + flat;
}

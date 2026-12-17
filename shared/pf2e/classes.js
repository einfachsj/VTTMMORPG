/**
 * AETHERFALL // Pathfinder 2E (Remaster) Complete 23-Class Catalog
 * 11 Martial/Hybrid Classes + 12 Caster/Alchemical/Kinetic Classes.
 * Strict non-overlapping boundaries: each class defines exact keyAttributes,
 * subclasses, HP/level, proficiency progressions L1..20, spellcasting tradition & slots,
 * and exclusive class features.
 */

import { PROFICIENCY as P } from './constants.js';

/** Standard PF2e 3-slot full caster table (Wizard/Cleric/Druid/Witch/Oracle) */
export const FULL_CASTER_SLOTS = Object.freeze({
  1:  [2],
  2:  [3],
  3:  [3, 2],
  4:  [3, 3],
  5:  [3, 3, 2],
  6:  [3, 3, 3],
  7:  [3, 3, 3, 2],
  8:  [3, 3, 3, 3],
  9:  [3, 3, 3, 3, 2],
  10: [3, 3, 3, 3, 3],
  11: [3, 3, 3, 3, 3, 2],
  12: [3, 3, 3, 3, 3, 3],
  13: [3, 3, 3, 3, 3, 3, 2],
  14: [3, 3, 3, 3, 3, 3, 3],
  15: [3, 3, 3, 3, 3, 3, 3, 2],
  16: [3, 3, 3, 3, 3, 3, 3, 3],
  17: [3, 3, 3, 3, 3, 3, 3, 3, 2],
  18: [3, 3, 3, 3, 3, 3, 3, 3, 3],
  19: [3, 3, 3, 3, 3, 3, 3, 3, 3, 1],
  20: [3, 3, 3, 3, 3, 3, 3, 3, 3, 1],
});

/** 4-slot Spontaneous Caster table (Sorcerer) */
export const SORCERER_SLOTS = Object.freeze(
  Object.fromEntries(
    Object.entries(FULL_CASTER_SLOTS).map(([lvl, arr]) => [
      lvl,
      arr.map((slots, idx) => (idx === 9 ? slots : slots + 1)),
    ])
  )
);

/** Bounded / Wave Caster table (Magus, Summoner) */
export const BOUNDED_CASTER_SLOTS = Object.freeze({
  1: [1], 2: [2], 3: [2, 1], 4: [2, 2],
  5: [0, 2, 2], 6: [0, 2, 2], 7: [0, 0, 2, 2], 8: [0, 0, 2, 2],
  9: [0, 0, 0, 2, 2], 10: [0, 0, 0, 2, 2], 11: [0, 0, 0, 0, 2, 2], 12: [0, 0, 0, 0, 2, 2],
  13: [0, 0, 0, 0, 0, 2, 2], 14: [0, 0, 0, 0, 0, 2, 2], 15: [0, 0, 0, 0, 0, 0, 2, 2], 16: [0, 0, 0, 0, 0, 0, 2, 2],
  17: [0, 0, 0, 0, 0, 0, 0, 2, 2], 18: [0, 0, 0, 0, 0, 0, 0, 2, 2], 19: [0, 0, 0, 0, 0, 0, 0, 2, 2], 20: [0, 0, 0, 0, 0, 0, 0, 2, 2],
});

/** Helper to resolve rank at given character level from milestone map {1: T, 5: E, 13: M} */
export function resolveRankAtLevel(milestones, level) {
  let rank = P.UNTRAINED;
  for (const [minLvl, r] of Object.entries(milestones || {})) {
    if (level >= Number(minLvl) && r > rank) rank = r;
  }
  return rank;
}

export const CLASSES = Object.freeze({
  // ===========================================================================
  // MARTIAL & HYBRID CLASSES (11)
  // ===========================================================================
  fighter: {
    id: 'fighter', name: 'Fighter', de: 'Kämpfer', role: 'martial',
    hpPerLevel: 10, keyAttributes: ['str', 'dex'],
    hasLevel1ClassFeat: true, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: [], choice: ['acrobatics', 'athletics'], extra: 3 },
    subclasses: {
      required: false, label: 'Kampfstil (Optional)',
      options: [
        { id: 'weapon-master', name: 'Weapon Master', summary: 'Meisterhafte Präzision mit einer Hauptwaffengruppe.' },
        { id: 'shield-bastion', name: 'Shield Bastion', summary: 'Fokus auf Shield Block und Frontlinien-Kontrolle.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.EXPERT, 7: P.MASTER },
      fortitude: { 1: P.EXPERT, 9: P.MASTER },
      reflex: { 1: P.EXPERT, 15: P.MASTER },
      will: { 1: P.TRAINED, 3: P.EXPERT },
      weapons: { simple: { 1: P.EXPERT, 5: P.MASTER, 13: P.LEGENDARY }, martial: { 1: P.EXPERT, 5: P.MASTER, 13: P.LEGENDARY }, advanced: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, unarmed: { 1: P.EXPERT, 5: P.MASTER, 13: P.LEGENDARY } },
      armor: { unarmored: { 1: P.TRAINED, 11: P.EXPERT, 17: P.MASTER }, light: { 1: P.TRAINED, 11: P.EXPERT, 17: P.MASTER }, medium: { 1: P.TRAINED, 11: P.EXPERT, 17: P.MASTER }, heavy: { 1: P.TRAINED, 11: P.EXPERT, 17: P.MASTER } },
      classDC: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER },
    },
    features: { 1: ['Reactive Strike', 'Shield Block'], 3: ['Bravery'], 5: ['Fighter Weapon Mastery'], 7: ['Weapon Specialization'], 15: ['Greater Weapon Specialization'] },
    spellcasting: null,
    summary: 'Höchste Waffen-Treffsicherheit im Spiel (Expert auf Stufe 1, Legendary auf 13) + Reactive Strike.',
  },

  barbarian: {
    id: 'barbarian', name: 'Barbarian', de: 'Barbar', role: 'martial',
    hpPerLevel: 12, keyAttributes: ['str'],
    hasLevel1ClassFeat: true, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: ['athletics'], choice: [], extra: 3 },
    subclasses: {
      required: true, label: 'Instinct (Pflicht)',
      options: [
        { id: 'fury', name: 'Fury Instinct', summary: 'Reiner Kampfzorn (+2 Rage-Schaden, Bonus-Class-Feat).' },
        { id: 'dragon', name: 'Dragon Instinct', summary: 'Drakonischer Elementarschaden (+4/+8/+16) im Zorn.' },
        { id: 'giant', name: 'Giant Instinct', summary: 'Riesige Waffen für massiven Rage-Schaden (+6/+10/+18).' },
        { id: 'spirit', name: 'Spirit Instinct', summary: 'Geisterschaden (Spirit) gegen Untote & Körperloses.' },
        { id: 'animal', name: 'Animal Instinct', summary: 'Bestiale natürliche Waffen (1d10–1d12) im Zorn.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.EXPERT, 17: P.MASTER },
      fortitude: { 1: P.EXPERT, 7: P.MASTER, 13: P.LEGENDARY },
      reflex: { 1: P.TRAINED, 9: P.EXPERT },
      will: { 1: P.EXPERT, 15: P.MASTER },
      weapons: { simple: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, martial: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, unarmed: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER } },
      armor: { unarmored: { 1: P.TRAINED, 13: P.EXPERT, 19: P.MASTER }, light: { 1: P.TRAINED, 13: P.EXPERT, 19: P.MASTER }, medium: { 1: P.TRAINED, 13: P.EXPERT, 19: P.MASTER } },
      classDC: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER },
    },
    features: { 1: ['Rage (Remaster: kein AC-Malus!)', 'Quick-Tempered'], 3: ['Deny Advantage'], 7: ['Weapon Specialization', 'Juggernaut'], 15: ['Greater Weapon Specialization'] },
    spellcasting: null,
    summary: '12 HP/Stufe und verheerender Nahkampfschaden durch Remaster-Rage (ohne AC-Penalty!).',
  },

  champion: {
    id: 'champion', name: 'Champion', de: 'Champion', role: 'martial',
    hpPerLevel: 10, keyAttributes: ['str', 'dex'],
    hasLevel1ClassFeat: true, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: ['religion'], choice: [], extra: 2 },
    subclasses: {
      required: true, label: 'Cause (Pflicht)',
      options: [
        { id: 'justice', name: 'Justice (Holy)', summary: 'Retributive Strike: schützt Verbündete und schlägt sofort zurück.' },
        { id: 'grandeur', name: 'Grandeur (Holy)', summary: 'Flash of Grandeur: blendet Angreifer und schützt Verbündete.' },
        { id: 'liberation', name: 'Liberation (Holy)', summary: 'Liberating Step: befreit Verbündete aus Grabbed/Restrained.' },
        { id: 'obedience', name: 'Obedience (Unholy)', summary: 'Iron Command: zwingt Angreifer auf die Knie oder verursacht Mental-Schaden.' },
        { id: 'desecration', name: 'Desecration (Unholy)', summary: 'Selfish Shield: reduziert Schaden an sich selbst und stärkt Gegenschläge.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.TRAINED, 11: P.EXPERT },
      fortitude: { 1: P.EXPERT, 9: P.MASTER },
      reflex: { 1: P.TRAINED, 9: P.EXPERT },
      will: { 1: P.EXPERT, 11: P.MASTER },
      weapons: { simple: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, martial: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, unarmed: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER } },
      armor: { unarmored: { 1: P.TRAINED, 7: P.EXPERT, 13: P.MASTER, 17: P.LEGENDARY }, light: { 1: P.TRAINED, 7: P.EXPERT, 13: P.MASTER, 17: P.LEGENDARY }, medium: { 1: P.TRAINED, 7: P.EXPERT, 13: P.MASTER, 17: P.LEGENDARY }, heavy: { 1: P.TRAINED, 7: P.EXPERT, 13: P.MASTER, 17: P.LEGENDARY } },
      classDC: { 1: P.TRAINED, 9: P.EXPERT, 17: P.MASTER },
      spell: { 1: P.TRAINED, 9: P.EXPERT, 17: P.MASTER },
    },
    features: { 1: ["Champion's Reaction", 'Devotion Spells (Lay on Hands / Touch of the Void)', 'Shield Block'], 3: ["Champion's Aura"], 7: ['Weapon Specialization'] },
    spellcasting: { type: 'focus-only', tradition: 'divine', attribute: 'cha', focusPool: 1 },
    summary: 'Höchste Rüstungsklasse im Spiel (Legendary Armor), Schutz-Reaktionen und göttliche Focus-Heilung.',
  },

  monk: {
    id: 'monk', name: 'Monk', de: 'Mönch', role: 'martial',
    hpPerLevel: 10, keyAttributes: ['str', 'dex'],
    hasLevel1ClassFeat: true, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: [], choice: [], extra: 4 },
    subclasses: {
      required: false, label: 'Pfad (Optional)',
      options: [
        { id: 'martial-artist', name: 'Way of the Open Hand', summary: 'Reiner unbewaffneter Kampfkünstler mit Stances.' },
        { id: 'qi-mystic', name: 'Qi Mystic', summary: 'Kanalisiert Qi-Focus-Zauber (Inner Upheaval).' },
      ],
    },
    proficiencies: {
      perception: { 1: P.TRAINED, 5: P.EXPERT },
      fortitude: { 1: P.EXPERT, 7: P.MASTER, 15: P.LEGENDARY },
      reflex: { 1: P.EXPERT, 7: P.MASTER, 15: P.LEGENDARY },
      will: { 1: P.EXPERT, 11: P.MASTER },
      weapons: { simple: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, unarmed: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER } },
      armor: { unarmored: { 1: P.EXPERT, 13: P.MASTER, 17: P.LEGENDARY } },
      classDC: { 1: P.TRAINED, 9: P.EXPERT, 17: P.MASTER },
    },
    features: { 1: ['Flurry of Blows (2 Strikes für 1 Aktion!)', 'Powerful Fist (1d6)'], 3: ['Incredible Movement (+10 ft)', 'Mystic Strikes'], 7: ['Weapon Specialization'] },
    spellcasting: null,
    summary: 'Expert Unarmored AC ab Stufe 1, extreme Geschwindigkeit und Flurry of Blows.',
  },

  ranger: {
    id: 'ranger', name: 'Ranger', de: 'Waldläufer', role: 'martial',
    hpPerLevel: 10, keyAttributes: ['str', 'dex'],
    hasLevel1ClassFeat: true, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: ['nature', 'survival'], choice: [], extra: 4 },
    subclasses: {
      required: true, label: "Hunter's Edge (Pflicht)",
      options: [
        { id: 'flurry', name: 'Flurry Edge', summary: 'Reduziert MAP gegen gejagte Beute auf -3/-6 (Agile -2/-4)!' },
        { id: 'precision', name: 'Precision Edge', summary: '+1d8/+2d8/+3d8 Präzisionsschaden beim ersten Treffer pro Runde.' },
        { id: 'outwit', name: 'Outwit Edge', summary: '+2 Circumstance auf Deception/Intimidation/Stealth/Recall Knowledge & +1 AC gegen Beute.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.EXPERT, 7: P.MASTER, 15: P.LEGENDARY },
      fortitude: { 1: P.EXPERT, 11: P.MASTER },
      reflex: { 1: P.EXPERT, 7: P.MASTER, 15: P.LEGENDARY },
      will: { 1: P.TRAINED, 3: P.EXPERT },
      weapons: { simple: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, martial: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, unarmed: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER } },
      armor: { unarmored: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER }, light: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER }, medium: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER } },
      classDC: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER },
    },
    features: { 1: ['Hunt Prey', "Hunter's Edge"], 3: ['Trackless Step'], 7: ['Weapon Specialization'] },
    spellcasting: null,
    summary: 'Tödlicher Einzelziel-Jäger mit Hunt Prey und dem stärksten MAP-Reduktions- oder Präzisions-Edge.',
  },

  rogue: {
    id: 'rogue', name: 'Rogue', de: 'Schurke', role: 'martial',
    hpPerLevel: 8, keyAttributes: ['dex'],
    hasLevel1ClassFeat: true, skillIncreaseEveryLevel: true,
    initialSkills: { fixed: ['stealth'], choice: [], extra: 7 },
    subclasses: {
      required: true, label: "Rogue's Racket (Pflicht)",
      options: [
        { id: 'thief', name: 'Thief Racket', keyAttributeOverride: 'dex', fixedSkill: 'thievery', summary: 'Addiert DEX-Modifikator zum Nahkampfschaden mit Finesse-Waffen!' },
        { id: 'ruffian', name: 'Ruffian Racket', keyAttributeOverride: 'str', fixedSkill: 'intimidation', summary: 'Erlaubt STR als Key Attribute + Sneak Attack mit Simple/Medium-Waffen.' },
        { id: 'scoundrel', name: 'Scoundrel Racket', keyAttributeOverride: 'cha', fixedSkill: 'deception', summary: 'Erlaubt CHA als Key Attribute + verbessertes Feint.' },
        { id: 'mastermind', name: 'Mastermind Racket', keyAttributeOverride: 'int', fixedSkill: 'society', summary: 'Erlaubt INT als Key Attribute + Off-Guard durch Recall Knowledge.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.EXPERT, 7: P.MASTER, 13: P.LEGENDARY },
      fortitude: { 1: P.TRAINED, 9: P.EXPERT },
      reflex: { 1: P.EXPERT, 7: P.MASTER, 13: P.LEGENDARY },
      will: { 1: P.EXPERT, 17: P.MASTER },
      weapons: { simple: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, martial: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, unarmed: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER } },
      armor: { unarmored: { 1: P.TRAINED, 13: P.EXPERT, 19: P.MASTER }, light: { 1: P.TRAINED, 13: P.EXPERT, 19: P.MASTER } },
      classDC: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER },
    },
    features: { 1: ['Sneak Attack (1d6–4d6)', 'Surprise Attack'], 3: ['Deny Advantage'], 7: ['Weapon Specialization'] },
    spellcasting: null,
    summary: 'Unangefochtener Skill-Meister (Skill Increase & Skill Feat jede Stufe!) mit tödlichem Sneak Attack.',
  },

  swashbuckler: {
    id: 'swashbuckler', name: 'Swashbuckler', de: 'Draufgänger', role: 'martial',
    hpPerLevel: 10, keyAttributes: ['dex'],
    hasLevel1ClassFeat: true, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: ['acrobatics'], choice: [], extra: 4 },
    subclasses: {
      required: true, label: 'Swashbuckler Style (Pflicht)',
      options: [
        { id: 'braggart', name: 'Braggart', fixedSkill: 'intimidation', summary: 'Erhält Panache durch Demoralize.' },
        { id: 'fencer', name: 'Fencer', fixedSkill: 'deception', summary: 'Erhält Panache durch Feint / Create a Diversion.' },
        { id: 'gymnast', name: 'Gymnast', fixedSkill: 'athletics', summary: 'Erhält Panache durch Trip / Grapple / Shove.' },
        { id: 'wit', name: 'Wit', fixedSkill: 'diplomacy', summary: 'Erhält Panache durch Bon Mot.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.EXPERT, 11: P.MASTER },
      fortitude: { 1: P.TRAINED, 3: P.EXPERT },
      reflex: { 1: P.EXPERT, 7: P.MASTER, 13: P.LEGENDARY },
      will: { 1: P.EXPERT, 17: P.MASTER },
      weapons: { simple: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, martial: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, unarmed: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER } },
      armor: { unarmored: { 1: P.TRAINED, 13: P.EXPERT, 19: P.MASTER }, light: { 1: P.TRAINED, 13: P.EXPERT, 19: P.MASTER } },
      classDC: { 1: P.TRAINED, 9: P.EXPERT, 17: P.MASTER },
    },
    features: { 1: ['Panache (+5 ft Speed & Precise Strike)', 'Confident Finisher (2d6–6d6)'], 7: ['Weapon Specialization'] },
    spellcasting: null,
    summary: 'Stilvoller Duellant, der durch gewagte Manöver Panache aufbaut und mit Finishern abschließt.',
  },

  investigator: {
    id: 'investigator', name: 'Investigator', de: 'Ermittler', role: 'hybrid',
    hpPerLevel: 8, keyAttributes: ['int'],
    hasLevel1ClassFeat: true, skillIncreaseEveryLevel: true,
    initialSkills: { fixed: ['society'], choice: [], extra: 4 },
    subclasses: {
      required: true, label: 'Methodology (Pflicht)',
      options: [
        { id: 'empiricism', name: 'Empiricism', summary: 'Kostenloses Recall Knowledge & messerscharfe Deduktion.' },
        { id: 'forensic-medicine', name: 'Forensic Medicine', fixedSkill: 'medicine', summary: 'Verbesserte Battle Medicine (1h Cooldown!) + Bonus-Heilung.' },
        { id: 'alchemical-sciences', name: 'Alchemical Sciences', fixedSkill: 'crafting', summary: 'Schnelle alchemistische Tinkturen für jede Situation.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.EXPERT, 7: P.MASTER, 13: P.LEGENDARY },
      fortitude: { 1: P.TRAINED, 9: P.EXPERT },
      reflex: { 1: P.EXPERT, 15: P.MASTER },
      will: { 1: P.EXPERT, 7: P.MASTER, 17: P.LEGENDARY },
      weapons: { simple: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, martial: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, unarmed: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER } },
      armor: { unarmored: { 1: P.TRAINED, 13: P.EXPERT, 19: P.MASTER }, light: { 1: P.TRAINED, 13: P.EXPERT, 19: P.MASTER } },
      classDC: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER },
    },
    features: { 1: ['Devise a Stratagem (Pre-Roll mit INT!)', 'Pursue a Lead', 'Strategic Strike'], 7: ['Weapon Specialization'] },
    spellcasting: null,
    summary: 'Berechnet den Angriffswurf im Voraus mit INT (Devise a Stratagem) und punktet mit enormen Skills.',
  },

  gunslinger: {
    id: 'gunslinger', name: 'Gunslinger', de: 'Revolverheld', role: 'martial',
    hpPerLevel: 8, keyAttributes: ['dex'],
    hasLevel1ClassFeat: true, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: [], choice: [], extra: 3 },
    subclasses: {
      required: true, label: "Gunslinger's Way (Pflicht)",
      options: [
        { id: 'sniper', name: 'Way of the Sniper', fixedSkill: 'stealth', summary: 'Tödliche Distanzschüsse aus der Deckung mit Hidden-Reload.' },
        { id: 'pistolero', name: 'Way of the Pistolero', fixedSkill: 'deception', summary: 'Duell-Meister mit Demoralize/Create a Diversion beim Nachladen.' },
        { id: 'drifter', name: 'Way of the Drifter', fixedSkill: 'athletics', summary: 'Kombiniert Nahkampfwaffe und Feuerwaffe.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.EXPERT, 7: P.MASTER, 13: P.LEGENDARY },
      fortitude: { 1: P.EXPERT, 11: P.MASTER },
      reflex: { 1: P.EXPERT, 7: P.MASTER, 15: P.LEGENDARY },
      will: { 1: P.TRAINED, 9: P.EXPERT },
      weapons: { simple: { 1: P.EXPERT, 5: P.MASTER, 13: P.LEGENDARY }, martial: { 1: P.EXPERT, 5: P.MASTER, 13: P.LEGENDARY }, unarmed: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER } },
      armor: { unarmored: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER }, light: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER }, medium: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER } },
      classDC: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER },
    },
    features: { 1: ["Slinger's Reload", 'Singular Expertise (+1 Schaden mit Feuerwaffen/Armbrüsten)'], 7: ['Weapon Specialization'] },
    spellcasting: null,
    summary: 'Fighter-gleiche Präzision (Expert L1, Legendary L13) mit Feuerwaffen & Armbrüsten + Fatal Crits.',
  },

  inventor: {
    id: 'inventor', name: 'Inventor', de: 'Erfinder', role: 'hybrid',
    hpPerLevel: 8, keyAttributes: ['int'],
    hasLevel1ClassFeat: true, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: ['crafting'], choice: [], extra: 3 },
    subclasses: {
      required: true, label: 'Innovation (Pflicht)',
      options: [
        { id: 'armor', name: 'Armor Innovation', summary: 'Hochgerüstete Power-Suit-Rüstung mit Spezialmodifikationen.' },
        { id: 'weapon', name: 'Weapon Innovation', summary: 'Modifizierte Spezialwaffe mit extra Traits & Schadenstypen.' },
        { id: 'construct', name: 'Construct Innovation', summary: 'Loyaler mechanischer Konstrukt-Begleiter im Kampf.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.TRAINED, 11: P.EXPERT },
      fortitude: { 1: P.EXPERT, 11: P.MASTER },
      reflex: { 1: P.TRAINED, 9: P.EXPERT },
      will: { 1: P.EXPERT, 17: P.MASTER },
      weapons: { simple: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, martial: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, unarmed: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER } },
      armor: { unarmored: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER }, light: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER }, medium: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER } },
      classDC: { 1: P.TRAINED, 9: P.EXPERT, 17: P.MASTER },
    },
    features: { 1: ['Overdrive (+INT/2 bis +INT Schaden!)', 'Explode (Unstable AoE)', 'Peerless Inventor'], 7: ['Weapon Specialization'] },
    spellcasting: null,
    summary: 'Genialer Ingenieur mit Overdrive, explosiven Unstable-Aktionen und einzigartiger Innovation.',
  },

  thaumaturge: {
    id: 'thaumaturge', name: 'Thaumaturge', de: 'Thaumaturg', role: 'hybrid',
    hpPerLevel: 8, keyAttributes: ['cha'],
    hasLevel1ClassFeat: true, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: ['arcana', 'nature', 'occultism', 'religion'], choice: [], extra: 3 },
    subclasses: {
      required: true, label: 'First Implement (Pflicht)',
      options: [
        { id: 'weapon-implement', name: 'Weapon Implement', summary: 'Implement-Interruption gegen das ausgewählte Ziel.' },
        { id: 'amulet', name: 'Amulet Implement', summary: 'Reaktion reduziert Schaden gegen dich oder Verbündete.' },
        { id: 'lantern', name: 'Lantern Implement', summary: 'Entlarvt Unsichtbares, Fallen und Geheimnisse.' },
        { id: 'tome', name: 'Tome Implement', summary: 'Täglich wechselnde Gratis-Skill-Proficiencies.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.EXPERT, 9: P.MASTER },
      fortitude: { 1: P.EXPERT, 9: P.MASTER },
      reflex: { 1: P.TRAINED, 7: P.EXPERT },
      will: { 1: P.EXPERT, 11: P.MASTER, 17: P.LEGENDARY },
      weapons: { simple: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, martial: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, unarmed: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER } },
      armor: { unarmored: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER }, light: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER }, medium: { 1: P.TRAINED, 11: P.EXPERT, 19: P.MASTER } },
      classDC: { 1: P.TRAINED, 9: P.EXPERT, 17: P.MASTER },
    },
    features: { 1: ['Exploit Vulnerability (erzeugt Schwächen!)', "Implement's Empowerment (+2/Würfel)", 'Esoteric Lore'], 7: ['Weapon Specialization'] },
    spellcasting: null,
    summary: 'Monsterjäger, der feindliche Schwächen mit Esoteric Lore & Talismanen gnadenlos ausnutzt.',
  },

  // ===========================================================================
  // SPELLCASTING, ALCHEMICAL & KINETIC CLASSES (12)
  // ===========================================================================
  wizard: {
    id: 'wizard', name: 'Wizard', de: 'Magier', role: 'caster',
    hpPerLevel: 6, keyAttributes: ['int'],
    hasLevel1ClassFeat: false, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: ['arcana'], choice: [], extra: 2 },
    subclasses: {
      required: true, label: 'Arcane School (Pflicht)',
      options: [
        { id: 'battle-magic', name: 'School of Battle Magic', summary: 'Fokus auf offensive Kampfzauber (Force Bolt).' },
        { id: 'ars-grammatica', name: 'School of Ars Grammatica', summary: 'Runen, Schutzzauber und magische Barrieren.' },
        { id: 'mentalism', name: 'School of Mentalism', summary: 'Illusionen und geistige Täuschung.' },
        { id: 'unified-theory', name: 'School of Unified Magical Theory', summary: 'Universalist mit universellem Drain Bonded Item.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.TRAINED, 11: P.EXPERT },
      fortitude: { 1: P.TRAINED, 9: P.EXPERT },
      reflex: { 1: P.TRAINED, 5: P.EXPERT },
      will: { 1: P.EXPERT, 17: P.MASTER },
      weapons: { simple: { 1: P.TRAINED, 11: P.EXPERT }, unarmed: { 1: P.TRAINED, 11: P.EXPERT } },
      armor: { unarmored: { 1: P.TRAINED, 13: P.EXPERT } },
      classDC: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
      spell: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
    },
    features: { 1: ['Arcane Spellcasting (Prepared)', 'Drain Bonded Item', 'Arcane Thesis'], 7: ['Expert Spellcaster'], 15: ['Master Spellcaster'], 19: ['Legendary Spellcaster'] },
    spellcasting: { type: 'prepared', tradition: 'arcane', attribute: 'int', slotsTable: FULL_CASTER_SLOTS, cantripsPrepared: 5, focusPool: 1 },
    summary: 'Meister der arkanen Prepared-Magie mit dem größten Zauberbuch und Curriculum-Slots.',
  },

  cleric: {
    id: 'cleric', name: 'Cleric', de: 'Kleriker', role: 'caster',
    hpPerLevel: 8, keyAttributes: ['wis'],
    hasLevel1ClassFeat: false, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: ['religion'], choice: [], extra: 2 },
    subclasses: {
      required: true, label: 'Doctrine (Pflicht)',
      options: [
        { id: 'cloistered', name: 'Cloistered Cleric', summary: 'Volle göttliche Zauberkraft (Legendary Spell DC L19) + Domain Initiate.' },
        { id: 'warpriest', name: 'Warpriest', summary: 'Medium/Light Armor + Martial Weapons + Shield Block + Frontlinien-Heiler.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.TRAINED, 5: P.EXPERT },
      fortitude: { 1: P.EXPERT, 11: P.MASTER },
      reflex: { 1: P.TRAINED, 11: P.EXPERT },
      will: { 1: P.EXPERT, 9: P.MASTER },
      weapons: { simple: { 1: P.TRAINED, 7: P.EXPERT }, unarmed: { 1: P.TRAINED, 7: P.EXPERT } },
      armor: { unarmored: { 1: P.TRAINED, 13: P.EXPERT }, light: { 1: P.TRAINED, 13: P.EXPERT }, medium: { 1: P.TRAINED, 13: P.EXPERT } },
      classDC: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
      spell: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
    },
    features: { 1: ['Divine Spellcasting (Prepared)', 'Divine Font (Remaster: 4/5/6 Heal oder Harm Slots!)'], 7: ['Expert Spellcaster'] },
    spellcasting: { type: 'prepared', tradition: 'divine', attribute: 'wis', slotsTable: FULL_CASTER_SLOTS, cantripsPrepared: 5, focusPool: 1, divineFontSlots: (lvl) => (lvl >= 15 ? 6 : lvl >= 5 ? 5 : 4) },
    summary: 'Unvergleichlicher Heiler und göttlicher Unterstützer mit Remaster Divine Font (4–6 Top-Rank Heal Slots!).',
  },

  bard: {
    id: 'bard', name: 'Bard', de: 'Barde', role: 'caster',
    hpPerLevel: 8, keyAttributes: ['cha'],
    hasLevel1ClassFeat: false, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: ['occultism', 'performance'], choice: [], extra: 4 },
    subclasses: {
      required: true, label: 'Muse (Pflicht)',
      options: [
        { id: 'maestro', name: 'Maestro Muse', summary: 'Lingering Composition — hält Courageous Anthem über 3–4 Runden!' },
        { id: 'polymath', name: 'Polymath Muse', summary: 'Versatile Performance (nutzt Performance für Diplomacy/Intimidation).' },
        { id: 'enigma', name: 'Enigma Muse', summary: 'Bardic Lore — Recall Knowledge über buchstäblich alles!' },
        { id: 'warrior', name: 'Warrior Muse', summary: 'Kampfunterstützung und Martial-Weapon-Synergien.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.EXPERT, 11: P.MASTER },
      fortitude: { 1: P.TRAINED, 9: P.EXPERT },
      reflex: { 1: P.TRAINED, 3: P.EXPERT },
      will: { 1: P.EXPERT, 9: P.MASTER, 17: P.LEGENDARY },
      weapons: { simple: { 1: P.TRAINED, 11: P.EXPERT }, martial: { 1: P.TRAINED, 11: P.EXPERT }, unarmed: { 1: P.TRAINED, 11: P.EXPERT } },
      armor: { unarmored: { 1: P.TRAINED, 13: P.EXPERT }, light: { 1: P.TRAINED, 13: P.EXPERT } },
      classDC: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
      spell: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
    },
    features: { 1: ['Occult Spellcasting (Spontaneous)', 'Courageous Anthem (1-Action Party Buff +1/+1!)'], 7: ['Expert Spellcaster'] },
    spellcasting: { type: 'spontaneous', tradition: 'occult', attribute: 'cha', slotsTable: FULL_CASTER_SLOTS, cantripsPrepared: 5, focusPool: 1 },
    summary: 'Stärkster Party-Buffer in Pathfinder 2E (Courageous Anthem) + spontane Occult-Magie.',
  },

  druid: {
    id: 'druid', name: 'Druid', de: 'Druide', role: 'caster',
    hpPerLevel: 8, keyAttributes: ['wis'],
    hasLevel1ClassFeat: false, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: ['nature'], choice: [], extra: 2 },
    subclasses: {
      required: true, label: 'Druidic Order (Pflicht)',
      options: [
        { id: 'storm', name: 'Storm Order', summary: 'Tempest Surge (massiver Blitz-Focus-Zauber) + 2 Focus Points!' },
        { id: 'animal', name: 'Animal Order', summary: 'Treuer Tierbegleiter an deiner Seite.' },
        { id: 'leaf', name: 'Leaf Order', summary: 'Cornucopia-Heilung & Leshy-Vertrauter.' },
        { id: 'untamed', name: 'Untamed Order', summary: 'Untamed Form — Verwandlung in mächtige Bestien.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.TRAINED, 11: P.EXPERT },
      fortitude: { 1: P.TRAINED, 5: P.EXPERT },
      reflex: { 1: P.TRAINED, 5: P.EXPERT },
      will: { 1: P.EXPERT, 11: P.MASTER },
      weapons: { simple: { 1: P.TRAINED, 11: P.EXPERT }, unarmed: { 1: P.TRAINED, 11: P.EXPERT } },
      armor: { unarmored: { 1: P.TRAINED, 13: P.EXPERT }, light: { 1: P.TRAINED, 13: P.EXPERT }, medium: { 1: P.TRAINED, 13: P.EXPERT } },
      classDC: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
      spell: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
    },
    features: { 1: ['Primal Spellcasting (Prepared)', 'Shield Block', 'Wild Empathy'], 7: ['Expert Spellcaster'] },
    spellcasting: { type: 'prepared', tradition: 'primal', attribute: 'wis', slotsTable: FULL_CASTER_SLOTS, cantripsPrepared: 5, focusPool: 1 },
    summary: 'Robuster Naturmagier mit Medium Armor, Shield Block, Heilung und Elementargewalt.',
  },

  sorcerer: {
    id: 'sorcerer', name: 'Sorcerer', de: 'Zauberer', role: 'caster',
    hpPerLevel: 6, keyAttributes: ['cha'],
    hasLevel1ClassFeat: false, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: [], choice: [], extra: 2 },
    subclasses: {
      required: true, label: 'Bloodline (Pflicht — bestimmt Tradition!)',
      options: [
        { id: 'draconic', name: 'Draconic Bloodline (Arcane)', tradition: 'arcane', fixedSkill: 'arcana', summary: '4 Slots/Rank Arcane Magie + Drachenschuppen/Klauen.' },
        { id: 'angelic', name: 'Angelic Bloodline (Divine)', tradition: 'divine', fixedSkill: 'religion', summary: '4 Slots/Rank Divine Magie + Heilungs-Bonus.' },
        { id: 'aberrant', name: 'Aberrant Bloodline (Occult)', tradition: 'occult', fixedSkill: 'occultism', summary: '4 Slots/Rank Occult Magie + Tentacular Limbs.' },
        { id: 'elemental', name: 'Elemental Bloodline (Primal)', tradition: 'primal', fixedSkill: 'nature', summary: '4 Slots/Rank Primal Magie + Elementarer Flächenschaden.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.TRAINED, 11: P.EXPERT },
      fortitude: { 1: P.TRAINED, 5: P.EXPERT },
      reflex: { 1: P.TRAINED, 9: P.EXPERT },
      will: { 1: P.EXPERT, 17: P.MASTER },
      weapons: { simple: { 1: P.TRAINED, 11: P.EXPERT }, unarmed: { 1: P.TRAINED, 11: P.EXPERT } },
      armor: { unarmored: { 1: P.TRAINED, 13: P.EXPERT } },
      classDC: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
      spell: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
    },
    features: { 1: ['Spontaneous Spellcasting (4 Slots/Rank!)', 'Sorcerous Potency (+Rank Schaden/Heilung)', 'Blood Magic'], 7: ['Expert Spellcaster'] },
    spellcasting: { type: 'spontaneous', tradition: 'from-subclass', attribute: 'cha', slotsTable: SORCERER_SLOTS, cantripsPrepared: 5, focusPool: 1 },
    summary: '4 Zauberplätze pro Rang, frei wählbare Tradition über Bloodline und Remaster Sorcerous Potency.',
  },

  witch: {
    id: 'witch', name: 'Witch', de: 'Hexe', role: 'caster',
    hpPerLevel: 6, keyAttributes: ['int'],
    hasLevel1ClassFeat: false, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: [], choice: [], extra: 3 },
    subclasses: {
      required: true, label: 'Patron (Pflicht — bestimmt Tradition!)',
      options: [
        { id: 'starless-shadow', name: 'Starless Shadow (Occult)', tradition: 'occult', fixedSkill: 'occultism', summary: 'Occult Prepared + Frightened-Familiar-Fähigkeit.' },
        { id: 'inscribed-one', name: 'The Inscribed One (Arcane)', tradition: 'arcane', fixedSkill: 'arcana', summary: 'Arcane Prepared + Flankierender Familiar.' },
        { id: 'silence-in-snow', name: 'Silence in Snow (Primal)', tradition: 'primal', fixedSkill: 'nature', summary: 'Primal Prepared + Eis-Hexes & Difficult Terrain.' },
        { id: 'faiths-flamekeeper', name: "Faith's Flamekeeper (Divine)", tradition: 'divine', fixedSkill: 'religion', summary: 'Divine Prepared + Temp-HP-Schutz für Verbündete.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.TRAINED, 9: P.EXPERT },
      fortitude: { 1: P.TRAINED, 5: P.EXPERT },
      reflex: { 1: P.TRAINED, 9: P.EXPERT },
      will: { 1: P.EXPERT, 17: P.MASTER },
      weapons: { simple: { 1: P.TRAINED, 11: P.EXPERT }, unarmed: { 1: P.TRAINED, 11: P.EXPERT } },
      armor: { unarmored: { 1: P.TRAINED, 13: P.EXPERT } },
      classDC: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
      spell: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
    },
    features: { 1: ['Prepared Spellcasting (Patron)', 'Hex Cantrips', 'Enhanced Familiar'], 7: ['Expert Spellcaster'] },
    spellcasting: { type: 'prepared', tradition: 'from-subclass', attribute: 'int', slotsTable: FULL_CASTER_SLOTS, cantripsPrepared: 5, focusPool: 1 },
    summary: 'Taktischer Prepared-Caster aller 4 Traditionen mit 1-Action-Hexes und verbessertem Familiar.',
  },

  oracle: {
    id: 'oracle', name: 'Oracle', de: 'Orakel', role: 'caster',
    hpPerLevel: 8, keyAttributes: ['cha'],
    hasLevel1ClassFeat: false, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: ['religion'], choice: [], extra: 3 },
    subclasses: {
      required: true, label: 'Mystery (Pflicht)',
      options: [
        { id: 'flames', name: 'Flames Mystery', summary: 'Entfesselt verzehrende Feuer-Revelation-Zauber.' },
        { id: 'life', name: 'Life Mystery', summary: 'Überragende Heilung (10 HP/Stufe!) auf Kosten eigener Lebenskraft.' },
        { id: 'cosmos', name: 'Cosmos Mystery', summary: 'Schadenresistenz und Sternenlicht-Kontrolle.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.TRAINED, 11: P.EXPERT },
      fortitude: { 1: P.TRAINED, 9: P.EXPERT },
      reflex: { 1: P.TRAINED, 13: P.EXPERT },
      will: { 1: P.EXPERT, 7: P.MASTER, 17: P.LEGENDARY },
      weapons: { simple: { 1: P.TRAINED, 11: P.EXPERT }, unarmed: { 1: P.TRAINED, 11: P.EXPERT } },
      armor: { unarmored: { 1: P.TRAINED, 13: P.EXPERT }, light: { 1: P.TRAINED, 13: P.EXPERT } },
      classDC: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
      spell: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
    },
    features: { 1: ['Divine Spellcasting (Spontaneous, 4 Slots/Rank)', 'Cursebound Abilities'], 7: ['Expert Spellcaster'] },
    spellcasting: { type: 'spontaneous', tradition: 'divine', attribute: 'cha', slotsTable: SORCERER_SLOTS, cantripsPrepared: 5, focusPool: 2 },
    summary: 'Remaster 4-Slot-Spontaneous Divine Caster mit mächtigen Cursebound-Fähigkeiten.',
  },

  alchemist: {
    id: 'alchemist', name: 'Alchemist', de: 'Alchemist', role: 'specialist',
    hpPerLevel: 8, keyAttributes: ['int'],
    hasLevel1ClassFeat: true, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: ['crafting'], choice: [], extra: 3 },
    subclasses: {
      required: true, label: 'Research Field (Pflicht)',
      options: [
        { id: 'bomber', name: 'Bomber', summary: 'Präzise Elementar-Bomben mit kontrollierbarem Splash-Schaden.' },
        { id: 'chirurgeon', name: 'Chirurgeon', summary: 'Nutzt Crafting statt Medicine + maximale Heil-Elixiere.' },
        { id: 'mutagenist', name: 'Mutagenist', summary: 'Mächtige Mutagene für Kampf- und Attributs-Boosts.' },
        { id: 'toxicologist', name: 'Toxicologist', summary: 'Tödliche Gifte, die Resistenzen durchbrechen.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.TRAINED, 9: P.EXPERT },
      fortitude: { 1: P.EXPERT, 11: P.MASTER },
      reflex: { 1: P.EXPERT, 11: P.MASTER },
      will: { 1: P.TRAINED, 7: P.EXPERT },
      weapons: { simple: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, unarmed: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER } },
      armor: { unarmored: { 1: P.TRAINED, 13: P.EXPERT, 19: P.MASTER }, light: { 1: P.TRAINED, 13: P.EXPERT, 19: P.MASTER }, medium: { 1: P.TRAINED, 13: P.EXPERT, 19: P.MASTER } },
      classDC: { 1: P.TRAINED, 9: P.EXPERT, 17: P.MASTER },
    },
    features: { 1: ['Versatile Vials (Remaster Regenerating Vials!)', 'Quick Alchemy', 'Formula Book'], 7: ['Weapon Specialization'] },
    spellcasting: null,
    summary: 'Remaster-Meister alchemistischer Bomben, Elixiere & Mutagene mit regenerierenden Versatile Vials.',
  },

  magus: {
    id: 'magus', name: 'Magus', de: 'Magus', role: 'hybrid',
    hpPerLevel: 8, keyAttributes: ['str', 'dex'],
    hasLevel1ClassFeat: false, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: ['arcana'], choice: [], extra: 2 },
    subclasses: {
      required: true, label: 'Hybrid Study (Pflicht)',
      options: [
        { id: 'inexorable-iron', name: 'Inexorable Iron', summary: 'Zweihandwaffe + Temp-HP in Arcane Cascade.' },
        { id: 'laughing-shadow', name: 'Laughing Shadow', summary: 'Geschwindigkeit, Teleport-Focus-Zauber und Extra-Schaden gegen Off-Guard.' },
        { id: 'starlit-span', name: 'Starlit Span', summary: 'Ermöglicht Fernkampf-Spellstrike mit Bögen/Armbrüsten!' },
        { id: 'sparkling-targe', name: 'Sparkling Targe', summary: 'Schildblock sogar gegen Zauber!' },
      ],
    },
    proficiencies: {
      perception: { 1: P.TRAINED, 9: P.EXPERT },
      fortitude: { 1: P.EXPERT, 9: P.MASTER },
      reflex: { 1: P.TRAINED, 5: P.EXPERT },
      will: { 1: P.EXPERT, 11: P.MASTER },
      weapons: { simple: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, martial: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER }, unarmed: { 1: P.TRAINED, 5: P.EXPERT, 13: P.MASTER } },
      armor: { unarmored: { 1: P.TRAINED, 11: P.EXPERT, 17: P.MASTER }, light: { 1: P.TRAINED, 11: P.EXPERT, 17: P.MASTER }, medium: { 1: P.TRAINED, 11: P.EXPERT, 17: P.MASTER } },
      classDC: { 1: P.TRAINED, 9: P.EXPERT, 17: P.MASTER },
      spell: { 1: P.TRAINED, 9: P.EXPERT, 17: P.MASTER },
    },
    features: { 1: ['Spellstrike (2 Aktionen: Waffe + Zauber in einem Treffer!)', 'Arcane Cascade'], 7: ['Weapon Specialization'] },
    spellcasting: { type: 'bounded', tradition: 'arcane', attribute: 'int', slotsTable: BOUNDED_CASTER_SLOTS, cantripsPrepared: 5, focusPool: 1 },
    summary: 'Verschmilzt Schwertkunst und arkane Magie im explosiven Spellstrike.',
  },

  summoner: {
    id: 'summoner', name: 'Summoner', de: 'Beschwörer', role: 'hybrid',
    hpPerLevel: 10, keyAttributes: ['cha'],
    hasLevel1ClassFeat: false, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: [], choice: [], extra: 3 },
    subclasses: {
      required: true, label: 'Eidolon (Pflicht — bestimmt Tradition!)',
      options: [
        { id: 'dragon-eidolon', name: 'Dragon Eidolon (Arcane)', tradition: 'arcane', fixedSkill: 'arcana', summary: 'Mächtiges Drachen-Eidolon mit Atemwaffe.' },
        { id: 'angel-eidolon', name: 'Angel Eidolon (Divine)', tradition: 'divine', fixedSkill: 'religion', summary: 'Heiliges Schutz-Eidolon.' },
        { id: 'beast-eidolon', name: 'Beast Eidolon (Primal)', tradition: 'primal', fixedSkill: 'nature', summary: 'Wilder Bestien-Kämpfer an deiner Seite.' },
        { id: 'phantom-eidolon', name: 'Phantom Eidolon (Occult)', tradition: 'occult', fixedSkill: 'occultism', summary: 'Spektraler Geisterbegleiter.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.TRAINED, 11: P.EXPERT },
      fortitude: { 1: P.EXPERT, 11: P.MASTER },
      reflex: { 1: P.TRAINED, 9: P.EXPERT },
      will: { 1: P.EXPERT, 15: P.MASTER },
      weapons: { simple: { 1: P.TRAINED, 11: P.EXPERT }, unarmed: { 1: P.TRAINED, 11: P.EXPERT } },
      armor: { unarmored: { 1: P.TRAINED, 13: P.EXPERT } },
      classDC: { 1: P.TRAINED, 9: P.EXPERT, 17: P.MASTER },
      spell: { 1: P.TRAINED, 9: P.EXPERT, 17: P.MASTER },
    },
    features: { 1: ['Eidolon (geteilter HP-Pool)', 'Act Together (effektiv 4 Aktionen pro Runde!)', 'Evolution Feat'] },
    spellcasting: { type: 'bounded', tradition: 'from-subclass', attribute: 'cha', slotsTable: BOUNDED_CASTER_SLOTS, cantripsPrepared: 5, focusPool: 1 },
    summary: 'Kämpft gemeinsam mit einem verbundenen Eidolon über Act Together.',
  },

  psychic: {
    id: 'psychic', name: 'Psychic', de: 'Psioniker', role: 'caster',
    hpPerLevel: 6, keyAttributes: ['int', 'cha'],
    hasLevel1ClassFeat: false, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: ['occultism'], choice: [], extra: 3 },
    subclasses: {
      required: true, label: 'Conscious Mind (Pflicht)',
      options: [
        { id: 'distant-grasp', name: 'The Distant Grasp', summary: 'Verstärkt Telekinetic Projectile mit enormem Schaden.' },
        { id: 'oscillating-wave', name: 'The Oscillating Wave', summary: 'Wechselspiel aus intensivem Feuer- und Kälteschaden.' },
        { id: 'infinite-eye', name: 'The Infinite Eye', summary: 'Taktische Voraussicht und verstärktes Guidance.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.TRAINED, 11: P.EXPERT },
      fortitude: { 1: P.TRAINED, 9: P.EXPERT },
      reflex: { 1: P.TRAINED, 5: P.EXPERT },
      will: { 1: P.EXPERT, 11: P.MASTER, 17: P.LEGENDARY },
      weapons: { simple: { 1: P.TRAINED, 11: P.EXPERT }, unarmed: { 1: P.TRAINED, 11: P.EXPERT } },
      armor: { unarmored: { 1: P.TRAINED, 13: P.EXPERT } },
      classDC: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
      spell: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
    },
    features: { 1: ['Occult Spontaneous (2 Slots/Rank)', 'Amped Cantrips (2 Focus Points)', 'Unleash Psyche (+2*Rank Schaden!)'] },
    spellcasting: { type: 'spontaneous', tradition: 'occult', attribute: 'key', slotsTable: FULL_CASTER_SLOTS, cantripsPrepared: 5, focusPool: 2 },
    summary: 'Meister mentaler Magie mit überladenen Amped Cantrips und Unleash Psyche.',
  },

  kineticist: {
    id: 'kineticist', name: 'Kineticist', de: 'Kinetiker', role: 'specialist',
    hpPerLevel: 8, keyAttributes: ['con'],
    hasLevel1ClassFeat: true, skillIncreaseEveryLevel: false,
    initialSkills: { fixed: ['nature'], choice: [], extra: 3 },
    subclasses: {
      required: true, label: 'Elemental Gate (Pflicht)',
      options: [
        { id: 'fire', name: 'Fire Gate', summary: 'Unerschöpfliche Feuer-Impulse & Aura-Schwäche.' },
        { id: 'earth', name: 'Earth Gate', summary: 'Steinrüstung, schweres Terrain & höchste Zähigkeit.' },
        { id: 'water', name: 'Water Gate', summary: 'Heilende Quellen (Ocean\'s Balm) und Kälte-Wellen.' },
        { id: 'air', name: 'Air Gate', summary: 'Flug, Blitz-Impulse und extreme Mobilität.' },
        { id: 'wood', name: 'Wood Gate', summary: 'Timber Sentinel Schutzbäume & Natur-Heilung.' },
        { id: 'metal', name: 'Metal Gate', summary: 'Scharfe Metallsplitter & Blitz-Leitung.' },
      ],
    },
    proficiencies: {
      perception: { 1: P.TRAINED, 11: P.EXPERT },
      fortitude: { 1: P.EXPERT, 7: P.MASTER, 15: P.LEGENDARY },
      reflex: { 1: P.EXPERT, 11: P.MASTER },
      will: { 1: P.TRAINED, 3: P.EXPERT, 17: P.MASTER },
      weapons: { simple: { 1: P.TRAINED, 11: P.EXPERT }, unarmed: { 1: P.TRAINED, 11: P.EXPERT } },
      armor: { unarmored: { 1: P.TRAINED, 13: P.EXPERT, 19: P.MASTER }, light: { 1: P.TRAINED, 13: P.EXPERT, 19: P.MASTER } },
      classDC: { 1: P.TRAINED, 7: P.EXPERT, 15: P.MASTER, 19: P.LEGENDARY },
    },
    features: { 1: ['Channel Elements (CON-Key!)', 'Elemental Blast (1/2 Aktionen, unbegrenzt!)', 'Kinetic Aura'] },
    spellcasting: null,
    summary: 'CON-basierter Elementar-Kanalisierer ohne Zauberplatz-Limit mit unbegrenzten Elementar-Impulsen.',
  },
});

export function getClassById(id) {
  return CLASSES[id] || null;
}

export function getSubclassById(classId, subclassId) {
  const cls = CLASSES[classId];
  if (!cls || !subclassId) return null;
  return cls.subclasses?.options?.find((o) => o.id === subclassId) || null;
}

export function getAllowedKeyAttributes(classId, subclassId = null) {
  const cls = CLASSES[classId];
  if (!cls) return [];
  const sub = getSubclassById(classId, subclassId);
  const set = new Set(cls.keyAttributes);
  if (sub?.keyAttributeOverride) set.add(sub.keyAttributeOverride);
  return [...set];
}

export function getEffectiveSpellTradition(classId, subclassId = null) {
  const cls = CLASSES[classId];
  if (!cls?.spellcasting) return null;
  if (cls.spellcasting.tradition === 'from-subclass') {
    const sub = getSubclassById(classId, subclassId);
    return sub?.tradition || null;
  }
  return cls.spellcasting.tradition;
}

export function getClassSpellSlots(classId, level) {
  const cls = CLASSES[classId];
  if (!cls?.spellcasting?.slotsTable) return [];
  const clamped = Math.max(1, Math.min(20, Math.floor(Number(level) || 1)));
  return [...(cls.spellcasting.slotsTable[clamped] || [])];
}

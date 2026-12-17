/**
 * AETHERFALL // Pathfinder 2E (Remaster) Feats, Archetypes & Prerequisite AST Engine
 * Strict non-overlapping feat filtering with full Prerequisite Expression AST
 * and PF2e 2-Feat Dedication Lock enforcement.
 */

import { PROFICIENCY as P } from './constants.js';
import { getAncestryById, getHeritageById } from './ancestries.js';
import { getEffectiveSpellTradition } from './classes.js';

export const FEAT_CATEGORIES = Object.freeze(['ancestry', 'class', 'skill', 'general', 'archetype']);

export const FEATS = Object.freeze({
  // ===========================================================================
  // ANCESTRY FEATS
  // ===========================================================================
  'natural-ambition': {
    id: 'natural-ambition', name: 'Natural Ambition', category: 'ancestry', level: 1,
    traits: ['human'], prerequisites: { ancestryOrHeritageIs: 'human' },
    summary: 'Erhält ein zusätzliches Level-1 Class Feat deiner Klasse.',
  },
  'general-training': {
    id: 'general-training', name: 'General Training', category: 'ancestry', level: 1,
    traits: ['human'], prerequisites: { ancestryOrHeritageIs: 'human' },
    summary: 'Erhält ein zusätzliches Level-1 General Feat.',
  },
  'nimble-elf': {
    id: 'nimble-elf', name: 'Nimble Elf', category: 'ancestry', level: 1,
    traits: ['elf'], prerequisites: { ancestryOrHeritageIs: 'elf' },
    speedBonusFt: 5, summary: '+5 ft Bewegungsgeschwindigkeit.',
  },
  'otherworldly-magic': {
    id: 'otherworldly-magic', name: 'Otherworldly Magic', category: 'ancestry', level: 1,
    traits: ['elf'], prerequisites: { ancestryOrHeritageIs: 'elf' },
    summary: 'Erhält 1 angeborenen Arcane Cantrip.',
  },
  'dwarven-weapon-familiarity': {
    id: 'dwarven-weapon-familiarity', name: 'Dwarven Weapon Familiarity', category: 'ancestry', level: 1,
    traits: ['dwarf'], prerequisites: { ancestryOrHeritageIs: 'dwarf' },
    summary: 'Zugang zu zwergischen Kriegsäxten und Hämmern.',
  },
  'unburdened-iron': {
    id: 'unburdened-iron', name: 'Unburdened Iron', category: 'ancestry', level: 1,
    traits: ['dwarf'], prerequisites: { ancestryOrHeritageIs: 'dwarf' },
    summary: 'Ignoriert Speed Penalty von Rüstungen.',
  },
  'goblin-scuttle': {
    id: 'goblin-scuttle', name: 'Goblin Scuttle', category: 'ancestry', level: 1,
    traits: ['goblin'], prerequisites: { ancestryOrHeritageIs: 'goblin' },
    summary: 'Reaktion: Step 5 ft wenn ein Verbündeter neben dir stehen bleibt.',
  },
  'burn-it': {
    id: 'burn-it', name: 'Burn It!', category: 'ancestry', level: 1,
    traits: ['goblin'], prerequisites: { ancestryOrHeritageIs: 'goblin' },
    summary: '+Status Bonus auf Feuerschaden durch Zauber & Alchemie.',
  },
  'orc-ferocity': {
    id: 'orc-ferocity', name: 'Orc Ferocity', category: 'ancestry', level: 1,
    traits: ['orc'], prerequisites: { ancestryOrHeritageIs: 'orc' },
    summary: 'Reaktion (1x/Tag): Bleibt bei tödlichem Treffer auf 1 HP statt Dying!',
  },
  'halfling-luck': {
    id: 'halfling-luck', name: 'Halfling Luck', category: 'ancestry', level: 1,
    traits: ['halfling'], prerequisites: { ancestryOrHeritageIs: 'halfling' },
    summary: 'Freie Aktion (1x/Tag): Misslungenen Skill-Check oder Save neu würfeln (Fortune).',
  },
  'gnome-obsession': {
    id: 'gnome-obsession', name: 'Gnome Obsession', category: 'ancestry', level: 1,
    traits: ['gnome'], prerequisites: { ancestryOrHeritageIs: 'gnome' },
    summary: 'Ein Lore-Skill steigt automatisch bis Legendary.',
  },
  'grasping-reach': {
    id: 'grasping-reach', name: 'Grasping Reach', category: 'ancestry', level: 1,
    traits: ['leshy'], prerequisites: { ancestryOrHeritageIs: 'leshy' },
    summary: 'Zweihandwaffen erhalten 10 ft Reach (1 Würfelgröße kleiner).',
  },
  'catfolk-dance': {
    id: 'catfolk-dance', name: 'Catfolk Dance', category: 'ancestry', level: 1,
    traits: ['catfolk'], prerequisites: { ancestryOrHeritageIs: 'catfolk' },
    summary: '1 Aktion Acrobatics vs Reflex DC -> Gegner wird Off-Guard.',
  },
  'tengu-weapon-familiarity': {
    id: 'tengu-weapon-familiarity', name: 'Tengu Weapon Familiarity', category: 'ancestry', level: 1,
    traits: ['tengu'], prerequisites: { ancestryOrHeritageIs: 'tengu' },
    summary: 'Beherrscht Katana, Wakizashi und Khakkara.',
  },
  'kobold-breath': {
    id: 'kobold-breath', name: 'Kobold Breath', category: 'ancestry', level: 1,
    traits: ['kobold'], prerequisites: { ancestryOrHeritageIs: 'kobold' },
    summary: '2 Aktionen: 15 ft Cone Drachenatem (1d4/2 Stufen).',
  },
  'remorseless-lash': {
    id: 'remorseless-lash', name: 'Remorseless Lash', category: 'ancestry', level: 1,
    traits: ['hobgoblin'], prerequisites: { ancestryOrHeritageIs: 'hobgoblin' },
    summary: 'Nahkampftreffer verhindern, dass Frightened unter 1 sinkt!',
  },
  'cheek-pouches': {
    id: 'cheek-pouches', name: 'Cheek Pouches', category: 'ancestry', level: 1,
    traits: ['ratfolk'], prerequisites: { ancestryOrHeritageIs: 'ratfolk' },
    summary: 'Verstaut 4 Light-Items sicher und schnell griffbereit.',
  },
  'shadow-blending': {
    id: 'shadow-blending', name: 'Shadow Blending', category: 'ancestry', level: 1,
    traits: ['fetchling'], prerequisites: { ancestryOrHeritageIs: 'fetchling' },
    summary: 'Erhöht Concealed Flat Check im Halbdunkel auf DC 7.',
  },
  'fox-trick': {
    id: 'fox-trick', name: 'Fox Trick', category: 'ancestry', level: 1,
    traits: ['kitsune'], prerequisites: { ancestryOrHeritageIs: 'kitsune' },
    summary: 'Angeborener Täuschungs-Trick mit Deception.',
  },
  'sharp-claws': {
    id: 'sharp-claws', name: 'Razor Claws', category: 'ancestry', level: 1,
    traits: ['lizardfolk'], prerequisites: { ancestryOrHeritageIs: 'lizardfolk' },
    summary: 'Klauenangriff wird 1d6 slashing mit Versatile Piercing.',
  },
  'halo-nephilim': {
    id: 'halo-nephilim', name: 'Halo', category: 'ancestry', level: 1,
    traits: ['nephilim'], prerequisites: { ancestryOrHeritageIs: 'nephilim' },
    summary: 'Leuchtender Heiligenschein (20 ft Bright Light).',
  },

  // ===========================================================================
  // CLASS FEATS (Strictly locked to their respective Class via classIs!)
  // ===========================================================================
  'sudden-charge': {
    id: 'sudden-charge', name: 'Sudden Charge', category: 'class', level: 1,
    traits: ['fighter', 'barbarian', 'flourish', 'open'],
    prerequisites: { anyOf: [{ classIs: 'fighter' }, { classIs: 'barbarian' }] },
    actions: 2, summary: '2 Aktionen: Zweimal Stride + 1 Melee Strike!',
  },
  'vicious-swing': {
    id: 'vicious-swing', name: 'Vicious Swing', category: 'class', level: 1,
    traits: ['fighter', 'flourish'], prerequisites: { classIs: 'fighter' },
    actions: 2, summary: '2 Aktionen: +1 zusätzlicher Waffenschadenswürfel (+2 ab L10, +3 ab L18).',
  },
  'double-slice': {
    id: 'double-slice', name: 'Double Slice', category: 'class', level: 1,
    traits: ['fighter'], prerequisites: { classIs: 'fighter' },
    actions: 2, summary: '2 Aktionen: Zwei Strikes mit beiden Waffen auf gleichem MAP!',
  },
  'slam-down': {
    id: 'slam-down', name: 'Slam Down', category: 'class', level: 4,
    traits: ['fighter', 'flourish'], prerequisites: { allOf: [{ classIs: 'fighter' }, { minLevel: 4 }] },
    actions: 2, summary: '2 Aktionen: Strike + automatischer Trip-Versuch ohne MAP-Anstieg.',
  },
  'raging-intimidation': {
    id: 'raging-intimidation', name: 'Raging Intimidation', category: 'class', level: 1,
    traits: ['barbarian'], prerequisites: { classIs: 'barbarian' },
    summary: 'Erlaubt Demoralize trotz Rage (Concentrate-Ausnahme) + Intimidating Glare.',
  },
  'raging-thrower': {
    id: 'raging-thrower', name: 'Raging Thrower', category: 'class', level: 1,
    traits: ['barbarian'], prerequisites: { classIs: 'barbarian' },
    summary: 'Addiert vollen Rage-Schaden auf Wurfwaffen.',
  },
  'deitys-domain': {
    id: 'deitys-domain', name: "Deity's Domain", category: 'class', level: 1,
    traits: ['champion'], prerequisites: { classIs: 'champion' },
    summary: 'Erhält einen Domain Focus Spell und +1 Focus Point.',
  },
  'weight-of-guilt': {
    id: 'weight-of-guilt', name: 'Weight of Guilt', category: 'class', level: 1,
    traits: ['champion'], prerequisites: { classIs: 'champion' },
    summary: 'Champion-Reaktion macht Gegner Stupefied 2.',
  },
  'dragon-stance': {
    id: 'dragon-stance', name: 'Dragon Stance', category: 'class', level: 1,
    traits: ['monk', 'stance'], prerequisites: { classIs: 'monk' },
    actions: 1, summary: '1d10 Bludgeoning Backswing-Tritt und ignoriert Difficult Terrain.',
  },
  'mountain-stance': {
    id: 'mountain-stance', name: 'Mountain Stance', category: 'class', level: 1,
    traits: ['monk', 'stance'], prerequisites: { classIs: 'monk' },
    actions: 1, summary: '+4 Item Bonus auf Unarmored AC (DEX Cap 0) + 1d8 Falling Stone.',
  },
  'twin-takedown': {
    id: 'twin-takedown', name: 'Twin Takedown', category: 'class', level: 1,
    traits: ['ranger', 'flourish'], prerequisites: { classIs: 'ranger' },
    actions: 1, summary: '1 Aktion: Zwei Strikes gegen gejagte Beute mit zwei Waffen!',
  },
  'hunted-shot': {
    id: 'hunted-shot', name: 'Hunted Shot', category: 'class', level: 1,
    traits: ['ranger', 'flourish'], prerequisites: { classIs: 'ranger' },
    actions: 1, summary: '1 Aktion: Zwei Bogen-Strikes gegen gejagte Beute (Schaden kombiniert).',
  },
  'gravity-weapon': {
    id: 'gravity-weapon', name: 'Gravity Weapon', category: 'class', level: 1,
    traits: ['ranger'], prerequisites: { classIs: 'ranger' },
    summary: 'Focus Spell: +2 Status Bonus pro Schadenswürfel beim ersten Strike jeder Runde.',
  },
  'nimble-dodge': {
    id: 'nimble-dodge', name: 'Nimble Dodge', category: 'class', level: 1,
    traits: ['rogue', 'swashbuckler'],
    prerequisites: { anyOf: [{ classIs: 'rogue' }, { classIs: 'swashbuckler' }] },
    actions: 'reaction', summary: 'Reaktion: +2 Circumstance Bonus auf AC gegen einen Angriff.',
  },
  'twin-feint': {
    id: 'twin-feint', name: 'Twin Feint', category: 'class', level: 1,
    traits: ['rogue'], prerequisites: { classIs: 'rogue' },
    actions: 2, summary: '2 Aktionen: Erster Strike macht Ziel Off-Guard für den zweiten Strike (Sneak Attack!).',
  },
  'gang-up': {
    id: 'gang-up', name: 'Gang Up', category: 'class', level: 6,
    traits: ['rogue'], prerequisites: { allOf: [{ classIs: 'rogue' }, { minLevel: 6 }] },
    summary: 'Gegner in Reichweite von dir & einem Verbündeten gilt automatisch als geflankt!',
  },
  'reach-spell': {
    id: 'reach-spell', name: 'Reach Spell', category: 'class', level: 1,
    traits: ['wizard', 'cleric', 'druid', 'bard', 'sorcerer', 'witch', 'oracle', 'spellshape'],
    prerequisites: { anyOf: [{ classIs: 'wizard' }, { classIs: 'cleric' }, { classIs: 'druid' }, { classIs: 'bard' }, { classIs: 'sorcerer' }, { classIs: 'witch' }, { classIs: 'oracle' }] },
    actions: 1, summary: '1 Aktion Spellshape: Erhöht Zauberreichweite um +30 ft (Touch -> 30 ft).',
  },
  'widen-spell': {
    id: 'widen-spell', name: 'Widen Spell', category: 'class', level: 1,
    traits: ['wizard', 'druid', 'sorcerer', 'witch', 'spellshape'],
    prerequisites: { anyOf: [{ classIs: 'wizard' }, { classIs: 'druid' }, { classIs: 'sorcerer' }, { classIs: 'witch' }] },
    actions: 1, summary: '1 Aktion Spellshape: Vergrößert Burst/Cone/Line um +5 bis +10 ft.',
  },
  'healing-hands': {
    id: 'healing-hands', name: 'Healing Hands', category: 'class', level: 1,
    traits: ['cleric'], prerequisites: { classIs: 'cleric' },
    summary: 'Heal-Zauber nutzen d10 statt d8 Würfel!',
  },
  'lingering-composition': {
    id: 'lingering-composition', name: 'Lingering Composition', category: 'class', level: 1,
    traits: ['bard', 'spellshape'], prerequisites: { classIs: 'bard' },
    actions: 'free', summary: 'Verlängert Courageous Anthem auf 3–4 Runden per Performance-Check.',
  },
  'storm-born': {
    id: 'storm-born', name: 'Storm Born', category: 'class', level: 1,
    traits: ['druid'], prerequisites: { classIs: 'druid' },
    summary: 'Kein Malus durch Wind/Regen/Nebel im Kampf.',
  },
  'dangerous-sorcery': {
    id: 'dangerous-sorcery', name: 'Anoint Ally', category: 'class', level: 1,
    traits: ['sorcerer'], prerequisites: { classIs: 'sorcerer' },
    summary: 'Überträgt deinen Blood-Magic-Effekt auf Verbündete.',
  },
  'cackle': {
    id: 'cackle', name: 'Cackle', category: 'class', level: 1,
    traits: ['witch'], prerequisites: { classIs: 'witch' },
    actions: 'free', summary: 'Focus Spell (Free Action): Sustain einen aktiven Zauber ohne Aktionskosten!',
  },
  'foretell-harm': {
    id: 'foretell-harm', name: 'Foretell Harm', category: 'class', level: 1,
    traits: ['oracle'], prerequisites: { classIs: 'oracle' },
    summary: 'Cursebound: Zusätzlicher Schaden nach erfolgreichem Kampfzauber.',
  },
  'quick-bomber': {
    id: 'quick-bomber', name: 'Quick Bomber', category: 'class', level: 1,
    traits: ['alchemist'], prerequisites: { classIs: 'alchemist' },
    actions: 1, summary: '1 Aktion: Bombe ziehen/herstellen UND sofort werfen!',
  },
  'expansive-spellstrike': {
    id: 'expansive-spellstrike', name: 'Expansive Spellstrike', category: 'class', level: 2,
    traits: ['magus'], prerequisites: { allOf: [{ classIs: 'magus' }, { minLevel: 2 }] },
    summary: 'Erlaubt Burst/Cone/Line-Zauber (wie Fireball!) direkt im Spellstrike.',
  },
  'extend-boost': {
    id: 'extend-boost', name: 'Extend Boost', category: 'class', level: 1,
    traits: ['summoner'], prerequisites: { classIs: 'summoner' },
    summary: 'Verlängert Boost Eidolon auf 3–4 Runden.',
  },
  'psi-burst': {
    id: 'psi-burst', name: 'Psi Burst', category: 'class', level: 1,
    traits: ['psychic', 'psyche'], prerequisites: { classIs: 'psychic' },
    actions: 1, summary: '1 Aktion (Unleash Psyche): 1d4/Stufe Force/Mental-Schaden (Basic Reflex).',
  },
  'flying-flame': {
    id: 'flying-flame', name: 'Flying Flame', category: 'class', level: 1,
    traits: ['kineticist', 'fire', 'impulse'],
    prerequisites: { allOf: [{ classIs: 'kineticist' }, { subclassIs: 'fire' }] },
    actions: 2, summary: '2 Aktionen: 30 ft Feuerpfad (1d6+ Feuer, Basic Reflex) ohne Zauberplatz!',
  },
  'oceans-balm': {
    id: 'oceans-balm', name: "Ocean's Balm", category: 'class', level: 1,
    traits: ['kineticist', 'water', 'healing', 'impulse'],
    prerequisites: { allOf: [{ classIs: 'kineticist' }, { subclassIs: 'water' }] },
    actions: 1, summary: '1 Aktion: Heilt 1d8 HP + Feuerresistenz (10 Min Cooldown/Ziel).',
  },
  'known-weaknesses': {
    id: 'known-weaknesses', name: 'Known Weaknesses', category: 'class', level: 1,
    traits: ['investigator'], prerequisites: { classIs: 'investigator' },
    summary: 'Kostenloses Recall Knowledge bei Devise a Stratagem (+1 Crit-Bonus für Verbündete!).',
  },
  'hit-the-dirt': {
    id: 'hit-the-dirt', name: 'Hit the Dirt!', category: 'class', level: 1,
    traits: ['gunslinger'], prerequisites: { classIs: 'gunslinger' },
    actions: 'reaction', summary: 'Reaktion: Springt zur Seite (+2 Circumstance AC gegen Fernkampf).',
  },
  'explosive-leap': {
    id: 'explosive-leap', name: 'Explosive Leap', category: 'class', level: 1,
    traits: ['inventor', 'unstable'], prerequisites: { classIs: 'inventor' },
    actions: 1, summary: '1 Aktion: 30 ft Raketen-Sprung über Hindernisse hinweg.',
  },
  'diverse-lore': {
    id: 'diverse-lore', name: 'Diverse Lore', category: 'class', level: 1,
    traits: ['thaumaturge'], prerequisites: { classIs: 'thaumaturge' },
    summary: 'Esoteric Lore gilt für Recall Knowledge über ALLE Themen!',
  },
  'youre-next': {
    id: 'youre-next', name: "You're Next", category: 'class', level: 1,
    traits: ['rogue', 'swashbuckler'],
    prerequisites: { anyOf: [{ classIs: 'rogue' }, { classIs: 'swashbuckler' }] },
    actions: 'reaction', summary: 'Reaktion nach Ausschalten eines Gegners: Sofortiges Demoralize (+2).',
  },

  // ===========================================================================
  // SKILL FEATS (Strict skill proficiency prerequisites!)
  // ===========================================================================
  'battle-medicine': {
    id: 'battle-medicine', name: 'Battle Medicine', category: 'skill', level: 1,
    traits: ['general', 'healing', 'manipulate', 'skill'],
    prerequisites: { skillRankAtLeast: { skill: 'medicine', rank: P.TRAINED } },
    actions: 1, summary: '1 Aktion im Kampf: Sofortige Treat-Wounds-Heilung (2d8+ HP)!',
  },
  'intimidating-glare': {
    id: 'intimidating-glare', name: 'Intimidating Glare', category: 'skill', level: 1,
    traits: ['general', 'skill'],
    prerequisites: { skillRankAtLeast: { skill: 'intimidation', rank: P.TRAINED } },
    summary: 'Demoralize funktioniert visuell ohne Sprachbarriere (kein -4 Malus!).',
  },
  'bon-mot': {
    id: 'bon-mot', name: 'Bon Mot', category: 'skill', level: 1,
    traits: ['auditory', 'concentrate', 'emotion', 'general', 'linguistic', 'mental', 'skill'],
    prerequisites: { skillRankAtLeast: { skill: 'diplomacy', rank: P.TRAINED } },
    actions: 1, summary: '1 Aktion Diplomacy vs Will DC -> -2/-3 Status auf Perception & Will Saves!',
  },
  'titan-wrestler': {
    id: 'titan-wrestler', name: 'Titan Wrestler', category: 'skill', level: 1,
    traits: ['general', 'skill'],
    prerequisites: { skillRankAtLeast: { skill: 'athletics', rank: P.TRAINED } },
    summary: 'Erlaubt Trip/Grapple/Shove/Disarm gegen Kreaturen bis zu 2 Größenstufen größer!',
  },
  'cat-fall': {
    id: 'cat-fall', name: 'Cat Fall', category: 'skill', level: 1,
    traits: ['general', 'skill'],
    prerequisites: { skillRankAtLeast: { skill: 'acrobatics', rank: P.TRAINED } },
    summary: 'Reduziert Fallhöhe (10 ft T / 25 ft E / 50 ft M / kein Fallschaden L).',
  },
  'quick-repair': {
    id: 'quick-repair', name: 'Quick Repair', category: 'skill', level: 1,
    traits: ['general', 'skill'],
    prerequisites: { skillRankAtLeast: { skill: 'crafting', rank: P.TRAINED } },
    summary: 'Repariert Schilde und Ausrüstung in 1 Minute (3 Aktionen als Master, 1 Aktion als Legendary!).',
  },
  'bargain-hunter': {
    id: 'bargain-hunter', name: 'Bargain Hunter', category: 'skill', level: 1,
    traits: ['general', 'skill'],
    prerequisites: { skillRankAtLeast: { skill: 'diplomacy', rank: P.TRAINED } },
    summary: 'Nutzt Diplomacy für Earn Income & bessere Handelspreise auf dem Markt!',
  },
  'continual-recovery': {
    id: 'continual-recovery', name: 'Continual Recovery', category: 'skill', level: 2,
    traits: ['general', 'skill'],
    prerequisites: { allOf: [{ minLevel: 2 }, { skillRankAtLeast: { skill: 'medicine', rank: P.EXPERT } }] },
    summary: 'Senkt Treat-Wounds-Immunität von 1 Stunde auf 10 Minuten!',
  },
  'ward-medic': {
    id: 'ward-medic', name: 'Ward Medic', category: 'skill', level: 2,
    traits: ['general', 'skill'],
    prerequisites: { allOf: [{ minLevel: 2 }, { skillRankAtLeast: { skill: 'medicine', rank: P.EXPERT } }] },
    summary: 'Behandelt 2 (Master 4, Legendary 8) Verbündete gleichzeitig mit Treat Wounds.',
  },
  'kip-up': {
    id: 'kip-up', name: 'Kip Up', category: 'skill', level: 7,
    traits: ['general', 'skill'],
    prerequisites: { allOf: [{ minLevel: 7 }, { skillRankAtLeast: { skill: 'acrobatics', rank: P.MASTER } }] },
    actions: 'free', summary: 'Freie Aktion: Aufstehen aus Prone OHNE Reactive Strike auszulösen!',
  },
  'steady-balance': { id: 'steady-balance', name: 'Steady Balance', category: 'skill', level: 1, traits: ['general', 'skill'], prerequisites: { skillRankAtLeast: { skill: 'acrobatics', rank: P.TRAINED } }, summary: 'Erfolg bei Balance wird Kritischer Erfolg.' },
  'specialty-crafting': { id: 'specialty-crafting', name: 'Specialty Crafting', category: 'skill', level: 1, traits: ['general', 'skill'], prerequisites: { skillRankAtLeast: { skill: 'crafting', rank: P.TRAINED } }, summary: '+1 Circumstance Bonus beim Herstellen in deiner Spezialisierung.' },
  'student-of-the-canon': { id: 'student-of-the-canon', name: 'Student of the Canon', category: 'skill', level: 1, traits: ['general', 'skill'], prerequisites: { skillRankAtLeast: { skill: 'religion', rank: P.TRAINED } }, summary: 'Kritischer Fehlschlag bei Religion-Recall-Knowledge wird normaler Fehlschlag.' },
  'streetwise': { id: 'streetwise', name: 'Streetwise', category: 'skill', level: 1, traits: ['general', 'skill'], prerequisites: { skillRankAtLeast: { skill: 'society', rank: P.TRAINED } }, summary: 'Nutzt Society zum Informationen sammeln in Städten.' },
  'assurance-athletics': { id: 'assurance-athletics', name: 'Assurance (Athletics)', category: 'skill', level: 1, traits: ['fortune', 'general', 'skill'], prerequisites: { skillRankAtLeast: { skill: 'athletics', rank: P.TRAINED } }, summary: 'Nimmt 10 + Proficiency Bonus ohne MAP/Malus!' },
  'assurance-arcana': { id: 'assurance-arcana', name: 'Assurance (Arcana)', category: 'skill', level: 1, traits: ['fortune', 'general', 'skill'], prerequisites: { skillRankAtLeast: { skill: 'arcana', rank: P.TRAINED } }, summary: 'Nimmt 10 + Proficiency Bonus bei Arcana.' },
  'assurance-survival': { id: 'assurance-survival', name: 'Assurance (Survival)', category: 'skill', level: 1, traits: ['fortune', 'general', 'skill'], prerequisites: { skillRankAtLeast: { skill: 'survival', rank: P.TRAINED } }, summary: 'Nimmt 10 + Proficiency Bonus bei Survival.' },
  'pickpocket': { id: 'pickpocket', name: 'Pickpocket', category: 'skill', level: 1, traits: ['general', 'skill'], prerequisites: { skillRankAtLeast: { skill: 'thievery', rank: P.TRAINED } }, summary: 'Schneller Taschendiebstahl ohne Malus.' },
  'dubious-knowledge': { id: 'dubious-knowledge', name: 'Dubious Knowledge', category: 'skill', level: 1, traits: ['general', 'skill'], prerequisites: {}, summary: 'Bei fehlgeschlagenem Recall Knowledge gibt es 1 wahre & 1 falsche Info.' },

  // ===========================================================================
  // GENERAL FEATS
  // ===========================================================================
  toughness: {
    id: 'toughness', name: 'Toughness', category: 'general', level: 1,
    traits: ['general'], prerequisites: {},
    hpPerLevelBonus: 1, summary: '+1 Max HP pro Stufe & Recovery Check DC sinkt auf 9 + Dying!',
  },
  fleet: {
    id: 'fleet', name: 'Fleet', category: 'general', level: 1,
    traits: ['general'], prerequisites: {},
    speedBonusFt: 5, summary: '+5 ft Bewegungsgeschwindigkeit.',
  },
  'incredible-initiative': {
    id: 'incredible-initiative', name: 'Incredible Initiative', category: 'general', level: 1,
    traits: ['general'], prerequisites: {},
    initiativeBonus: 2, summary: '+2 Circumstance Bonus auf Initiative-Würfe!',
  },
  'shield-block': {
    id: 'shield-block', name: 'Shield Block', category: 'general', level: 1,
    traits: ['general'], prerequisites: {},
    actions: 'reaction', summary: 'Reaktion: Blockt Schaden mit erhobenem Schild (reduziert Schaden um Hardness).',
  },
  diehard: {
    id: 'diehard', name: 'Diehard', category: 'general', level: 1,
    traits: ['general'], prerequisites: {},
    summary: 'Stirbt erst bei Dying 5 statt Dying 4!',
  },
  'canny-acumen': {
    id: 'canny-acumen', name: 'Canny Acumen', category: 'general', level: 1,
    traits: ['general'], prerequisites: {},
    summary: 'Ein Save oder Perception wird sofort Expert (Master auf Stufe 17).',
  },
  'armor-proficiency': {
    id: 'armor-proficiency', name: 'Armor Proficiency', category: 'general', level: 1,
    traits: ['general'], prerequisites: {},
    summary: 'Erhält Trained in nächsthöherer Rüstungsklasse (Light -> Medium -> Heavy).',
  },

  // ===========================================================================
  // ARCHETYPE / MULTICLASS DEDICATIONS (2-Feat-Lock Enforced!)
  // ===========================================================================
  'medic-dedication': {
    id: 'medic-dedication', name: 'Medic Dedication', category: 'archetype', level: 2,
    isDedication: true, archetypeId: 'medic',
    traits: ['archetype', 'dedication'],
    prerequisites: { allOf: [{ minLevel: 2 }, { skillRankAtLeast: { skill: 'medicine', rank: P.TRAINED } }, { hasFeat: 'battle-medicine' }, { dedicationLockClear: true }] },
    summary: 'Experte in Medicine + extra Heilung bei Battle Medicine (1x/Tag Immunität ignorieren!).',
  },
  'doctors-visitation': {
    id: 'doctors-visitation', name: "Doctor's Visitation", category: 'archetype', level: 4,
    archetypeId: 'medic', traits: ['archetype', 'flourish'],
    prerequisites: { allOf: [{ minLevel: 4 }, { hasFeat: 'medic-dedication' }] },
    actions: 1, summary: '1 Aktion: Stride + sofortige Battle Medicine!',
  },
  'treat-condition': {
    id: 'treat-condition', name: 'Treat Condition', category: 'archetype', level: 4,
    archetypeId: 'medic', traits: ['archetype', 'healing', 'manipulate'],
    prerequisites: { allOf: [{ minLevel: 4 }, { hasFeat: 'medic-dedication' }] },
    actions: 2, summary: '2 Aktionen: Entfernt Clumsy, Enfeebled oder Sickened.',
  },
  'fighter-dedication': {
    id: 'fighter-dedication', name: 'Fighter Dedication', category: 'archetype', level: 2,
    isDedication: true, archetypeId: 'fighter-mc',
    traits: ['archetype', 'dedication', 'multiclass'],
    prerequisites: { allOf: [{ minLevel: 2 }, { not: { classIs: 'fighter' } }, { attributeAtLeast: { attr: 'str', min: 2 } }, { attributeAtLeast: { attr: 'dex', min: 2 } }, { dedicationLockClear: true }] },
    summary: 'Multiclass Fighter: Trained in Martial Weapons + Athletics/Acrobatics.',
  },
  'wizard-dedication': {
    id: 'wizard-dedication', name: 'Wizard Dedication', category: 'archetype', level: 2,
    isDedication: true, archetypeId: 'wizard-mc',
    traits: ['archetype', 'dedication', 'multiclass'],
    prerequisites: { allOf: [{ minLevel: 2 }, { not: { classIs: 'wizard' } }, { attributeAtLeast: { attr: 'int', min: 2 } }, { dedicationLockClear: true }] },
    grantsTradition: 'arcane',
    summary: 'Multiclass Wizard: Erhält 2 Arcane Cantrips & Zauberbuch.',
  },
  'sentinel-dedication': {
    id: 'sentinel-dedication', name: 'Sentinel Dedication', category: 'archetype', level: 2,
    isDedication: true, archetypeId: 'sentinel',
    traits: ['archetype', 'dedication'],
    prerequisites: { allOf: [{ minLevel: 2 }, { dedicationLockClear: true }] },
    summary: 'Erhält Trained in Light/Medium Armor (oder Heavy wenn Medium bereits Trained) mit automatischer Skalierung!',
  },
});

export function getFeatById(id) {
  return FEATS[id] || null;
}

/**
 * Evaluates the PF2e 2-Feat Dedication Lock:
 * Once a character takes a Dedication feat (archetypeId X), they CANNOT take
 * another Dedication feat until they have taken at least 2 other feats from archetype X!
 */
export function getDedicationLockStatus(chosenFeatIds = []) {
  const dedications = [];
  const countsByArchetype = new Map();

  for (const id of chosenFeatIds) {
    const f = FEATS[id];
    if (!f || !f.archetypeId) continue;
    if (f.isDedication) {
      dedications.push(f);
    } else {
      countsByArchetype.set(f.archetypeId, (countsByArchetype.get(f.archetypeId) || 0) + 1);
    }
  }

  const lockedArchetypes = [];
  for (const ded of dedications) {
    const followUps = countsByArchetype.get(ded.archetypeId) || 0;
    if (followUps < 2) {
      lockedArchetypes.push({ archetypeId: ded.archetypeId, dedicationId: ded.id, name: ded.name, followUps, needed: 2 - followUps });
    }
  }

  return {
    isLocked: lockedArchetypes.length > 0,
    lockedArchetypes,
  };
}

/**
 * Evaluates a Prerequisite AST node without short-circuiting so the Rule Coach
 * can display EVERY unmet requirement clearly!
 */
export function evaluatePrerequisite(node, ctx) {
  if (!node || typeof node !== 'object' || Object.keys(node).length === 0) {
    return { ok: true, reasons: [] };
  }

  const reasons = [];

  if (node.allOf) {
    for (const child of node.allOf) {
      const r = evaluatePrerequisite(child, ctx);
      if (!r.ok) reasons.push(...r.reasons);
    }
    return { ok: reasons.length === 0, reasons };
  }

  if (node.anyOf) {
    const subReasons = [];
    for (const child of node.anyOf) {
      const r = evaluatePrerequisite(child, ctx);
      if (r.ok) return { ok: true, reasons: [] };
      subReasons.push(r.reasons.join(', '));
    }
    return { ok: false, reasons: [`Mindestens eine Bedingung nötig: (${subReasons.join(' ODER ')})`] };
  }

  if (node.not) {
    const r = evaluatePrerequisite(node.not, ctx);
    if (r.ok) {
      return { ok: false, reasons: ['Darf diese Voraussetzung NICHT erfüllen (Ausschlussregel).'] };
    }
    return { ok: true, reasons: [] };
  }

  if (node.minLevel !== undefined) {
    if ((ctx.level || 1) < node.minLevel) {
      reasons.push(`Benötigt mindestens Stufe ${node.minLevel} (aktuell Stufe ${ctx.level || 1}).`);
    }
  }

  if (node.classIs !== undefined) {
    if (ctx.classId !== node.classIs) {
      reasons.push(`Nur für Klasse "${node.classIs}" (aktuell "${ctx.classId || 'keine'}").`);
    }
  }

  if (node.subclassIs !== undefined) {
    if (ctx.subclassId !== node.subclassIs) {
      reasons.push(`Benötigt Subclass "${node.subclassIs}" (aktuell "${ctx.subclassId || 'keine'}").`);
    }
  }

  if (node.ancestryOrHeritageIs !== undefined) {
    const anc = getAncestryById(ctx.ancestryId);
    const her = getHeritageById(ctx.heritageId);
    const allowedTraits = new Set([
      ctx.ancestryId,
      ...(anc?.traits || []),
      ...(her?.traits || []),
    ]);
    if (!allowedTraits.has(node.ancestryOrHeritageIs)) {
      reasons.push(`Nur für Ancestry/Heritage "${node.ancestryOrHeritageIs}" (aktuell "${ctx.ancestryId || 'keine'}").`);
    }
  }

  if (node.skillRankAtLeast) {
    const { skill, rank } = node.skillRankAtLeast;
    const current = ctx.skills?.[skill] ?? P.UNTRAINED;
    if (current < rank) {
      const names = ['Untrained', 'Trained', 'Expert', 'Master', 'Legendary'];
      reasons.push(`Benötigt ${skill} mindestens ${names[rank]} (aktuell ${names[current]}).`);
    }
  }

  if (node.attributeAtLeast) {
    const { attr, min } = node.attributeAtLeast;
    const current = ctx.attributes?.[attr] ?? 0;
    if (current < min) {
      reasons.push(`Benötigt ${attr.toUpperCase()} mindestens +${min} (aktuell +${current}).`);
    }
  }

  if (node.hasFeat) {
    if (!(ctx.feats || []).includes(node.hasFeat)) {
      const f = FEATS[node.hasFeat];
      reasons.push(`Benötigt zuerst das Feat "${f?.name || node.hasFeat}".`);
    }
  }

  if (node.hasSpellTradition) {
    const trad = getEffectiveSpellTradition(ctx.classId, ctx.subclassId);
    if (trad !== node.hasSpellTradition) {
      reasons.push(`Benötigt Zaubertradition "${node.hasSpellTradition}".`);
    }
  }

  if (node.dedicationLockClear) {
    const lock = getDedicationLockStatus(ctx.priorFeats || ctx.feats || []);
    if (lock.isLocked) {
      const first = lock.lockedArchetypes[0];
      reasons.push(`2-Feat-Dedication-Lock aktiv: Wähle zuerst noch ${first.needed} Feat(s) aus "${first.name}".`);
    }
  }

  return { ok: reasons.length === 0, reasons };
}

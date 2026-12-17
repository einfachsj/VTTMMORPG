/**
 * VTTMMORPG // Pathfinder 2E (Remaster) Canonical Character Derived-Stats Engine
 * Pure function computeCharacterStats(character) — 100% shared between Server and Client!
 * Includes 6 original ORC-compliant ready-to-play PF2e presets and VTTMMORPG ORC JSON Export/Import.
 */

import {
  PROFICIENCY as P,
  PROFICIENCY_LABELS,
  SAVE_ATTRIBUTES,
  SIZE_METRICS,
} from './constants.js';
import { computeProficiencyBonus, resolveModifiers, computeMAP, createModifier } from './math.js';
import { collectConditionModifiers, getConditionValue, expandConditions } from './conditions.js';
import { ANCESTRIES, getHeritageById, resolveVision } from './ancestries.js';
import { BACKGROUNDS } from './backgrounds.js';
import { CLASSES, resolveRankAtLevel, getEffectiveSpellTradition, getClassSpellSlots, getSubclassById } from './classes.js';
import { CORE_SKILLS } from './skills.js';
import { FEATS } from './feats.js';
import { WEAPONS, ARMORS, SHIELDS, getItemById, calculateBulk } from './equipment.js';
import { validateCharacter } from './validator.js';

export function computeCharacterStats(char) {
  const validation = validateCharacter(char);
  const level = Math.max(1, Math.min(20, Math.floor(Number(char.level) || 1)));
  const anc = ANCESTRIES[char.ancestryId] || ANCESTRIES.human;
  const her = getHeritageById(char.heritageId);
  const bg = BACKGROUNDS[char.backgroundId] || BACKGROUNDS.warrior;
  const cls = CLASSES[char.classId] || CLASSES.fighter;
  const sub = getSubclassById(cls.id, char.subclassId);
  const attrs = validation.attributes;
  const feats = Array.isArray(char.feats) ? char.feats : [];
  const inventory = Array.isArray(char.inventory) ? char.inventory : [];
  const coins = char.coins || { pp: 0, gp: 15, sp: 0, cp: 0 };

  // Bulk & Encumbrance -> auto Encumbered condition if over 5 + STR
  const bulk = calculateBulk(inventory, coins, attrs.str);
  let conditions = Array.isArray(char.conditions) ? [...char.conditions] : [];
  if (bulk.isEncumbered && !conditions.some((c) => c.slug === 'encumbered')) {
    conditions.push({ slug: 'encumbered', lockedBySystem: true });
  }
  const expandedConditions = expandConditions(conditions);

  // Max HP (Ancestry + Heritage HP + Level * (ClassHP + CON + Toughness) - Drained * Level)
  const toughnessPerLvl = feats.includes('toughness') ? 1 : 0;
  const drained = getConditionValue(expandedConditions, 'drained');
  const maxHp = Math.max(
    1,
    (anc.hp || 8) + (her?.hpBonus || 0) + level * ((cls.hpPerLevel || 8) + attrs.con + toughnessPerLvl) - drained * level
  );
  const hp = char.hp !== undefined && char.hp !== null ? Math.max(0, Math.min(maxHp, Math.trunc(char.hp))) : maxHp;
  const tempHp = Math.max(0, Math.trunc(char.tempHp || 0));

  // Equipped Armor & Shield
  const equippedArmorEntry = inventory.find((i) => i.equipped !== false && ARMORS[i.itemId || i.id]);
  const armorDef = equippedArmorEntry ? ARMORS[equippedArmorEntry.itemId || equippedArmorEntry.id] : ARMORS['explorers-clothing'];
  const armorPotency = equippedArmorEntry?.potency || 0;
  const armorResilient = equippedArmorEntry?.resilient || 0;
  const armorProfRank = resolveRankAtLevel(cls.proficiencies.armor?.[armorDef.category] || cls.proficiencies.armor?.unarmored, level);

  const equippedShieldEntry = inventory.find((i) => i.equipped !== false && SHIELDS[i.itemId || i.id]);
  const shieldDef = equippedShieldEntry ? SHIELDS[equippedShieldEntry.itemId || equippedShieldEntry.id] : null;

  // AC Calculation
  const cappedDex = Math.min(attrs.dex, armorDef.dexCap ?? 99);
  const acMods = [
    createModifier({ slug: 'armor-item', label: armorDef.name, value: (armorDef.acBonus || 0) + armorPotency, type: 'item', selector: 'ac' }),
    ...collectConditionModifiers(expandedConditions, 'ac'),
  ];
  const acBase = 10 + cappedDex + computeProficiencyBonus(armorProfRank, level);
  const acBreakdown = resolveModifiers(acMods, acBase);

  // Perception & Initiative
  const percRank = resolveRankAtLevel(cls.proficiencies.perception, level);
  const percMods = collectConditionModifiers(expandedConditions, 'perception');
  const perception = resolveModifiers(percMods, attrs.wis + computeProficiencyBonus(percRank, level));
  const initMods = [...percMods];
  if (feats.includes('incredible-initiative')) {
    initMods.push(createModifier({ slug: 'incredible-initiative', label: 'Incredible Initiative', value: 2, type: 'circumstance', selector: 'perception' }));
  }
  const initiative = resolveModifiers(initMods, attrs.wis + computeProficiencyBonus(percRank, level));

  // Saving Throws (Fortitude, Reflex, Will)
  const saves = {};
  for (const saveName of ['fortitude', 'reflex', 'will']) {
    const rank = resolveRankAtLevel(cls.proficiencies[saveName], level);
    const attrMod = attrs[SAVE_ATTRIBUTES[saveName]];
    const mods = [...collectConditionModifiers(expandedConditions, saveName)];
    if (armorResilient > 0) {
      mods.push(createModifier({ slug: 'resilient', label: `Resilient +${armorResilient}`, value: armorResilient, type: 'item', selector: saveName }));
    }
    const resolved = resolveModifiers(mods, attrMod + computeProficiencyBonus(rank, level));
    saves[saveName] = {
      rank,
      rankCode: PROFICIENCY_LABELS[rank].code,
      total: resolved.total,
      dc: 10 + resolved.total,
      breakdown: resolved,
    };
  }

  // Class DC & Spellcasting DC / Attack
  const keyAttr = char.boosts?.classKey || cls.keyAttributes[0];
  const classDCRank = resolveRankAtLevel(cls.proficiencies.classDC, level);
  const classDC = 10 + attrs[keyAttr] + computeProficiencyBonus(classDCRank, level);

  const tradition = getEffectiveSpellTradition(cls.id, char.subclassId);
  let spellcasting = null;
  if (tradition && cls.spellcasting) {
    const spellAttr = cls.spellcasting.attribute === 'key' ? keyAttr : (cls.spellcasting.attribute || keyAttr);
    const spellRank = resolveRankAtLevel(cls.proficiencies.spell || cls.proficiencies.classDC, level);
    const baseSpellAtk = attrs[spellAttr] + computeProficiencyBonus(spellRank, level);
    const spellAtkBreakdown = resolveModifiers(collectConditionModifiers(expandedConditions, 'spell-attack'), baseSpellAtk);
    const spellDCBreakdown = resolveModifiers(collectConditionModifiers(expandedConditions, 'spell-dc'), 10 + baseSpellAtk);
    const slots = getClassSpellSlots(cls.id, level);
    spellcasting = {
      tradition,
      type: cls.spellcasting.type,
      attribute: spellAttr,
      rank: spellRank,
      rankCode: PROFICIENCY_LABELS[spellRank].code,
      attack: spellAtkBreakdown.total,
      dc: spellDCBreakdown.total,
      cantripRank: Math.max(1, Math.ceil(level / 2)),
      slots,
      focusPoolMax: cls.spellcasting.focusPool || 1,
      divineFontSlots: typeof cls.spellcasting.divineFontSlots === 'function' ? cls.spellcasting.divineFontSlots(level) : 0,
    };
  }

  // Speed in Feet
  let speedPenalty = 0;
  if (armorDef.speedPenaltyFt && !feats.includes('unburdened-iron')) {
    speedPenalty = attrs.str >= (armorDef.strThreshold || 0) ? Math.min(0, armorDef.speedPenaltyFt + 5) : armorDef.speedPenaltyFt;
  }
  const speedMods = [
    ...collectConditionModifiers(expandedConditions, 'speed'),
  ];
  if (feats.includes('fleet')) speedMods.push(createModifier({ slug: 'fleet', label: 'Fleet', value: 5, type: 'untyped', selector: 'speed' }));
  if (feats.includes('nimble-elf')) speedMods.push(createModifier({ slug: 'nimble-elf', label: 'Nimble Elf', value: 5, type: 'untyped', selector: 'speed' }));
  if (cls.id === 'monk' && level >= 3) {
    const monkSpeed = level >= 19 ? 30 : level >= 15 ? 25 : level >= 11 ? 20 : level >= 7 ? 15 : 10;
    speedMods.push(createModifier({ slug: 'incredible-movement', label: 'Incredible Movement', value: monkSpeed, type: 'status', selector: 'speed' }));
  }
  const speedResolved = resolveModifiers(speedMods, (anc.speedFt || 25) + speedPenalty);
  const speedFt = Math.max(5, speedResolved.total);

  // Armor Check Penalty
  const effectiveArmorCheckPenalty = (armorDef.checkPenalty && attrs.str < (armorDef.strThreshold || 0))
    ? armorDef.checkPenalty
    : 0;

  // Skills (all 16 Core + Background Lore)
  const skills = {};
  for (const [skillId, def] of Object.entries(CORE_SKILLS)) {
    const rank = validation.skills.ranks[skillId] ?? P.UNTRAINED;
    const base = attrs[def.attribute] + computeProficiencyBonus(rank, level);
    const mods = [...collectConditionModifiers(expandedConditions, `skill-${def.attribute}`)];
    if (def.armorPenalty && effectiveArmorCheckPenalty < 0) {
      mods.push(createModifier({ slug: 'armor-check-penalty', label: 'Armor Check Penalty', value: effectiveArmorCheckPenalty, type: 'untyped', selector: 'skill-check' }));
    }
    const resolved = resolveModifiers(mods, base);
    skills[skillId] = {
      id: skillId,
      name: def.name,
      de: def.de,
      attribute: def.attribute,
      rank,
      rankCode: PROFICIENCY_LABELS[rank].code,
      total: resolved.total,
      dc: 10 + resolved.total,
      breakdown: resolved,
    };
  }

  // Weapon Strikes (Equipped Weapons + Fist fallback)
  const weaponEntries = inventory.filter((i) => i.equipped !== false && WEAPONS[i.itemId || i.id]);
  if (weaponEntries.length === 0) weaponEntries.push({ itemId: 'fist', qty: 1, equipped: true });

  const isFlurryRanger = cls.id === 'ranger' && char.subclassId === 'flurry';
  const weaponSpecBonus = level >= 15 ? 4 : level >= 7 ? 2 : 0;

  const strikes = weaponEntries.map((entry) => {
    const w = WEAPONS[entry.itemId || entry.id];
    const potency = entry.potency || 0;
    const striking = entry.striking || 0;
    const profMap = cls.proficiencies.weapons?.[w.category] || cls.proficiencies.weapons?.simple;
    const profRank = resolveRankAtLevel(profMap, level);
    const isAgile = w.traits.includes('agile');
    const isFinesse = w.traits.includes('finesse');
    const isRanged = Boolean(w.ranged);

    const atkAttr = isRanged ? 'dex' : (isFinesse && attrs.dex > attrs.str ? 'dex' : 'str');
    const atkSelector = isRanged ? 'ranged-attack' : (atkAttr === 'dex' ? 'melee-dex-attack' : 'melee-str-attack');
    const baseAtk = attrs[atkAttr] + computeProficiencyBonus(profRank, level);
    const atkMods = [...collectConditionModifiers(expandedConditions, atkSelector)];
    if (potency > 0) atkMods.push(createModifier({ slug: 'weapon-potency', label: `+${potency} Potency`, value: potency, type: 'item', selector: 'attack-roll' }));
    const atkResolved = resolveModifiers(atkMods, baseAtk);

    // Damage Bonus (Thief Rogue adds DEX to finesse melee!)
    let dmgAttrMod = isRanged ? 0 : attrs.str;
    if (!isRanged && isFinesse && cls.id === 'rogue' && char.subclassId === 'thief') {
      dmgAttrMod = attrs.dex;
    }
    const diceCount = (w.damageDice || 1) + striking;
    const dmgMods = [...collectConditionModifiers(expandedConditions, atkAttr === 'str' ? 'str-damage' : 'damage')];
    const dmgFlat = resolveModifiers(dmgMods, dmgAttrMod + weaponSpecBonus).total;
    const damageFormula = dmgFlat >= 0 ? `${diceCount}d${w.damageDie}+${dmgFlat}` : `${diceCount}d${w.damageDie}${dmgFlat}`;

    return {
      itemId: w.id,
      name: potency > 0 ? `+${potency} ${striking > 0 ? 'Striking ' : ''}${w.name}` : w.name,
      category: w.category,
      group: w.group,
      traits: w.traits,
      ranged: isRanged,
      reachFt: w.reachFt || 5,
      rangeFt: w.rangeFt || 0,
      proficiencyRank: profRank,
      attackBonus: atkResolved.total,
      map: [
        atkResolved.total + computeMAP(0, { agile: isAgile, flurryEdge: isFlurryRanger }),
        atkResolved.total + computeMAP(1, { agile: isAgile, flurryEdge: isFlurryRanger }),
        atkResolved.total + computeMAP(2, { agile: isAgile, flurryEdge: isFlurryRanger }),
      ],
      damageFormula,
      damageType: w.damageType,
      deadlyDie: w.deadlyDie || null,
      fatalDie: w.fatalDie || null,
      propertyRunes: entry.propertyRunes || [],
      breakdown: atkResolved,
    };
  });

  return {
    level,
    ancestry: anc,
    heritage: her,
    background: bg,
    class: cls,
    subclass: sub,
    size: anc.size || 'medium',
    radiusFt: (SIZE_METRICS[anc.size] || SIZE_METRICS.medium).radiusFt,
    vision: resolveVision(anc.id, her?.id),
    attributes: attrs,
    partialBoosts: validation.attributes ? null : null,
    hp,
    maxHp,
    tempHp,
    heroPoints: Math.max(0, Math.min(3, Math.trunc(char.heroPoints ?? 1))),
    ac: acBreakdown.total,
    acBreakdown,
    shield: shieldDef ? { ...shieldDef, currentHp: equippedShieldEntry.currentHp ?? shieldDef.maxHp } : null,
    perception: perception.total,
    perceptionRank: PROFICIENCY_LABELS[percRank].code,
    initiative: initiative.total,
    saves,
    classDC,
    spellcasting,
    speedFt,
    skills,
    loreSkill: bg?.lore ? { name: bg.lore, total: attrs.int + computeProficiencyBonus(P.TRAINED, level), rankCode: 'T' } : null,
    strikes,
    bulk,
    conditions: expandedConditions,
    validation,
  };
}

/** 6 Original Pre-Built Level-1 PF2e Remaster Characters (100% ORC-Compliant & Rule-Coach Verified!) */
export const ICONIC_PRESETS = Object.freeze({
  bram_fighter: {
    id: 'preset-bram',
    name: 'Bram Ironhand',
    level: 1,
    ancestryId: 'human',
    heritageId: 'versatile-human',
    backgroundId: 'warrior',
    classId: 'fighter',
    subclassId: 'weapon-master',
    portrait: './assets/tokens/hero_human.png',
    appearance: { cloak: 'crimson', outfit: 'plate', headgear: 'none', weaponVisual: 'sword', aura: 'none', tokenTier: 'normal' },
    boosts: { ancestryFree: ['str', 'con'], background: ['str', 'dex'], classKey: 'str', free1: ['str', 'dex', 'con', 'wis'] },
    trainedSkills: ['athletics', 'acrobatics', 'crafting', 'medicine'],
    feats: ['natural-ambition', 'sudden-charge', 'toughness'],
    spells: [],
    coins: { pp: 0, gp: 3, sp: 3, cp: 9 },
    inventory: [
      { itemId: 'longsword', qty: 1, equipped: true },
      { itemId: 'breastplate', qty: 1, equipped: true },
      { itemId: 'steel-shield', qty: 1, equipped: true },
      { itemId: 'backpack', qty: 1, equipped: true },
      { itemId: 'rope-50ft', qty: 1, equipped: false },
      { itemId: 'torch', qty: 1, equipped: false },
    ],
    heroPoints: 1,
    bio: 'Master of longsword and shield block — starts with Expert weapon proficiency at Level 1 (+9 to hit).',
  },
  aelia_wizard: {
    id: 'preset-aelia',
    name: 'Aelia Starweaver',
    level: 1,
    ancestryId: 'elf',
    heritageId: 'cavern-elf',
    backgroundId: 'scholar',
    classId: 'wizard',
    subclassId: 'battle-magic',
    portrait: './assets/tokens/hero_elf.png',
    appearance: { cloak: 'midnight', outfit: 'robe', headgear: 'circlet', weaponVisual: 'staff', aura: 'arcane', tokenTier: 'premium' },
    boosts: { ancestryFree: ['wis'], background: ['int', 'con'], classKey: 'int', free1: ['dex', 'con', 'int', 'wis'] },
    trainedSkills: ['crafting', 'diplomacy', 'medicine', 'nature', 'occultism', 'society'],
    feats: ['nimble-elf'],
    spells: ['telekinetic-projectile', 'electric-arc', 'ignition', 'shield', 'force-barrage', 'fear', 'breathe-fire'],
    coins: { pp: 0, gp: 8, sp: 0, cp: 0 },
    inventory: [
      { itemId: 'staff', qty: 1, equipped: true },
      { itemId: 'explorers-clothing', qty: 1, equipped: true },
      { itemId: 'backpack', qty: 1, equipped: true },
      { itemId: 'scroll-heal-1', qty: 1, equipped: false },
    ],
    heroPoints: 1,
    bio: 'Arcane battle mage with Darkvision (Cavern Elf), 35 ft speed, and devastating combat spells.',
  },
  thorin_cleric: {
    id: 'preset-thorin',
    name: 'Thorin Stoneguard',
    level: 1,
    ancestryId: 'dwarf',
    heritageId: 'forge-dwarf',
    backgroundId: 'acolyte',
    classId: 'cleric',
    subclassId: 'warpriest',
    portrait: './assets/tokens/hero_dwarf.png',
    appearance: { cloak: 'ochre', outfit: 'vestment', headgear: 'none', weaponVisual: 'shield', aura: 'gold', tokenTier: 'premium' },
    boosts: { ancestryFree: ['str'], background: ['wis', 'str'], classKey: 'wis', free1: ['str', 'con', 'wis', 'cha'] },
    trainedSkills: ['medicine', 'athletics', 'diplomacy'],
    feats: ['unburdened-iron'],
    spells: ['divine-lance', 'vitality-lash', 'guidance', 'shield', 'heal', 'bless', 'fear'],
    coins: { pp: 0, gp: 4, sp: 0, cp: 0 },
    inventory: [
      { itemId: 'warhammer', qty: 1, equipped: true },
      { itemId: 'scale-mail', qty: 1, equipped: true },
      { itemId: 'steel-shield', qty: 1, equipped: true },
      { itemId: 'healers-toolkit', qty: 1, equipped: true },
    ],
    heroPoints: 1,
    bio: 'Stalwart frontline warpriest with 4 Remaster Divine Font Heal slots, steel shield, and Darkvision.',
  },
  vexa_rogue: {
    id: 'preset-vexa',
    name: 'Vexa Whisperstep',
    level: 1,
    ancestryId: 'elf',
    heritageId: 'whisper-elf',
    backgroundId: 'criminal',
    classId: 'rogue',
    subclassId: 'thief',
    portrait: './assets/tokens/hero_elf.png',
    appearance: { cloak: 'obsidian', outfit: 'leather', headgear: 'hood', weaponVisual: 'sword', aura: 'none', tokenTier: 'normal' },
    boosts: { ancestryFree: ['cha'], background: ['dex', 'con'], classKey: 'dex', free1: ['dex', 'con', 'wis', 'cha'] },
    trainedSkills: ['acrobatics', 'athletics', 'deception', 'diplomacy', 'intimidation', 'medicine', 'society', 'survival', 'nature'],
    feats: ['nimble-elf', 'nimble-dodge'],
    spells: [],
    coins: { pp: 0, gp: 6, sp: 0, cp: 0 },
    inventory: [
      { itemId: 'rapier', qty: 1, equipped: true },
      { itemId: 'shortsword', qty: 1, equipped: true },
      { itemId: 'leather-armor', qty: 1, equipped: true },
      { itemId: 'thieves-toolkit', qty: 1, equipped: true },
    ],
    heroPoints: 1,
    bio: 'Adds DEX directly to finesse rapier damage, strikes with +1d6 Sneak Attack, and moves at 35 ft speed.',
  },
  korrak_ranger: {
    id: 'preset-korrak',
    name: 'Korrak Pinebow',
    level: 1,
    ancestryId: 'tengu',
    heritageId: 'stormtossed-tengu',
    backgroundId: 'scout',
    classId: 'ranger',
    subclassId: 'flurry',
    portrait: './assets/tokens/hero_tengu.png',
    appearance: { cloak: 'forest', outfit: 'cloak', headgear: 'hood', weaponVisual: 'bow', aura: 'emerald', tokenTier: 'premium' },
    boosts: { ancestryFree: ['str'], background: ['dex', 'wis'], classKey: 'dex', free1: ['str', 'dex', 'con', 'wis'] },
    trainedSkills: ['acrobatics', 'athletics', 'stealth', 'medicine', 'crafting'],
    feats: ['tengu-weapon-familiarity', 'hunted-shot'],
    spells: [],
    coins: { pp: 0, gp: 5, sp: 0, cp: 0 },
    inventory: [
      { itemId: 'shortbow', qty: 1, equipped: true },
      { itemId: 'katana', qty: 1, equipped: true },
      { itemId: 'studded-leather', qty: 1, equipped: true },
    ],
    heroPoints: 1,
    bio: 'Sharp-eyed avian hunter with Flurry Edge (-3/-6 MAP), katana backup, and lethal Hunted Shot.',
  },
  grok_barbarian: {
    id: 'preset-grok',
    name: 'Grok Stormcleaver',
    level: 1,
    ancestryId: 'orc',
    heritageId: 'hold-scarred-orc',
    backgroundId: 'warrior',
    classId: 'barbarian',
    subclassId: 'fury',
    portrait: './assets/tokens/hero_orc.png',
    appearance: { cloak: 'crimson', outfit: 'leather', headgear: 'none', weaponVisual: 'axe', aura: 'none', tokenTier: 'normal' },
    boosts: { ancestryFree: ['str', 'con'], background: ['str', 'con'], classKey: 'str', free1: ['str', 'dex', 'con', 'wis'] },
    trainedSkills: ['acrobatics', 'crafting', 'survival'],
    feats: ['orc-ferocity', 'raging-intimidation'],
    spells: [],
    coins: { pp: 0, gp: 8, sp: 9, cp: 0 },
    inventory: [
      { itemId: 'greataxe', qty: 1, equipped: true },
      { itemId: 'scale-mail', qty: 1, equipped: true },
      { itemId: 'backpack', qty: 1, equipped: true },
    ],
    heroPoints: 1,
    bio: 'Unstoppable orc berserker with 24 HP at Level 1 and Remaster Rage with no AC penalty.',
  },
});

export function exportCharacterJson(char) {
  const stats = computeCharacterStats(char);
  return {
    schema: 'vttmmorpg-pf2e-orc-v1',
    name: char.name,
    type: 'character',
    system: {
      details: {
        level: { value: stats.level },
        ancestry: { name: stats.ancestry.name, slug: char.ancestryId },
        heritage: { name: stats.heritage?.name || '', slug: char.heritageId },
        background: { name: stats.background.name, slug: char.backgroundId },
        class: { name: stats.class.name, slug: char.classId, subclass: char.subclassId },
        biography: { backstory: char.bio || '' },
      },
      abilities: Object.fromEntries(Object.entries(stats.attributes).map(([k, v]) => [k, { mod: v }])),
      attributes: {
        hp: { value: stats.hp, max: stats.maxHp, temp: stats.tempHp },
        ac: { value: stats.ac },
        speed: { value: stats.speedFt },
        heroPoints: { value: stats.heroPoints, max: 3 },
      },
      saves: Object.fromEntries(Object.entries(stats.saves).map(([k, v]) => [k, { value: v.total, rank: v.rank }])),
      perception: { value: stats.perception },
      skills: Object.fromEntries(Object.entries(stats.skills).map(([k, v]) => [k, { value: v.total, rank: v.rank }])),
    },
    characterSource: char,
  };
}

export function importCharacterJson(json) {
  if (json?.characterSource) return structuredClone(json.characterSource);
  if (json?.aetherfallSource) return structuredClone(json.aetherfallSource);
  throw new Error('Character JSON does not contain a valid characterSource payload; please use a VTTMMORPG export.');
}

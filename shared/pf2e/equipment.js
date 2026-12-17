/**
 * AETHERFALL // Pathfinder 2E (Remaster) Equipment, Weapons, Armor, Shields, Runes & Bulk
 * Strict integer cp pricing (1 gp = 100 cp) and integer bulkUnits (1 Light = 1, 1 Bulk = 10).
 */

import { BULK_UNITS_PER_BULK, COINS_PER_BULK } from './constants.js';

export const WEAPONS = Object.freeze({
  longsword: {
    id: 'longsword', name: 'Longsword', de: 'Langschwert', kind: 'weapon', category: 'martial', group: 'sword',
    hands: 1, damageDice: 1, damageDie: 8, damageType: 'slashing', rangeFt: 0, reachFt: 5,
    traits: ['versatile-p'], priceCp: 100, bulkUnits: 10, level: 0,
  },
  greatsword: {
    id: 'greatsword', name: 'Greatsword', de: 'Zweihänder', kind: 'weapon', category: 'martial', group: 'sword',
    hands: 2, damageDice: 1, damageDie: 12, damageType: 'slashing', rangeFt: 0, reachFt: 5,
    traits: ['versatile-p'], priceCp: 200, bulkUnits: 20, level: 0,
  },
  greataxe: {
    id: 'greataxe', name: 'Greataxe', de: 'Zweihandaxt', kind: 'weapon', category: 'martial', group: 'axe',
    hands: 2, damageDice: 1, damageDie: 12, damageType: 'slashing', rangeFt: 0, reachFt: 5,
    traits: ['sweep'], priceCp: 200, bulkUnits: 20, level: 0,
  },
  guisarme: {
    id: 'guisarme', name: 'Guisarme', de: 'Guisarme (Reach)', kind: 'weapon', category: 'martial', group: 'polearm',
    hands: 2, damageDice: 1, damageDie: 10, damageType: 'slashing', rangeFt: 0, reachFt: 10,
    traits: ['reach', 'trip'], priceCp: 200, bulkUnits: 20, level: 0,
  },
  rapier: {
    id: 'rapier', name: 'Rapier', de: 'Rapier', kind: 'weapon', category: 'martial', group: 'sword',
    hands: 1, damageDice: 1, damageDie: 6, damageType: 'piercing', rangeFt: 0, reachFt: 5,
    traits: ['deadly-d8', 'disarm', 'finesse'], deadlyDie: 8, priceCp: 200, bulkUnits: 10, level: 0,
  },
  shortsword: {
    id: 'shortsword', name: 'Shortsword', de: 'Kurzschwert', kind: 'weapon', category: 'martial', group: 'sword',
    hands: 1, damageDice: 1, damageDie: 6, damageType: 'piercing', rangeFt: 0, reachFt: 5,
    traits: ['agile', 'finesse', 'versatile-s'], priceCp: 90, bulkUnits: 1, level: 0,
  },
  dagger: {
    id: 'dagger', name: 'Dagger', de: 'Dolch', kind: 'weapon', category: 'simple', group: 'knife',
    hands: 1, damageDice: 1, damageDie: 4, damageType: 'piercing', rangeFt: 10, reachFt: 5,
    traits: ['agile', 'finesse', 'thrown-10', 'versatile-s'], priceCp: 20, bulkUnits: 1, level: 0,
  },
  warhammer: {
    id: 'warhammer', name: 'Warhammer', de: 'Kriegshammer', kind: 'weapon', category: 'martial', group: 'hammer',
    hands: 1, damageDice: 1, damageDie: 8, damageType: 'bludgeoning', rangeFt: 0, reachFt: 5,
    traits: ['shove'], priceCp: 100, bulkUnits: 10, level: 0,
  },
  mace: {
    id: 'mace', name: 'Mace', de: 'Streitkolben', kind: 'weapon', category: 'simple', group: 'club',
    hands: 1, damageDice: 1, damageDie: 6, damageType: 'bludgeoning', rangeFt: 0, reachFt: 5,
    traits: ['shove'], priceCp: 100, bulkUnits: 10, level: 0,
  },
  staff: {
    id: 'staff', name: 'Staff', de: 'Kampfstab', kind: 'weapon', category: 'simple', group: 'club',
    hands: 1, damageDice: 1, damageDie: 4, damageType: 'bludgeoning', rangeFt: 0, reachFt: 5,
    traits: ['two-hand-d8'], priceCp: 0, bulkUnits: 10, level: 0,
  },
  pick: {
    id: 'pick', name: 'Pick', de: 'Kriegspicke', kind: 'weapon', category: 'martial', group: 'pick',
    hands: 1, damageDice: 1, damageDie: 6, damageType: 'piercing', rangeFt: 0, reachFt: 5,
    traits: ['fatal-d10'], fatalDie: 10, priceCp: 70, bulkUnits: 10, level: 0,
  },
  shortbow: {
    id: 'shortbow', name: 'Shortbow', de: 'Kurzbogen', kind: 'weapon', category: 'martial', group: 'bow',
    hands: 2, damageDice: 1, damageDie: 6, damageType: 'piercing', rangeFt: 60, reachFt: 0, ranged: true,
    traits: ['deadly-d10'], deadlyDie: 10, priceCp: 300, bulkUnits: 10, level: 0,
  },
  longbow: {
    id: 'longbow', name: 'Longbow', de: 'Langbogen', kind: 'weapon', category: 'martial', group: 'bow',
    hands: 2, damageDice: 1, damageDie: 8, damageType: 'piercing', rangeFt: 100, reachFt: 0, ranged: true,
    traits: ['deadly-d10', 'volley-30'], deadlyDie: 10, priceCp: 600, bulkUnits: 20, level: 0,
  },
  'dueling-pistol': {
    id: 'dueling-pistol', name: 'Dueling Pistol', de: 'Duellpistole', kind: 'weapon', category: 'martial', group: 'firearm',
    hands: 1, damageDice: 1, damageDie: 6, damageType: 'piercing', rangeFt: 60, reachFt: 0, ranged: true,
    traits: ['concussive', 'fatal-d10', 'reload-1'], fatalDie: 10, priceCp: 1200, bulkUnits: 1, level: 0,
  },
  'katana': {
    id: 'katana', name: 'Katana', de: 'Katana', kind: 'weapon', category: 'martial', group: 'sword',
    hands: 1, damageDice: 1, damageDie: 6, damageType: 'slashing', rangeFt: 0, reachFt: 5,
    traits: ['deadly-d8', 'two-hand-d10', 'versatile-p'], deadlyDie: 8, priceCp: 200, bulkUnits: 10, level: 0,
  },
  fist: {
    id: 'fist', name: 'Fist (Unarmed)', de: 'Faust', kind: 'weapon', category: 'unarmed', group: 'brawling',
    hands: 0, damageDice: 1, damageDie: 4, damageType: 'bludgeoning', rangeFt: 0, reachFt: 5,
    traits: ['agile', 'finesse', 'nonlethal', 'unarmed'], priceCp: 0, bulkUnits: 0, level: 0,
  },
});

export const ARMORS = Object.freeze({
  'explorers-clothing': {
    id: 'explorers-clothing', name: "Explorer's Clothing", de: 'Abenteurerkleidung', kind: 'armor', category: 'unarmored',
    acBonus: 0, dexCap: 5, checkPenalty: 0, speedPenaltyFt: 0, strThreshold: 0, priceCp: 10, bulkUnits: 1, level: 0,
  },
  'leather-armor': {
    id: 'leather-armor', name: 'Leather Armor', de: 'Lederrüstung', kind: 'armor', category: 'light',
    acBonus: 1, dexCap: 4, checkPenalty: -1, speedPenaltyFt: 0, strThreshold: 0, priceCp: 200, bulkUnits: 10, level: 0,
  },
  'studded-leather': {
    id: 'studded-leather', name: 'Studded Leather', de: 'Nietenleder', kind: 'armor', category: 'light',
    acBonus: 2, dexCap: 3, checkPenalty: -1, speedPenaltyFt: 0, strThreshold: 1, priceCp: 300, bulkUnits: 10, level: 0,
  },
  'chain-shirt': {
    id: 'chain-shirt', name: 'Chain Shirt', de: 'Kettenhemd', kind: 'armor', category: 'light',
    acBonus: 2, dexCap: 3, checkPenalty: -1, speedPenaltyFt: 0, strThreshold: 1, traits: ['flexible', 'noisy'], priceCp: 500, bulkUnits: 10, level: 0,
  },
  'scale-mail': {
    id: 'scale-mail', name: 'Scale Mail', de: 'Schuppenpanzer', kind: 'armor', category: 'medium',
    acBonus: 3, dexCap: 2, checkPenalty: -2, speedPenaltyFt: -5, strThreshold: 2, priceCp: 400, bulkUnits: 20, level: 0,
  },
  breastplate: {
    id: 'breastplate', name: 'Breastplate', de: 'Brustplatte', kind: 'armor', category: 'medium',
    acBonus: 4, dexCap: 1, checkPenalty: -2, speedPenaltyFt: -5, strThreshold: 3, priceCp: 800, bulkUnits: 20, level: 0,
  },
  'half-plate': {
    id: 'half-plate', name: 'Half Plate', de: 'Halbplatte', kind: 'armor', category: 'heavy',
    acBonus: 5, dexCap: 1, checkPenalty: -3, speedPenaltyFt: -10, strThreshold: 3, priceCp: 1800, bulkUnits: 30, level: 1,
  },
  'full-plate': {
    id: 'full-plate', name: 'Full Plate', de: 'Vollplatte', kind: 'armor', category: 'heavy',
    acBonus: 6, dexCap: 0, checkPenalty: -3, speedPenaltyFt: -10, strThreshold: 4, traits: ['bulwark'], priceCp: 3000, bulkUnits: 40, level: 2,
  },
});

export const SHIELDS = Object.freeze({
  buckler: { id: 'buckler', name: 'Buckler', de: 'Faustschild', kind: 'shield', acBonus: 1, hardness: 3, maxHp: 6, bt: 3, speedPenaltyFt: 0, priceCp: 100, bulkUnits: 1, level: 0 },
  'wooden-shield': { id: 'wooden-shield', name: 'Wooden Shield', de: 'Holzschild', kind: 'shield', acBonus: 2, hardness: 3, maxHp: 12, bt: 6, speedPenaltyFt: 0, priceCp: 100, bulkUnits: 10, level: 0 },
  'steel-shield': { id: 'steel-shield', name: 'Steel Shield', de: 'Stahlschild', kind: 'shield', acBonus: 2, hardness: 5, maxHp: 20, bt: 10, speedPenaltyFt: 0, priceCp: 200, bulkUnits: 10, level: 0 },
  'tower-shield': { id: 'tower-shield', name: 'Tower Shield', de: 'Turmschild', kind: 'shield', acBonus: 2, takeCoverAcBonus: 4, hardness: 5, maxHp: 20, bt: 10, speedPenaltyFt: -5, priceCp: 1000, bulkUnits: 40, level: 0 },
});

export const RUNES = Object.freeze({
  'weapon-potency-1': { id: 'weapon-potency-1', name: '+1 Weapon Potency Rune', kind: 'rune', target: 'weapon', potency: 1, level: 2, priceCp: 3500, bulkUnits: 0 },
  'weapon-potency-2': { id: 'weapon-potency-2', name: '+2 Weapon Potency Rune', kind: 'rune', target: 'weapon', potency: 2, level: 10, priceCp: 93500, bulkUnits: 0 },
  'weapon-potency-3': { id: 'weapon-potency-3', name: '+3 Weapon Potency Rune', kind: 'rune', target: 'weapon', potency: 3, level: 16, priceCp: 893500, bulkUnits: 0 },
  'striking':         { id: 'striking', name: 'Striking Rune (+1 Die)', kind: 'rune', target: 'weapon', striking: 1, level: 4, priceCp: 6500, bulkUnits: 0 },
  'greater-striking': { id: 'greater-striking', name: 'Greater Striking Rune (+2 Dice)', kind: 'rune', target: 'weapon', striking: 2, level: 12, priceCp: 106500, bulkUnits: 0 },
  'armor-potency-1':  { id: 'armor-potency-1', name: '+1 Armor Potency Rune', kind: 'rune', target: 'armor', potency: 1, level: 5, priceCp: 16000, bulkUnits: 0 },
  'resilient':        { id: 'resilient', name: 'Resilient Rune (+1 Saves)', kind: 'rune', target: 'armor', resilient: 1, level: 8, priceCp: 34000, bulkUnits: 0 },
  'flaming':          { id: 'flaming', name: 'Flaming Property Rune (+1d6 Fire)', kind: 'rune', target: 'weapon', property: true, bonusDamage: '1d6', bonusType: 'fire', level: 8, priceCp: 50000, bulkUnits: 0 },
  'frost':            { id: 'frost', name: 'Frost Property Rune (+1d6 Cold)', kind: 'rune', target: 'weapon', property: true, bonusDamage: '1d6', bonusType: 'cold', level: 8, priceCp: 50000, bulkUnits: 0 },
  'shock':            { id: 'shock', name: 'Shock Property Rune (+1d6 Electricity)', kind: 'rune', target: 'weapon', property: true, bonusDamage: '1d6', bonusType: 'electricity', level: 8, priceCp: 50000, bulkUnits: 0 },
  'returning':        { id: 'returning', name: 'Returning Property Rune', kind: 'rune', target: 'weapon', property: true, level: 3, priceCp: 5500, bulkUnits: 0 },
});

export const GEAR_AND_CONSUMABLES = Object.freeze({
  backpack: { id: 'backpack', name: 'Backpack', de: 'Rucksack', kind: 'container', bulkReductionUnits: 20, priceCp: 10, bulkUnits: 0, level: 0, summary: 'Ignoriert die ersten 2 Bulk verstauter Gegenstände.' },
  'spacious-pouch-1': { id: 'spacious-pouch-1', name: 'Spacious Pouch (Type I)', de: 'Geräumiger Beutel I', kind: 'container', bulkReductionUnits: 250, invested: false, priceCp: 7500, bulkUnits: 10, level: 4, summary: 'Remaster Bag of Holding: Fasst 25 Bulk bei nur 1 Bulk Eigengewicht!' },
  'healers-toolkit': { id: 'healers-toolkit', name: "Healer's Toolkit", de: 'Heilerwerkzeug', kind: 'gear', priceCp: 500, bulkUnits: 10, level: 0, summary: 'Benötigt für Treat Wounds & Battle Medicine.' },
  'thieves-toolkit': { id: 'thieves-toolkit', name: "Thieves' Toolkit", de: 'Diebeswerkzeug', kind: 'gear', priceCp: 300, bulkUnits: 1, level: 0, summary: 'Benötigt für Pick a Lock & Disable a Device.' },
  'repair-toolkit': { id: 'repair-toolkit', name: 'Repair Toolkit', de: 'Reparaturwerkzeug', kind: 'gear', priceCp: 200, bulkUnits: 10, level: 0, summary: 'Benötigt zum Reparieren beschädigter Schilde/Rüstungen.' },
  'torch': { id: 'torch', name: 'Torch', de: 'Fackel', kind: 'gear', priceCp: 1, bulkUnits: 1, level: 0, summary: '20 ft Bright Light + 20 ft Dim Light für 1 Stunde.' },
  'rope-50ft': { id: 'rope-50ft', name: 'Rope (50 ft)', de: 'Seil (50 ft)', kind: 'gear', priceCp: 50, bulkUnits: 1, level: 0, summary: '50 ft stabiles Abenteurerseil.' },
  'minor-healing-potion': { id: 'minor-healing-potion', name: 'Healing Potion (Minor)', de: 'Kleiner Heiltrank', kind: 'consumable', healFormula: '1d8', priceCp: 400, bulkUnits: 1, level: 1, summary: '1 Aktion trinken: Heilt sofort 1d8 HP.' },
  'lesser-healing-potion': { id: 'lesser-healing-potion', name: 'Healing Potion (Lesser)', de: 'Mittlerer Heiltrank', kind: 'consumable', healFormula: '2d8+5', priceCp: 1200, bulkUnits: 1, level: 3, summary: '1 Aktion trinken: Heilt sofort 2d8+5 HP.' },
  'moderate-healing-potion': { id: 'moderate-healing-potion', name: 'Healing Potion (Moderate)', de: 'Starker Heiltrank', kind: 'consumable', healFormula: '3d8+10', priceCp: 5000, bulkUnits: 1, level: 6, summary: '1 Aktion trinken: Heilt sofort 3d8+10 HP.' },
  'lesser-alchemists-fire': { id: 'lesser-alchemists-fire', name: "Alchemist's Fire (Lesser)", de: 'Alchemistenfeuer', kind: 'consumable', damageFormula: '1d8', damageType: 'fire', splash: 1, persistent: 1, priceCp: 300, bulkUnits: 1, level: 1, summary: '1d8 Feuer + 1 Persistent Fire + 1 Fire Splash!' },
  'scroll-heal-1': { id: 'scroll-heal-1', name: 'Scroll of Heal (Rank 1)', de: 'Schriftrolle: Heal', kind: 'consumable', spellId: 'heal', spellRank: 1, priceCp: 400, bulkUnits: 1, level: 1, summary: 'Einmalige Schriftrolle für Heal (Rank 1).' },
  'scroll-fireball-3': { id: 'scroll-fireball-3', name: 'Scroll of Fireball (Rank 3)', de: 'Schriftrolle: Fireball', kind: 'consumable', spellId: 'fireball', spellRank: 3, priceCp: 3000, bulkUnits: 1, level: 5, summary: 'Einmalige Schriftrolle für Fireball (Rank 3).' },
  'trade-silk-bolt': { id: 'trade-silk-bolt', name: 'Bolt of Fine Silk (Trade Good)', de: 'Ballen edler Seide', kind: 'trade_good', tradeGood: true, priceCp: 1000, bulkUnits: 10, level: 1, summary: 'Handelsgut: Wird zu 100% Basiswert gehandelt!' },
  'trade-mithral-ore': { id: 'trade-mithral-ore', name: 'Dawneagle Ore Ingot (Trade Good)', de: 'Dawnsilver-Erzbarren', kind: 'trade_good', tradeGood: true, priceCp: 5000, bulkUnits: 10, level: 4, summary: 'Seltenes Handelsgut für Arbitrage zwischen Siedlungen (100% Wert).' },
  'trade-ruby-gem': { id: 'trade-ruby-gem', name: 'Cut Crimson Ruby (Trade Good)', de: 'Geschliffener Rubin', kind: 'trade_good', tradeGood: true, priceCp: 2500, bulkUnits: 0, level: 2, summary: 'Edelstein ohne Bulk — ideal als Wertspeicher (100% Verkaufswert).' },
});

export const ALL_ITEMS = Object.freeze({
  ...WEAPONS,
  ...ARMORS,
  ...SHIELDS,
  ...RUNES,
  ...GEAR_AND_CONSUMABLES,
});

export function getItemById(id) {
  return ALL_ITEMS[id] || null;
}

/** Exact PF2e Bulk & Encumbrance Calculator (10 Light = 1 Bulk; 1000 coins = 1 Bulk) */
export function calculateBulk(inventory = [], coins = { cp: 0, sp: 0, gp: 0, pp: 0 }, strMod = 0) {
  let rawUnits = 0;
  let containerReduction = 0;

  for (const entry of inventory) {
    const def = getItemById(entry.itemId || entry.id);
    if (!def) continue;
    const qty = Math.max(1, Math.floor(Number(entry.qty) || 1));
    rawUnits += (def.bulkUnits || 0) * qty;
    if (def.bulkReductionUnits && entry.equipped !== false) {
      containerReduction = Math.max(containerReduction, def.bulkReductionUnits);
    }
  }

  const totalCoins = (coins.cp || 0) + (coins.sp || 0) + (coins.gp || 0) + (coins.pp || 0);
  const coinBulkUnits = Math.floor(totalCoins / COINS_PER_BULK) * BULK_UNITS_PER_BULK;

  const effectiveUnits = Math.max(0, rawUnits - containerReduction) + coinBulkUnits;
  const totalBulk = Math.floor(effectiveUnits / BULK_UNITS_PER_BULK);
  const lightRemainder = effectiveUnits % BULK_UNITS_PER_BULK;

  const encumberedLimit = 5 + strMod;
  const maxLimit = 10 + strMod;

  return {
    effectiveUnits,
    totalBulk,
    lightRemainder,
    display: lightRemainder > 0 ? `${totalBulk}B ${lightRemainder}L` : `${totalBulk}B`,
    encumberedLimit,
    maxLimit,
    isEncumbered: totalBulk > encumberedLimit,
    isOverloaded: totalBulk > maxLimit,
    coinBulk: Math.floor(totalCoins / COINS_PER_BULK),
  };
}

/** Validates PF2e Rune Etching: property runes <= potency rune value */
export function validateRuneEtching(potency = 0, propertyRunes = []) {
  const p = Math.max(0, Math.min(3, Math.floor(Number(potency) || 0)));
  const props = Array.isArray(propertyRunes) ? propertyRunes : [];
  if (props.length > p) {
    return { ok: false, reason: `Maximal ${p} Property-Runen erlaubt bei Potency +${p} (aktuell ${props.length}).` };
  }
  return { ok: true, reason: null };
}

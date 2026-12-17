import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validateCharacter,
  filterLegalOptions,
  sanitizeCharacterAfterSwitch,
  runRuleCoachTortureSuite,
} from '../shared/pf2e/validator.js';
import { computeCharacterStats, ICONIC_PRESETS, exportCharacterJson, importCharacterJson } from '../shared/pf2e/character-engine.js';
import { CLASSES } from '../shared/pf2e/classes.js';
import { ANCESTRIES, isHeritageValidForAncestry } from '../shared/pf2e/ancestries.js';

test('All 23 PF2e Classes & 16 Ancestries are registered cleanly', () => {
  assert.equal(Object.keys(CLASSES).length, 23);
  assert.equal(Object.keys(ANCESTRIES).length, 16);
  // Strict Heritage Isolation (Hobgoblin MUST NOT pass Goblin heritage!)
  assert.equal(isHeritageValidForAncestry('charhide-goblin', 'goblin'), true);
  assert.equal(isHeritageValidForAncestry('charhide-goblin', 'hobgoblin'), false);
  // Versatile heritage works for ANY ancestry
  assert.equal(isHeritageValidForAncestry('nephilim', 'hobgoblin'), true);
});

test('Strict Rule Coach 12-Case Torture Suite: 12/12 PASS (Zero Overlaps Allowed!)', () => {
  const suite = runRuleCoachTortureSuite();
  assert.equal(suite.failed, 0, JSON.stringify(suite.results.filter((r) => !r.passed), null, 2));
  assert.equal(suite.passed, suite.total);
  // Verify English Rule Coach messages are populated on both .message and .messageDe
  const badReport = validateCharacter({ ...ICONIC_PRESETS.bram_fighter, spells: ['fireball'] });
  assert.equal(badReport.valid, false);
  assert.equal(badReport.errors[0].message, badReport.errors[0].messageDe);
  assert.match(badReport.errors[0].message, /spellcasting/i);
});

test('All 6 Pre-Built PF2e Characters pass strict Rule Coach validation with 0 errors', () => {
  const expectedNames = {
    bram_fighter: 'Bram Ironhand',
    aelia_wizard: 'Aelia Starweaver',
    thorin_cleric: 'Thorin Stoneguard',
    vexa_rogue: 'Vexa Whisperstep',
    korrak_ranger: 'Korrak Pinebow',
    grok_barbarian: 'Grok Stormcleaver',
  };
  for (const [key, preset] of Object.entries(ICONIC_PRESETS)) {
    assert.equal(preset.name, expectedNames[key]);
    const report = validateCharacter(preset, { enforceStartingBudget: true });
    assert.equal(report.valid, true, `Preset ${key} failed: ${JSON.stringify(report.errors)}`);
    const stats = computeCharacterStats(preset);
    assert.ok(stats.maxHp >= 12, `${key} maxHp`);
    assert.ok(stats.ac >= 15, `${key} ac`);
  }
  // Golden Fighter Bram Check: Human (8) + Fighter (10) + CON (+2) + Toughness (+1) = 21 HP, Expert +9 Strike!
  const bramStats = computeCharacterStats(ICONIC_PRESETS.bram_fighter);
  assert.equal(bramStats.maxHp, 21);
  assert.equal(bramStats.strikes[0].attackBonus, 9);
  // Golden Elf Wizard Aelia Check: Elf (6) + Wizard (6) + CON (+1: -1 flaw +2 boosts) = 13 HP!
  const aeliaStats = computeCharacterStats(ICONIC_PRESETS.aelia_wizard);
  assert.equal(aeliaStats.maxHp, 13);
});

test('Proactive Filter Engine blocks cross-class feats & wrong-tradition spells', () => {
  const fighter = structuredClone(ICONIC_PRESETS.bram_fighter);
  const featFilter = filterLegalOptions(fighter, 'feat');
  assert.equal(featFilter.legal.some((f) => f.id === 'twin-feint'), false);
  assert.equal(featFilter.locked.some((l) => l.item.id === 'twin-feint'), true);

  const spellFilter = filterLegalOptions(fighter, 'spell');
  assert.equal(spellFilter.legal.length, 0);

  // Switching Wizard -> Fighter auto-sanitizes all Wizard spells cleanly!
  const switched = sanitizeCharacterAfterSwitch({ ...ICONIC_PRESETS.aelia_wizard, classId: 'fighter', subclassId: 'weapon-master' });
  assert.equal(switched.spells.length, 0);
  assert.equal(validateCharacter(switched).valid, true);
});

test('Switching Ancestry Human -> Halfling -> Dwarf via sanitizeCharacterAfterSwitch stays 100% valid (0 errors)', () => {
  // Start with Human Fighter (2 free ancestry boosts)
  let hero = structuredClone(ICONIC_PRESETS.bram_fighter);
  assert.equal(validateCharacter(hero).valid, true);

  // Switch Human (2 free) -> Halfling (dex, wis, 1 free)
  hero = sanitizeCharacterAfterSwitch({ ...hero, ancestryId: 'halfling' });
  const halflingReport = validateCharacter(hero);
  assert.equal(halflingReport.valid, true, `Halfling switch failed: ${JSON.stringify(halflingReport.errors)}`);
  assert.equal(halflingReport.errorCount, 0);
  assert.equal(hero.boosts.ancestryFree.length, 1);

  // Switch Halfling -> Dwarf (con, wis, 1 free)
  hero = sanitizeCharacterAfterSwitch({ ...hero, ancestryId: 'dwarf' });
  const dwarfReport = validateCharacter(hero);
  assert.equal(dwarfReport.valid, true, `Dwarf switch failed: ${JSON.stringify(dwarfReport.errors)}`);
  assert.equal(dwarfReport.errorCount, 0);
  assert.equal(hero.boosts.ancestryFree.length, 1);
  assert.equal(hero.boosts.ancestryFree.includes('con'), false);
  assert.equal(hero.boosts.ancestryFree.includes('wis'), false);

  // Switch Elf Wizard (ancestryFree: ['wis']) -> Dwarf (fixed con & wis) -> Human (2 free boosts)
  let wizard = sanitizeCharacterAfterSwitch({ ...ICONIC_PRESETS.aelia_wizard, ancestryId: 'dwarf' });
  assert.equal(validateCharacter(wizard).valid, true, `Elf->Dwarf failed: ${JSON.stringify(validateCharacter(wizard).errors)}`);
  assert.equal(wizard.boosts.ancestryFree.length, 1);

  wizard = sanitizeCharacterAfterSwitch({ ...wizard, ancestryId: 'human', backgroundId: 'warrior' });
  const humanReport = validateCharacter(wizard);
  assert.equal(humanReport.valid, true, `Dwarf->Human+Warrior failed: ${JSON.stringify(humanReport.errors)}`);
  assert.equal(wizard.boosts.ancestryFree.length, 2);
  assert.equal(new Set(wizard.boosts.background).size, 2);
  assert.equal(new Set(wizard.boosts.free1).size, 4);
});

test('VTTMMORPG PF2e ORC JSON Export / Import Round-Trip preserves character integrity', () => {
  const exported = exportCharacterJson(ICONIC_PRESETS.aelia_wizard);
  assert.equal(exported.schema, 'vttmmorpg-pf2e-orc-v1');
  const imported = importCharacterJson(exported);
  assert.equal(imported.name, ICONIC_PRESETS.aelia_wizard.name);
  assert.equal(validateCharacter(imported).valid, true);
});

/**
 * VTTMMORPG // Pathfinder 2E (Remaster) Strict Rule Coach & Conflict Filter Engine
 * Guarantees ZERO class/ancestry/heritage/tradition/feat/boost overlaps.
 * Runs identically in the Browser Character Creator AND as an authoritative Gate on the Server!
 */

import { ATTRIBUTES, PROFICIENCY as P, STARTING_WEALTH_L1_CP } from './constants.js';
import { ANCESTRIES, isHeritageValidForAncestry, getHeritageById, getLegalHeritagesForAncestry } from './ancestries.js';
import { BACKGROUNDS } from './backgrounds.js';
import { CLASSES, getAllowedKeyAttributes, getSubclassById, getEffectiveSpellTradition, getClassSpellSlots } from './classes.js';
import { FEATS, evaluatePrerequisite, getDedicationLockStatus } from './feats.js';
import { SKILL_IDS } from './skills.js';
import { SPELLS } from './spells.js';
import { getItemById, validateRuneEtching } from './equipment.js';

export const SEVERITY = Object.freeze({
  ERROR: 'error',
  WARNING: 'warning',
  TIP: 'tip',
});

/** Creates a normalized Rule Coach issue with both `message` and `messageDe` aliased to crisp English */
function createIssue(issue) {
  const msg = issue.message;
  return { ...issue, message: msg, messageDe: msg };
}

/** Applies one PF2e Remaster Attribute Boost (above +4 requires two boosts = partial boost) */
export function applySingleRemasterBoost(state, attr) {
  if (!ATTRIBUTES.includes(attr)) return;
  if (state[attr] < 4) {
    state[attr] += 1;
  } else if (!state.partial[attr]) {
    state.partial[attr] = true;
  } else {
    state[attr] += 1;
    state.partial[attr] = false;
  }
}

/**
 * Computes canonical PF2e Remaster Attribute Modifiers from ABC+D + Level 5/10/15/20 boosts,
 * while simultaneously auditing EVERY step for illegal duplicate boosts!
 */
export function computeAndAuditAttributes(char) {
  const issues = [];
  const state = {
    str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0,
    partial: { str: false, dex: false, con: false, int: false, wis: false, cha: false },
  };

  const anc = ANCESTRIES[char.ancestryId];
  const bg = BACKGROUNDS[char.backgroundId];
  const cls = CLASSES[char.classId];
  const level = Math.max(1, Math.min(20, Math.floor(Number(char.level) || 1)));
  const b = char.boosts || {};

  // Step A: Ancestry Boosts & Flaws (supports Remaster Alternate 2 Free Boosts!)
  if (anc) {
    if (char.useAlternateAncestryBoosts) {
      const picks = Array.isArray(b.ancestry) ? b.ancestry.filter((a) => ATTRIBUTES.includes(a)) : [];
      if (picks.length !== 2) {
        issues.push(createIssue({
          severity: SEVERITY.ERROR, code: 'ERR_ANCESTRY_ALT_BOOST_COUNT', path: 'boosts.ancestry',
          message: `Alternate Ancestry Boosts require exactly 2 distinct attributes (selected: ${picks.length}).`,
          ruleRef: 'Player Core · Alternate Ancestry Boosts',
          autoFixAction: { type: 'set', path: 'boosts.ancestry', value: ['str', 'con'] },
        }));
      }
      if (new Set(picks).size !== picks.length) {
        issues.push(createIssue({
          severity: SEVERITY.ERROR, code: 'ERR_DUPLICATE_STEP_BOOST', path: 'boosts.ancestry', tamperLikely: true,
          message: 'You cannot boost the same attribute twice during the Ancestry step.',
          ruleRef: 'Player Core · Attribute Boosts',
        }));
      }
      for (const a of new Set(picks)) applySingleRemasterBoost(state, a);
    } else {
      const fixedBoosts = anc.boosts.filter((x) => x !== 'free');
      const freeCount = anc.boosts.filter((x) => x === 'free').length;
      const flaws = anc.flaws || [];
      const freePicks = Array.isArray(b.ancestryFree) ? b.ancestryFree.filter((a) => ATTRIBUTES.includes(a)) : [];

      for (const fl of flaws) state[fl] -= 1;

      const stepSet = new Set(fixedBoosts);
      if (freePicks.length !== freeCount) {
        issues.push(createIssue({
          severity: SEVERITY.ERROR, code: 'ERR_ANCESTRY_FREE_COUNT', path: 'boosts.ancestryFree',
          message: `${anc.name} requires exactly ${freeCount} free Ancestry boost${freeCount === 1 ? '' : 's'} (selected: ${freePicks.length}).`,
          ruleRef: 'Player Core · Step A Ancestry',
        }));
      }
      for (const pick of freePicks) {
        if (stepSet.has(pick)) {
          issues.push(createIssue({
            severity: SEVERITY.ERROR, code: 'ERR_DUPLICATE_STEP_BOOST', path: 'boosts.ancestryFree', tamperLikely: true,
            message: `Ancestry boost overlap: ${pick.toUpperCase()} is already boosted by ${anc.name} — choose a different attribute.`,
            ruleRef: 'Player Core · Step A (No Duplicate Boosts)',
          }));
        }
        stepSet.add(pick);
      }
      for (const a of stepSet) applySingleRemasterBoost(state, a);
    }
  }

  // Step B: Background Boosts (1 restricted + 1 free, MUST be distinct!)
  if (bg) {
    const picks = Array.isArray(b.background) ? b.background.filter((a) => ATTRIBUTES.includes(a)) : [];
    if (picks.length !== 2) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_BG_BOOST_COUNT', path: 'boosts.background',
        message: `Background "${bg.name}" requires exactly 2 attribute boosts (1 from [${bg.boostOptions.map((x) => x.toUpperCase()).join('/')}] + 1 free).`,
        ruleRef: 'Player Core · Step B Background',
      }));
    } else {
      if (picks[0] === picks[1]) {
        issues.push(createIssue({
          severity: SEVERITY.ERROR, code: 'ERR_DUPLICATE_STEP_BOOST', path: 'boosts.background', tamperLikely: true,
          message: `Duplicate Background boost on ${picks[0].toUpperCase()} is not allowed under PF2e rules.`,
          ruleRef: 'Player Core · Step B Background',
        }));
      }
      if (!picks.some((p) => bg.boostOptions.includes(p))) {
        issues.push(createIssue({
          severity: SEVERITY.ERROR, code: 'ERR_BG_RESTRICTED_BOOST', path: 'boosts.background',
          message: `Background "${bg.name}" requires at least one boost in ${bg.boostOptions.map((x) => x.toUpperCase()).join(' or ')}.`,
          ruleRef: 'Player Core · Step B Background',
          autoFixAction: { type: 'set', path: 'boosts.background', value: [bg.boostOptions[0], picks[1] === bg.boostOptions[0] ? 'con' : (picks[1] || 'con')] },
        }));
      }
    }
    for (const a of new Set(picks)) applySingleRemasterBoost(state, a);
  }

  // Step C: Class Key Attribute Boost (MUST be allowed by class/subclass!)
  if (cls) {
    const allowedKeys = getAllowedKeyAttributes(char.classId, char.subclassId);
    const keyAttr = b.classKey || allowedKeys[0];
    if (!allowedKeys.includes(keyAttr)) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_ILLEGAL_KEY_ATTRIBUTE', path: 'boosts.classKey', tamperLikely: true,
        message: `Class "${cls.name}" only allows [${allowedKeys.map((x) => x.toUpperCase()).join('/')}] as its Key Attribute, not "${String(keyAttr).toUpperCase()}".`,
        ruleRef: 'Player Core · Step C Class Key Attribute',
        autoFixAction: { type: 'set', path: 'boosts.classKey', value: allowedKeys[0] },
      }));
    } else {
      applySingleRemasterBoost(state, keyAttr);
    }
  }

  // Step D: 4 Free Attribute Boosts at Level 1 (MUST be 4 distinct attributes!)
  const free1 = Array.isArray(b.free1) ? b.free1.filter((a) => ATTRIBUTES.includes(a)) : [];
  if (free1.length !== 4) {
    issues.push(createIssue({
      severity: SEVERITY.ERROR, code: 'ERR_STEP_D_COUNT', path: 'boosts.free1',
      message: `Step D requires exactly 4 free attribute boosts (currently: ${free1.length}).`,
      ruleRef: 'Player Core · Step D Four Free Boosts',
    }));
  }
  if (new Set(free1).size !== free1.length) {
    issues.push(createIssue({
      severity: SEVERITY.ERROR, code: 'ERR_DUPLICATE_STEP_BOOST', path: 'boosts.free1', tamperLikely: true,
      message: 'Step D cannot apply two boosts to the same attribute.',
      ruleRef: 'Player Core · Step D Four Free Boosts',
    }));
  }
  for (const a of new Set(free1)) applySingleRemasterBoost(state, a);

  // Level 5, 10, 15, 20 Boost Tiers (4 distinct boosts each!)
  for (const tier of [5, 10, 15, 20]) {
    if (level < tier) continue;
    const key = `level${tier}`;
    const picks = Array.isArray(b[key]) ? b[key].filter((a) => ATTRIBUTES.includes(a)) : [];
    if (picks.length !== 4) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: `ERR_LEVEL_${tier}_BOOST_COUNT`, path: `boosts.${key}`,
        message: `Level ${tier} milestone requires exactly 4 distinct attribute boosts (currently: ${picks.length}).`,
        ruleRef: `Player Core · Level ${tier} Attribute Boosts`,
      }));
    }
    if (new Set(picks).size !== picks.length) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_DUPLICATE_STEP_BOOST', path: `boosts.${key}`, tamperLikely: true,
        message: `Level ${tier} attribute boosts contain duplicate attributes.`,
        ruleRef: `Player Core · Level ${tier} Attribute Boosts`,
      }));
    }
    for (const a of new Set(picks)) applySingleRemasterBoost(state, a);
  }

  return {
    attributes: { str: state.str, dex: state.dex, con: state.con, int: state.int, wis: state.wis, cha: state.cha },
    partial: state.partial,
    issues,
  };
}

/** Resolves effective skill ranks & skill budget (with PF2e Duplicate Skill Conversion!) */
export function computeSkillBudgetAndRanks(char, intMod = 0) {
  const cls = CLASSES[char.classId];
  const bg = BACKGROUNDS[char.backgroundId];
  const her = getHeritageById(char.heritageId);
  const sub = getSubclassById(char.classId, char.subclassId);
  const level = Math.max(1, Math.min(20, Math.floor(Number(char.level) || 1)));

  const autoGranted = [];
  if (bg?.skill) autoGranted.push({ skill: bg.skill, source: `Background (${bg.name})` });
  if (cls?.initialSkills?.fixed) {
    for (const s of cls.initialSkills.fixed) autoGranted.push({ skill: s, source: `Class (${cls.name})` });
  }
  if (sub?.fixedSkill) autoGranted.push({ skill: sub.fixedSkill, source: `Subclass (${sub.name})` });

  const uniqueAuto = new Set();
  let duplicateBonusSlots = 0;
  for (const g of autoGranted) {
    if (uniqueAuto.has(g.skill)) duplicateBonusSlots += 1;
    else uniqueAuto.add(g.skill);
  }

  let choiceBonus = 0;
  if (cls?.initialSkills?.choice?.length) choiceBonus += 1;
  if (her?.grantsFreeSkill) choiceBonus += 1;

  const extraFromClassAndInt = Math.max(0, (cls?.initialSkills?.extra || 0) + intMod);
  const freeTrainedSlots = extraFromClassAndInt + choiceBonus + duplicateBonusSlots;

  const ranks = Object.fromEntries(SKILL_IDS.map((id) => [id, P.UNTRAINED]));
  for (const s of uniqueAuto) {
    if (ranks[s] !== undefined) ranks[s] = P.TRAINED;
  }

  const chosenTrained = Array.isArray(char.trainedSkills) ? char.trainedSkills : [];
  for (const s of chosenTrained) {
    if (ranks[s] !== undefined && ranks[s] < P.TRAINED) ranks[s] = P.TRAINED;
  }

  // Skill increases for Level > 1 (Standard: 3,5,7,9,11,13,15,17,19; Rogue/Investigator: every level 2..20)
  const expectedSkillIncreases = cls?.skillIncreaseEveryLevel
    ? Math.max(0, level - 1)
    : Math.floor((level - 1) / 2);

  const increases = Array.isArray(char.skillIncreases) ? char.skillIncreases : [];
  for (const inc of increases) {
    const skillId = typeof inc === 'string' ? inc : inc?.skill;
    if (ranks[skillId] !== undefined && ranks[skillId] < P.LEGENDARY) {
      ranks[skillId] += 1;
    }
  }

  return {
    ranks,
    uniqueAuto: [...uniqueAuto],
    duplicateBonusSlots,
    freeTrainedSlots,
    chosenTrained,
    expectedSkillIncreases,
    increases,
  };
}

/**
 * EXHAUSTIVE PF2e RULE COACH VALIDATOR
 * Returns { valid, errors, warnings, tips, issues, summary, derivedPreview }
 */
export function validateCharacter(char, options = {}) {
  const issues = [];
  if (!char || typeof char !== 'object') {
    const emptyErr = createIssue({
      severity: SEVERITY.ERROR,
      code: 'ERR_EMPTY',
      message: 'No character object provided.',
    });
    return { valid: false, errors: [emptyErr], warnings: [], tips: [], issues: [emptyErr] };
  }

  const level = Math.max(1, Math.min(20, Math.floor(Number(char.level) || 1)));

  // 1. Name
  if (!char.name || String(char.name).trim().length < 2) {
    issues.push(createIssue({
      severity: SEVERITY.ERROR, code: 'ERR_NAME_REQUIRED', path: 'name',
      message: 'Please enter a character name (at least 2 characters).',
      ruleRef: 'Character Identity',
    }));
  }

  // 2. Ancestry & Heritage (STRICT NON-OVERLAPPING CHECK!)
  const anc = ANCESTRIES[char.ancestryId];
  if (!anc) {
    issues.push(createIssue({
      severity: SEVERITY.ERROR, code: 'ERR_INVALID_ANCESTRY', path: 'ancestryId', tamperLikely: true,
      message: `Unknown ancestry "${char.ancestryId}".`,
      ruleRef: 'Player Core · Step A Ancestry',
    }));
  } else {
    if (!char.heritageId) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_HERITAGE_REQUIRED', path: 'heritageId',
        message: `Please choose a heritage for ${anc.name} (or a Versatile Heritage).`,
        ruleRef: 'Player Core · Step A Heritage',
        autoFixAction: { type: 'set', path: 'heritageId', value: getLegalHeritagesForAncestry(anc.id)[0]?.id },
      }));
    } else if (!isHeritageValidForAncestry(char.heritageId, anc.id)) {
      const h = getHeritageById(char.heritageId);
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_HERITAGE_ANCESTRY_MISMATCH', path: 'heritageId', tamperLikely: true,
        message: `Rule violation (overlap): Heritage "${h?.name || char.heritageId}" belongs to "${h?.ancestryId || 'another ancestry'}" and cannot be selected by "${anc.name}".`,
        ruleRef: 'Player Core · Ancestry Heritage Isolation',
        autoFixAction: { type: 'set', path: 'heritageId', value: getLegalHeritagesForAncestry(anc.id)[0]?.id },
      }));
    }
  }

  // 3. Background
  const bg = BACKGROUNDS[char.backgroundId];
  if (!bg) {
    issues.push(createIssue({
      severity: SEVERITY.ERROR, code: 'ERR_INVALID_BACKGROUND', path: 'backgroundId', tamperLikely: true,
      message: `Unknown background "${char.backgroundId}".`,
      ruleRef: 'Player Core · Step B Background',
    }));
  }

  // 4. Class & Subclass (STRICT CLASS BOUNDARY CHECK!)
  const cls = CLASSES[char.classId];
  if (!cls) {
    issues.push(createIssue({
      severity: SEVERITY.ERROR, code: 'ERR_INVALID_CLASS', path: 'classId', tamperLikely: true,
      message: `Unknown class "${char.classId}".`,
      ruleRef: 'Player Core · Step C Class',
    }));
  } else if (cls.subclasses?.required) {
    const sub = getSubclassById(cls.id, char.subclassId);
    if (!sub) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_SUBCLASS_REQUIRED_OR_MISMATCH', path: 'subclassId', tamperLikely: Boolean(char.subclassId),
        message: `Class "${cls.name}" requires a valid subclass (${cls.subclasses.label}); "${char.subclassId || 'none'}" does not belong to ${cls.name}.`,
        ruleRef: `Player Core · ${cls.name} Subclass`,
        autoFixAction: { type: 'set', path: 'subclassId', value: cls.subclasses.options[0].id },
      }));
    }
  } else if (char.subclassId && !getSubclassById(cls.id, char.subclassId)) {
    issues.push(createIssue({
      severity: SEVERITY.ERROR, code: 'ERR_SUBCLASS_MISMATCH', path: 'subclassId', tamperLikely: true,
      message: `Subclass "${char.subclassId}" does not belong to class "${cls.name}".`,
      ruleRef: `Player Core · ${cls.name} Subclass`,
      autoFixAction: { type: 'set', path: 'subclassId', value: cls.subclasses?.options?.[0]?.id || null },
    }));
  }

  // 5. Attributes ABC+D + Level Boosts
  const attrAudit = computeAndAuditAttributes(char);
  issues.push(...attrAudit.issues);
  const attributes = attrAudit.attributes;

  // 6. Skills Budget & Overlaps
  const skillState = computeSkillBudgetAndRanks(char, attributes.int);
  if (cls && bg) {
    const chosen = skillState.chosenTrained;
    const seenChosen = new Set();
    for (const s of chosen) {
      if (!SKILL_IDS.includes(s)) {
        issues.push(createIssue({
          severity: SEVERITY.ERROR, code: 'ERR_UNKNOWN_SKILL', path: 'trainedSkills', tamperLikely: true,
          message: `Unknown skill "${s}".`,
          ruleRef: 'Player Core · Skills',
        }));
      } else if (skillState.uniqueAuto.includes(s)) {
        issues.push(createIssue({
          severity: SEVERITY.ERROR, code: 'ERR_SKILL_ALREADY_GRANTED', path: 'trainedSkills',
          message: `Skill "${s}" is already Trained from your Class or Background — choose another skill (duplicate bonus slot was automatically applied).`,
          ruleRef: 'Player Core · Duplicate Trained Skill Substitution',
        }));
      } else if (seenChosen.has(s)) {
        issues.push(createIssue({
          severity: SEVERITY.ERROR, code: 'ERR_DUPLICATE_SKILL_PICK', path: 'trainedSkills', tamperLikely: true,
          message: `Skill "${s}" was selected more than once.`,
          ruleRef: 'Player Core · Skills',
        }));
      }
      seenChosen.add(s);
    }

    if (chosen.length > skillState.freeTrainedSlots) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_SKILL_BUDGET_EXCEEDED', path: 'trainedSkills', tamperLikely: true,
        message: `Too many Trained skills selected (${chosen.length} / max ${skillState.freeTrainedSlots}).`,
        ruleRef: 'Player Core · Initial Skills',
      }));
    } else if (chosen.length < skillState.freeTrainedSlots) {
      const remaining = skillState.freeTrainedSlots - chosen.length;
      issues.push(createIssue({
        severity: SEVERITY.WARNING, code: 'WARN_UNSPENT_SKILLS', path: 'trainedSkills',
        message: `You still have ${remaining} free Trained skill slot${remaining === 1 ? '' : 's'} remaining.`,
        ruleRef: 'Player Core · Initial Skills',
      }));
    }

    // Validate Skill Increase max rank by level (Expert L3, Master L7, Legendary L15)
    const maxRankAllowed = level >= 15 ? P.LEGENDARY : level >= 7 ? P.MASTER : level >= 3 ? P.EXPERT : P.TRAINED;
    for (const [skillId, r] of Object.entries(skillState.ranks)) {
      if (r > maxRankAllowed) {
        issues.push(createIssue({
          severity: SEVERITY.ERROR, code: 'ERR_SKILL_RANK_EXCEEDS_LEVEL', path: 'skillIncreases', tamperLikely: true,
          message: `Skill "${skillId}" exceeds the maximum proficiency rank allowed at Level ${level}.`,
          ruleRef: 'Player Core · Skill Increases (E@3, M@7, L@15)',
        }));
      }
    }
  }

  // 7. Feats — STRICT CLASS, ANCESTRY, PREREQUISITE AST & 2-FEAT DEDICATION LOCK!
  const chosenFeats = Array.isArray(char.feats) ? char.feats : [];
  const seenFeats = new Set();
  const priorFeats = [];

  for (let idx = 0; idx < chosenFeats.length; idx++) {
    const featId = chosenFeats[idx];
    const feat = FEATS[featId];
    if (!feat) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_UNKNOWN_FEAT', path: `feats[${idx}]`, tamperLikely: true,
        message: `Unknown feat "${featId}".`,
        ruleRef: 'Player Core · Feats',
      }));
      continue;
    }
    if (seenFeats.has(featId)) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_DUPLICATE_FEAT', path: `feats[${idx}]`, tamperLikely: true,
        message: `Feat "${feat.name}" cannot be taken more than once.`,
        ruleRef: 'Player Core · Feat Uniqueness',
        autoFixAction: { type: 'removeFeat', featId },
      }));
      continue;
    }
    seenFeats.add(featId);

    if (feat.level > level) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_FEAT_LEVEL_TOO_HIGH', path: `feats[${idx}]`, tamperLikely: true,
        message: `Feat "${feat.name}" requires Level ${feat.level} (character is Level ${level}).`,
        ruleRef: 'Player Core · Feat Level Requirement',
        autoFixAction: { type: 'removeFeat', featId },
      }));
    }

    const prereqRes = evaluatePrerequisite(feat.prerequisites, {
      level,
      ancestryId: char.ancestryId,
      heritageId: char.heritageId,
      classId: char.classId,
      subclassId: char.subclassId,
      attributes,
      skills: skillState.ranks,
      feats: chosenFeats,
      priorFeats,
    });

    if (!prereqRes.ok) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_FEAT_PREREQUISITE_FAILED', path: `feats[${idx}]`, tamperLikely: true,
        message: `Illegal feat selection "${feat.name}": ${prereqRes.reasons.join(' ')}`,
        ruleRef: `Player Core · ${feat.category.toUpperCase()} Feat Prerequisites`,
        autoFixAction: { type: 'removeFeat', featId },
      }));
    }
    priorFeats.push(featId);
  }

  // 8. Spells — STRICT TRADITION LOCK & MAX RANK!
  const tradition = getEffectiveSpellTradition(char.classId, char.subclassId);
  const chosenSpells = Array.isArray(char.spells) ? char.spells : [];
  const slotsAtLevel = getClassSpellSlots(char.classId, level);
  const maxSpellRank = slotsAtLevel.length;

  for (let i = 0; i < chosenSpells.length; i++) {
    const spId = chosenSpells[i];
    const sp = SPELLS[spId];
    if (!sp) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_UNKNOWN_SPELL', path: `spells[${i}]`, tamperLikely: true,
        message: `Unknown spell "${spId}".`,
        ruleRef: 'Player Core · Spells',
      }));
      continue;
    }
    if (!tradition && !chosenFeats.includes('wizard-dedication')) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_NON_CASTER_SPELL', path: `spells[${i}]`, tamperLikely: true,
        message: `Class "${cls?.name || char.classId}" does not grant spellcasting and cannot select "${sp.name}".`,
        ruleRef: 'Player Core · Spellcasting Tradition Lock',
        autoFixAction: { type: 'removeSpell', spellId: spId },
      }));
      continue;
    }
    if (sp.classOnly && sp.classOnly !== char.classId) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_CLASS_EXCLUSIVE_SPELL', path: `spells[${i}]`, tamperLikely: true,
        message: `Spell "${sp.name}" is exclusive to the "${sp.classOnly}" class (not "${char.classId}").`,
        ruleRef: 'Player Core · Focus & Composition Spells',
        autoFixAction: { type: 'removeSpell', spellId: spId },
      }));
    }
    const allowedTraditions = new Set();
    if (tradition) allowedTraditions.add(tradition);
    if (chosenFeats.includes('wizard-dedication')) allowedTraditions.add('arcane');

    if (!sp.traditions.some((t) => allowedTraditions.has(t))) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_SPELL_TRADITION_MISMATCH', path: `spells[${i}]`, tamperLikely: true,
        message: `Tradition mismatch: "${sp.name}" (${sp.traditions.join('/')}) is not in your allowed spell tradition (${[...allowedTraditions].join('/') || 'none'}).`,
        ruleRef: 'Player Core · Spell Traditions',
        autoFixAction: { type: 'removeSpell', spellId: spId },
      }));
    }
    if (!sp.focus && sp.rank > maxSpellRank) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_SPELL_RANK_TOO_HIGH', path: `spells[${i}]`, tamperLikely: true,
        message: `Spell "${sp.name}" (Rank ${sp.rank}) exceeds your maximum spell rank (${maxSpellRank}) at Level ${level}.`,
        ruleRef: 'Player Core · Spell Rank Progression',
        autoFixAction: { type: 'removeSpell', spellId: spId },
      }));
    }
  }

  // 9. Equipment, Starting Wealth (15 gp at creation) & Rune Validation
  const inv = Array.isArray(char.inventory) ? char.inventory : [];
  let totalItemCostCp = 0;
  for (const item of inv) {
    const def = getItemById(item.itemId || item.id);
    if (!def) {
      issues.push(createIssue({
        severity: SEVERITY.ERROR, code: 'ERR_UNKNOWN_ITEM', path: 'inventory', tamperLikely: true,
        message: `Unknown item "${item.itemId || item.id}".`,
        ruleRef: 'Player Core · Equipment',
      }));
      continue;
    }
    const qty = Math.max(1, Math.floor(Number(item.qty) || 1));
    totalItemCostCp += (def.priceCp || 0) * qty;
    if (item.potency || (item.propertyRunes && item.propertyRunes.length)) {
      const runeCheck = validateRuneEtching(item.potency || 0, item.propertyRunes || []);
      if (!runeCheck.ok) {
        issues.push(createIssue({
          severity: SEVERITY.ERROR, code: 'ERR_ILLEGAL_RUNE_ETCHING', path: 'inventory', tamperLikely: true,
          message: `${def.name}: ${runeCheck.reason}`,
          ruleRef: 'GM Core · Property Rune Limit',
        }));
      }
    }
  }

  if (options.enforceStartingBudget && level === 1 && totalItemCostCp > STARTING_WEALTH_L1_CP) {
    issues.push(createIssue({
      severity: SEVERITY.ERROR, code: 'ERR_STARTING_BUDGET_EXCEEDED', path: 'inventory',
      message: `Starting wealth exceeded: ${(totalItemCostCp / 100).toFixed(2)} gp > 15.00 gp starting budget.`,
      ruleRef: 'Player Core · Starting Wealth (15 gp)',
    }));
  }

  // 10. Helpful Rule Coach Tips (Build optimization without breaking rules!)
  if (cls) {
    const keyAttr = char.boosts?.classKey || cls.keyAttributes[0];
    if (attributes[keyAttr] < 4 && level === 1) {
      issues.push(createIssue({
        severity: SEVERITY.TIP, code: 'TIP_MAX_KEY_ATTRIBUTE', path: 'boosts',
        message: `Rule Coach Tip: Your Key Attribute ${keyAttr.toUpperCase()} is +${attributes[keyAttr]}. Starting at +4 is recommended in PF2e for optimal attack rolls and class/spell DCs.`,
        ruleRef: 'PF2e Build Coach',
      }));
    }
    if (attributes.con < 1) {
      issues.push(createIssue({
        severity: SEVERITY.TIP, code: 'TIP_LOW_CON', path: 'boosts',
        message: `Rule Coach Tip: With CON ${attributes.con}, your character has low Hit Points and weaker Fortitude saves.`,
        ruleRef: 'PF2e Build Coach',
      }));
    }
  }

  const errors = issues.filter((i) => i.severity === SEVERITY.ERROR);
  const warnings = issues.filter((i) => i.severity === SEVERITY.WARNING);
  const tips = issues.filter((i) => i.severity === SEVERITY.TIP);

  return {
    valid: errors.length === 0,
    errorCount: errors.length,
    warningCount: warnings.length,
    tipCount: tips.length,
    errors,
    warnings,
    tips,
    issues,
    attributes,
    skills: skillState,
    dedicationLock: getDedicationLockStatus(chosenFeats),
  };
}

/**
 * PROACTIVE FILTER ENGINE for the Character Creator UI:
 * Evaluates every candidate option (heritage, feat, spell, keyAttribute) and returns
 * { legal: [...], locked: [{ item, reasons }] } so the UI never lets illegal picks slip in!
 */
export function filterLegalOptions(char, slotType) {
  const audit = validateCharacter(char);
  const level = Math.max(1, Math.min(20, Math.floor(Number(char.level) || 1)));
  const legal = [];
  const locked = [];

  if (slotType === 'heritage') {
    const all = getLegalHeritagesForAncestry(char.ancestryId);
    return { legal: all, locked: [] };
  }

  if (slotType === 'feat' || slotType === 'ancestry-feat' || slotType === 'class-feat' || slotType === 'skill-feat' || slotType === 'general-feat' || slotType === 'archetype-feat') {
    const catFilter = slotType === 'feat' ? null : slotType.replace('-feat', '');
    const chosen = Array.isArray(char.feats) ? char.feats : [];
    const ctx = {
      level,
      ancestryId: char.ancestryId,
      heritageId: char.heritageId,
      classId: char.classId,
      subclassId: char.subclassId,
      attributes: audit.attributes,
      skills: audit.skills.ranks,
      feats: chosen,
      priorFeats: chosen,
    };

    for (const feat of Object.values(FEATS)) {
      if (catFilter && feat.category !== catFilter && !(catFilter === 'general' && feat.category === 'skill') && !(catFilter === 'class' && feat.category === 'archetype')) {
        continue;
      }
      const reasons = [];
      if (chosen.includes(feat.id)) reasons.push('Already selected.');
      if (feat.level > level) reasons.push(`Requires Level ${feat.level} (currently Level ${level}).`);
      const pr = evaluatePrerequisite(feat.prerequisites, ctx);
      if (!pr.ok) reasons.push(...pr.reasons);

      if (reasons.length === 0) legal.push(feat);
      else locked.push({ item: feat, reasons });
    }
    return { legal, locked };
  }

  if (slotType === 'spell') {
    const tradition = getEffectiveSpellTradition(char.classId, char.subclassId);
    const slots = getClassSpellSlots(char.classId, level);
    const maxRank = slots.length;
    const chosen = Array.isArray(char.spells) ? char.spells : [];

    for (const sp of Object.values(SPELLS)) {
      const reasons = [];
      if (chosen.includes(sp.id)) reasons.push('Already in spellbook/repertoire.');
      if (!tradition) reasons.push('Your class does not have spellcasting.');
      else if (!sp.traditions.includes(tradition)) reasons.push(`Wrong spell tradition (${sp.traditions.join('/')}; requires ${tradition}).`);
      if (sp.classOnly && sp.classOnly !== char.classId) reasons.push(`Exclusive to class "${sp.classOnly}".`);
      if (!sp.focus && sp.rank > maxRank) reasons.push(`Spell rank ${sp.rank} is not yet unlocked (max rank ${maxRank}).`);

      if (reasons.length === 0) legal.push(sp);
      else locked.push({ item: sp, reasons });
    }
    return { legal, locked };
  }

  return { legal, locked };
}

/** Auto-sanitizes incompatible picks & attribute boost slots when switching Ancestry, Background, Class, or Subclass */
export function sanitizeCharacterAfterSwitch(char) {
  const next = structuredClone(char);
  const anc = ANCESTRIES[next.ancestryId];
  const bg = BACKGROUNDS[next.backgroundId];
  const cls = CLASSES[next.classId];
  const level = Math.max(1, Math.min(20, Math.floor(Number(next.level) || 1)));

  if (!next.boosts || typeof next.boosts !== 'object') next.boosts = {};

  // 1. Ensure valid Heritage for current Ancestry
  if (anc && !isHeritageValidForAncestry(next.heritageId, anc.id)) {
    next.heritageId = getLegalHeritagesForAncestry(anc.id)[0]?.id || null;
  }

  // 2. Ensure valid Subclass & Key Attribute for current Class
  if (cls) {
    if (cls.subclasses?.required && !getSubclassById(cls.id, next.subclassId)) {
      next.subclassId = cls.subclasses.options[0]?.id || null;
    } else if (next.subclassId && !getSubclassById(cls.id, next.subclassId)) {
      next.subclassId = cls.subclasses?.options?.[0]?.id || null;
    }
    const allowedKeys = getAllowedKeyAttributes(cls.id, next.subclassId);
    if (!allowedKeys.includes(next.boosts.classKey)) {
      next.boosts.classKey = allowedKeys[0];
    }
  }

  // Preferred attribute order for legal auto-fills (class key attribute first, then con/dex/str/wis/int/cha)
  const preferredAttrs = [
    ...new Set([next.boosts.classKey, 'con', 'dex', 'str', 'wis', 'int', 'cha'].filter((a) => ATTRIBUTES.includes(a))),
  ];

  // 3. Reconcile Ancestry Boosts (prevents count mismatch & fixed-boost overlap errors!)
  if (anc) {
    if (next.useAlternateAncestryBoosts) {
      let altPicks = Array.isArray(next.boosts.ancestry)
        ? [...new Set(next.boosts.ancestry.filter((a) => ATTRIBUTES.includes(a)))]
        : [];
      altPicks = altPicks.slice(0, 2);
      for (const attr of preferredAttrs) {
        if (altPicks.length >= 2) break;
        if (!altPicks.includes(attr)) altPicks.push(attr);
      }
      next.boosts.ancestry = altPicks;
    } else {
      const freeAncCount = (anc.boosts || []).filter((x) => x === 'free').length;
      const fixedAnc = new Set((anc.boosts || []).filter((x) => x !== 'free'));
      let ancFree = Array.isArray(next.boosts.ancestryFree)
        ? [...new Set(next.boosts.ancestryFree.filter((a) => ATTRIBUTES.includes(a) && !fixedAnc.has(a)))]
        : [];
      ancFree = ancFree.slice(0, freeAncCount);
      for (const attr of preferredAttrs) {
        if (ancFree.length >= freeAncCount) break;
        if (!fixedAnc.has(attr) && !ancFree.includes(attr)) ancFree.push(attr);
      }
      next.boosts.ancestryFree = ancFree;
    }
  }

  // 4. Reconcile Background Boosts (always 2 valid distinct attributes including at least 1 from bg.boostOptions)
  if (bg) {
    const bgOpts = Array.isArray(bg.boostOptions) ? bg.boostOptions.filter((a) => ATTRIBUTES.includes(a)) : [];
    let bgPicks = Array.isArray(next.boosts.background)
      ? [...new Set(next.boosts.background.filter((a) => ATTRIBUTES.includes(a)))]
      : [];
    bgPicks = bgPicks.slice(0, 2);
    if (bgOpts.length > 0 && !bgPicks.some((a) => bgOpts.includes(a))) {
      const chosenOpt = preferredAttrs.find((a) => bgOpts.includes(a)) || bgOpts[0];
      const other = bgPicks.find((a) => a !== chosenOpt);
      bgPicks = other ? [chosenOpt, other] : [chosenOpt];
    }
    for (const attr of preferredAttrs) {
      if (bgPicks.length >= 2) break;
      if (!bgPicks.includes(attr)) bgPicks.push(attr);
    }
    next.boosts.background = bgPicks.slice(0, 2);
  }

  // 5. Reconcile Step D Four Free Boosts (always 4 distinct valid attributes)
  let free1 = Array.isArray(next.boosts.free1)
    ? [...new Set(next.boosts.free1.filter((a) => ATTRIBUTES.includes(a)))]
    : [];
  free1 = free1.slice(0, 4);
  for (const attr of preferredAttrs) {
    if (free1.length >= 4) break;
    if (!free1.includes(attr)) free1.push(attr);
  }
  next.boosts.free1 = free1;

  // 6. Reconcile Level 5/10/15/20 milestone boosts when applicable
  for (const tier of [5, 10, 15, 20]) {
    if (level < tier) continue;
    const key = `level${tier}`;
    let tierPicks = Array.isArray(next.boosts[key])
      ? [...new Set(next.boosts[key].filter((a) => ATTRIBUTES.includes(a)))]
      : [];
    tierPicks = tierPicks.slice(0, 4);
    for (const attr of preferredAttrs) {
      if (tierPicks.length >= 4) break;
      if (!tierPicks.includes(attr)) tierPicks.push(attr);
    }
    next.boosts[key] = tierPicks;
  }

  // 7. Sanitize Trained Skills (remove invalid/duplicate/auto-granted overlaps and trim to slot budget)
  const attrAudit = computeAndAuditAttributes(next);
  const skillState = computeSkillBudgetAndRanks(next, attrAudit.attributes.int);
  if (Array.isArray(next.trainedSkills)) {
    const autoSet = new Set(skillState.uniqueAuto);
    const cleanSkills = [];
    const seen = new Set();
    for (const s of next.trainedSkills) {
      if (!SKILL_IDS.includes(s) || autoSet.has(s) || seen.has(s)) continue;
      seen.add(s);
      cleanSkills.push(s);
    }
    next.trainedSkills = cleanSkills.slice(0, skillState.freeTrainedSlots);
  }

  // 8. Deduplicate & strip now-illegal feats & spells cleanly
  if (Array.isArray(next.feats)) next.feats = [...new Set(next.feats)];
  if (Array.isArray(next.spells)) next.spells = [...new Set(next.spells)];

  for (let pass = 0; pass < 4; pass++) {
    const audit = validateCharacter(next);
    const badFeats = new Set(audit.errors.filter((e) => e.autoFixAction?.type === 'removeFeat').map((e) => e.autoFixAction.featId));
    const badSpells = new Set(audit.errors.filter((e) => e.autoFixAction?.type === 'removeSpell').map((e) => e.autoFixAction.spellId));
    if (badFeats.size === 0 && badSpells.size === 0) break;
    if (Array.isArray(next.feats)) next.feats = next.feats.filter((f) => !badFeats.has(f));
    if (Array.isArray(next.spells)) next.spells = next.spells.filter((s) => !badSpells.has(s));
  }

  return next;
}

/**
 * Built-in Rule Coach Torture Test Suite (used by both node:test AND the live F3 Debug HUD!)
 */
export function runRuleCoachTortureSuite() {
  const validFighter = {
    name: 'Bram Ironhand', level: 1, ancestryId: 'human', heritageId: 'versatile-human',
    backgroundId: 'warrior', classId: 'fighter', subclassId: 'weapon-master',
    boosts: { ancestryFree: ['str', 'con'], background: ['str', 'dex'], classKey: 'str', free1: ['str', 'dex', 'con', 'wis'] },
    trainedSkills: ['athletics', 'acrobatics', 'crafting', 'medicine'],
    feats: ['natural-ambition', 'sudden-charge', 'toughness'],
    spells: [],
    inventory: [{ itemId: 'longsword', qty: 1 }, { itemId: 'breastplate', qty: 1 }, { itemId: 'steel-shield', qty: 1 }],
  };

  const cases = [
    {
      id: 'TC-01', name: 'Valid Level-1 Human Fighter (Baseline)', expectValid: true,
      char: validFighter,
    },
    {
      id: 'TC-02', name: 'Fighter attempts to select Wizard spell (Fireball)', expectValid: false, expectCode: 'ERR_NON_CASTER_SPELL',
      char: { ...validFighter, spells: ['fireball'] },
    },
    {
      id: 'TC-03', name: 'Fighter attempts to select Rogue-exclusive feat (Twin Feint)', expectValid: false, expectCode: 'ERR_FEAT_PREREQUISITE_FAILED',
      char: { ...validFighter, feats: ['twin-feint'] },
    },
    {
      id: 'TC-04', name: 'Hobgoblin attempts to select Goblin heritage (Charhide Goblin)', expectValid: false, expectCode: 'ERR_HERITAGE_ANCESTRY_MISMATCH',
      char: { ...validFighter, ancestryId: 'hobgoblin', heritageId: 'charhide-goblin', boosts: { ...validFighter.boosts, ancestryFree: ['str'] } },
    },
    {
      id: 'TC-05', name: 'Duplicate attribute boost in Step D (STR + STR)', expectValid: false, expectCode: 'ERR_DUPLICATE_STEP_BOOST',
      char: { ...validFighter, boosts: { ...validFighter.boosts, free1: ['str', 'str', 'con', 'wis'] } },
    },
    {
      id: 'TC-06', name: 'Illegal Key Attribute (Fighter with INT)', expectValid: false, expectCode: 'ERR_ILLEGAL_KEY_ATTRIBUTE',
      char: { ...validFighter, boosts: { ...validFighter.boosts, classKey: 'int' } },
    },
    {
      id: 'TC-07', name: 'Wizard attempts to learn Primal spell (Heal) (Tradition Lock)', expectValid: false, expectCode: 'ERR_SPELL_TRADITION_MISMATCH',
      char: {
        name: 'Aelia Starweaver', level: 1, ancestryId: 'elf', heritageId: 'cavern-elf', backgroundId: 'scholar',
        classId: 'wizard', subclassId: 'battle-magic',
        boosts: { ancestryFree: ['wis'], background: ['int', 'con'], classKey: 'int', free1: ['dex', 'con', 'int', 'wis'] },
        trainedSkills: ['crafting', 'diplomacy', 'medicine', 'nature', 'occultism', 'society'],
        feats: ['nimble-elf'], spells: ['heal'], inventory: [],
      },
    },
    {
      id: 'TC-08', name: 'Level-1 character attempts to take Level-4 feat (Slam Down)', expectValid: false, expectCode: 'ERR_FEAT_LEVEL_TOO_HIGH',
      char: { ...validFighter, feats: ['slam-down'] },
    },
    {
      id: 'TC-09', name: '2-Feat Dedication Lock violation (Medic + Sentinel without 2 Medic feats)', expectValid: false, expectCode: 'ERR_FEAT_PREREQUISITE_FAILED',
      char: {
        ...validFighter, level: 4,
        feats: ['battle-medicine', 'medic-dedication', 'sentinel-dedication'],
      },
    },
    {
      id: 'TC-10', name: 'Starting wealth budget exceeded (>15 gp at Level 1)', expectValid: false, expectCode: 'ERR_STARTING_BUDGET_EXCEEDED',
      options: { enforceStartingBudget: true },
      char: { ...validFighter, inventory: [{ itemId: 'full-plate', qty: 1 }] },
    },
    {
      id: 'TC-11', name: 'Illegal property rune etched without potency rune', expectValid: false, expectCode: 'ERR_ILLEGAL_RUNE_ETCHING',
      char: { ...validFighter, inventory: [{ itemId: 'longsword', qty: 1, potency: 0, propertyRunes: ['flaming'] }] },
    },
    {
      id: 'TC-12', name: 'Missing required subclass for Barbarian', expectValid: false, expectCode: 'ERR_SUBCLASS_REQUIRED_OR_MISMATCH',
      char: { ...validFighter, classId: 'barbarian', subclassId: null },
    },
  ];

  const results = cases.map((tc) => {
    const res = validateCharacter(tc.char, tc.options || {});
    const passed = tc.expectValid
      ? res.valid
      : (!res.valid && (!tc.expectCode || res.errors.some((e) => e.code === tc.expectCode)));
    return {
      id: tc.id,
      name: tc.name,
      passed,
      expectedValid: tc.expectValid,
      actualValid: res.valid,
      codes: res.errors.map((e) => e.code),
      message: res.errors[0]?.message || 'OK (0 errors)',
    };
  });

  return {
    total: results.length,
    passed: results.filter((r) => r.passed).length,
    failed: results.filter((r) => !r.passed).length,
    results,
  };
}

/**
 * AETHERFALL // Pathfinder 2E (Remaster) Skills & Automated Skill Actions
 * All 17 Core Skills + Lore + Encounter/Exploration/Downtime Skill Actions.
 */

import { PROFICIENCY as P } from './constants.js';
import { performCheck, rollDice, createDefaultRng } from './math.js';

export const CORE_SKILLS = Object.freeze({
  acrobatics:   { id: 'acrobatics', name: 'Acrobatics', de: 'Akrobatik', attribute: 'dex', armorPenalty: true },
  arcana:       { id: 'arcana', name: 'Arcana', de: 'Arkane Kunde', attribute: 'int', armorPenalty: false },
  athletics:    { id: 'athletics', name: 'Athletics', de: 'Athletik', attribute: 'str', armorPenalty: true },
  crafting:     { id: 'crafting', name: 'Crafting', de: 'Handwerk', attribute: 'int', armorPenalty: false },
  deception:    { id: 'deception', name: 'Deception', de: 'Täuschung', attribute: 'cha', armorPenalty: false },
  diplomacy:    { id: 'diplomacy', name: 'Diplomacy', de: 'Diplomatie', attribute: 'cha', armorPenalty: false },
  intimidation: { id: 'intimidation', name: 'Intimidation', de: 'Einschüchtern', attribute: 'cha', armorPenalty: false },
  medicine:     { id: 'medicine', name: 'Medicine', de: 'Heilkunde', attribute: 'wis', armorPenalty: false },
  nature:       { id: 'nature', name: 'Nature', de: 'Naturkunde', attribute: 'wis', armorPenalty: false },
  occultism:    { id: 'occultism', name: 'Occultism', de: 'Okkultismus', attribute: 'int', armorPenalty: false },
  performance:  { id: 'performance', name: 'Performance', de: 'Darbietung', attribute: 'cha', armorPenalty: false },
  religion:     { id: 'religion', name: 'Religion', de: 'Religion', attribute: 'wis', armorPenalty: false },
  society:      { id: 'society', name: 'Society', de: 'Gesellschaft', attribute: 'int', armorPenalty: false },
  stealth:      { id: 'stealth', name: 'Stealth', de: 'Heimlichkeit', attribute: 'dex', armorPenalty: true },
  survival:     { id: 'survival', name: 'Survival', de: 'Überleben', attribute: 'wis', armorPenalty: false },
  thievery:     { id: 'thievery', name: 'Thievery', de: 'Diebeskunst', attribute: 'dex', armorPenalty: true },
});

export const SKILL_IDS = Object.freeze(Object.keys(CORE_SKILLS));

export const SKILL_ACTIONS = Object.freeze({
  trip: {
    id: 'trip', name: 'Trip', de: 'Zu Fall bringen', skill: 'athletics', actions: 1,
    traits: ['attack'], targetDefense: 'reflex', rangeFt: 5,
    summary: 'Athletics vs Reflex DC: Ziel fällt Prone (Crit: +1d6 Bludgeoning; Crit Fail: selbst Prone).',
  },
  grapple: {
    id: 'grapple', name: 'Grapple', de: 'Packen', skill: 'athletics', actions: 1,
    traits: ['attack'], targetDefense: 'fortitude', rangeFt: 5,
    summary: 'Athletics vs Fortitude DC: Ziel wird Grabbed (Crit: Restrained).',
  },
  shove: {
    id: 'shove', name: 'Shove', de: 'Stoßen', skill: 'athletics', actions: 1,
    traits: ['attack'], targetDefense: 'fortitude', rangeFt: 5,
    summary: 'Athletics vs Fortitude DC: Stößt Ziel 5 ft (Crit: 10 ft) weg.',
  },
  disarm: {
    id: 'disarm', name: 'Disarm', de: 'Entwaffnen', skill: 'athletics', actions: 1,
    traits: ['attack'], targetDefense: 'reflex', rangeFt: 5,
    summary: 'Remaster Disarm: Erfolg gibt -2 Circumstance auf Angriffe mit der Waffe; Crit entwaffnet komplett!',
  },
  demoralize: {
    id: 'demoralize', name: 'Demoralize', de: 'Demoralisieren', skill: 'intimidation', actions: 1,
    traits: ['auditory', 'concentrate', 'emotion', 'fear', 'mental'], targetDefense: 'will', rangeFt: 30,
    summary: 'Intimidation vs Will DC (30 ft): Ziel wird Frightened 1 (Crit: Frightened 2); 10 Min immun.',
  },
  feint: {
    id: 'feint', name: 'Feint', de: 'Finte', skill: 'deception', actions: 1,
    traits: ['mental'], targetDefense: 'perception', rangeFt: 5,
    summary: 'Deception vs Perception DC: Ziel ist Off-Guard gegen deinen nächsten Melee Strike (Crit: bis Zugende!).',
  },
  'tumble-through': {
    id: 'tumble-through', name: 'Tumble Through', de: 'Durchrollen', skill: 'acrobatics', actions: 1,
    traits: ['move'], targetDefense: 'reflex', rangeFt: 25,
    summary: 'Acrobatics vs Reflex DC: Bewegt sich durch Gegnerfeld (Difficult Terrain).',
  },
  'treat-wounds': {
    id: 'treat-wounds', name: 'Treat Wounds', de: 'Wunden versorgen', skill: 'medicine', actions: 1,
    traits: ['healing', 'manipulate'], minRank: P.TRAINED, targetDefense: 'dc15', rangeFt: 5,
    summary: 'Medicine vs DC 15 (20/30/40): Heilt 2d8 (Crit 4d8) HP und entfernt Wounded!',
  },
  'battle-medicine': {
    id: 'battle-medicine', name: 'Battle Medicine', de: 'Gefechtsmedizin', skill: 'medicine', actions: 1,
    traits: ['healing', 'manipulate'], minRank: P.TRAINED, requiresFeat: 'battle-medicine', targetDefense: 'dc15', rangeFt: 5,
    summary: '1 Aktion im Kampf: Heilt sofort 2d8 (Crit 4d8) HP (1x/Tag pro Ziel).',
  },
  'bon-mot': {
    id: 'bon-mot', name: 'Bon Mot', de: 'Spitze Bemerkung', skill: 'diplomacy', actions: 1,
    traits: ['auditory', 'concentrate', 'emotion', 'linguistic', 'mental'], requiresFeat: 'bon-mot', targetDefense: 'will', rangeFt: 30,
    summary: 'Diplomacy vs Will DC: Ziel erhält -2 (Crit -3) Status auf Perception & Will!',
  },
  'recall-knowledge': {
    id: 'recall-knowledge', name: 'Recall Knowledge', de: 'Wissen abrufen', skill: 'arcana', actions: 1,
    traits: ['concentrate', 'secret'], targetDefense: 'levelDC', rangeFt: 120,
    summary: 'Geheimer Check: Enthüllt Schwächen, Resistenzen, schlechteste Rettungswürfe oder Fähigkeiten.',
  },
  hide: {
    id: 'hide', name: 'Hide', de: 'Verstecken', skill: 'stealth', actions: 1,
    traits: ['secret'], targetDefense: 'perception', rangeFt: 0,
    summary: 'Stealth vs Perception DC: Du wirst Hidden (Gegner brauchen DC 11 Flat Check).',
  },
  seek: {
    id: 'seek', name: 'Seek', de: 'Suchen', skill: 'perception', actions: 1,
    traits: ['concentrate', 'secret'], targetDefense: 'stealth', rangeFt: 30,
    summary: 'Perception vs Stealth DC: Entdeckt Hidden/Undetected Gegner oder Geheimtüren.',
  },
  escape: {
    id: 'escape', name: 'Escape', de: 'Entkommen', skill: 'athletics', actions: 1,
    traits: ['attack'], targetDefense: 'athletics', rangeFt: 0,
    summary: 'Befreit sich aus Grabbed oder Restrained (Crit: +5 ft Step!).',
  },
  aid: {
    id: 'aid', name: 'Aid (Remaster DC 15)', de: 'Helfen', skill: 'diplomacy', actions: 1,
    traits: [], targetDefense: 'dc15', rangeFt: 30,
    summary: 'Remaster DC 15: Gewährt einem Verbündeten +1 (+2/+3/+4 bei Crit) Circumstance Bonus!',
  },
});

export function executeSkillAction({
  actionId,
  actorModifier = 0,
  targetDC = 15,
  extraModifiers = [],
  forcedDie = null,
  rng = createDefaultRng(),
}) {
  const action = SKILL_ACTIONS[actionId];
  if (!action) throw new Error(`Unknown skill action: ${actionId}`);

  const check = performCheck({
    baseModifier: actorModifier,
    modifiers: extraModifiers,
    dc: targetDC,
    forcedDie,
    rng,
  });

  const effects = [];
  let healing = 0;
  let damage = 0;

  if (actionId === 'trip') {
    if (check.degree === 3) {
      damage = rollDice('1d6', rng).total;
      effects.push({ target: 'target', condition: 'prone', damage, damageType: 'bludgeoning' });
    } else if (check.degree === 2) {
      effects.push({ target: 'target', condition: 'prone' });
    } else if (check.degree === 0) {
      effects.push({ target: 'actor', condition: 'prone' });
    }
  } else if (actionId === 'grapple') {
    if (check.degree === 3) effects.push({ target: 'target', condition: 'restrained' });
    else if (check.degree === 2) effects.push({ target: 'target', condition: 'grabbed' });
  } else if (actionId === 'shove') {
    if (check.degree === 3) effects.push({ target: 'target', pushFt: 10 });
    else if (check.degree === 2) effects.push({ target: 'target', pushFt: 5 });
    else if (check.degree === 0) effects.push({ target: 'actor', condition: 'prone' });
  } else if (actionId === 'demoralize') {
    if (check.degree === 3) effects.push({ target: 'target', condition: 'frightened', value: 2 });
    else if (check.degree === 2) effects.push({ target: 'target', condition: 'frightened', value: 1 });
  } else if (actionId === 'feint') {
    if (check.degree >= 2) effects.push({ target: 'target', condition: 'off-guard', durationRounds: 1 });
    else if (check.degree === 0) effects.push({ target: 'actor', condition: 'off-guard', durationRounds: 1 });
  } else if (actionId === 'treat-wounds' || actionId === 'battle-medicine') {
    if (check.degree === 3) healing = rollDice('4d8', rng).total;
    else if (check.degree === 2) healing = rollDice('2d8', rng).total;
    else if (check.degree === 0) damage = rollDice('1d8', rng).total;
  } else if (actionId === 'hide') {
    if (check.degree >= 2) effects.push({ target: 'actor', condition: 'hidden', durationRounds: 1 });
  }

  return {
    action,
    check,
    effects,
    healing,
    damage,
  };
}

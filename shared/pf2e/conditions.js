/**
 * AETHERFALL // Pathfinder 2E (Remaster) Complete Conditions Catalog & State Machine
 * 46 canonical PF2e Remaster conditions with implication DAG, non-stacking modifiers,
 * start-of-turn action budgets, and end-of-turn reductions.
 */

import { createModifier } from './math.js';

export const CONDITION_ALIASES = Object.freeze({
  'flat-footed': 'off-guard',
  flatfooted: 'off-guard',
  offguard: 'off-guard',
});

export function normalizeConditionSlug(slug) {
  const key = String(slug || '').trim().toLowerCase();
  return CONDITION_ALIASES[key] || key;
}

/** Complete catalog of PF2e Remaster conditions */
export const CONDITIONS_CATALOG = Object.freeze({
  'off-guard': {
    slug: 'off-guard', name: 'Off-Guard', de: 'Auf dem falschen Fuß', valued: false, category: 'combat',
    summary: '-2 Circumstance Penalty auf AC.',
    modifiers: () => [createModifier({ slug: 'off-guard-ac', label: 'Off-Guard', value: -2, type: 'circumstance', selector: 'ac', source: 'condition:off-guard' })],
  },
  frightened: {
    slug: 'frightened', name: 'Frightened', de: 'Verängstigt', valued: true, defaultValue: 1, category: 'combat',
    reducesAtEndOfTurn: true,
    summary: '-X Status Penalty auf alle Checks und DCs; sinkt am Zugende um 1.',
    modifiers: (v) => [createModifier({ slug: 'frightened', label: `Frightened ${v}`, value: -v, type: 'status', selector: 'all', source: 'condition:frightened' })],
  },
  sickened: {
    slug: 'sickened', name: 'Sickened', de: 'Übelkeit', valued: true, defaultValue: 1, category: 'combat',
    summary: '-X Status Penalty auf alle Checks und DCs; kann nichts freiwillig konsumieren; Retch (1 Aktion) zum Reduzieren.',
    modifiers: (v) => [createModifier({ slug: 'sickened', label: `Sickened ${v}`, value: -v, type: 'status', selector: 'all', source: 'condition:sickened' })],
  },
  clumsy: {
    slug: 'clumsy', name: 'Clumsy', de: 'Tollpatschig', valued: true, defaultValue: 1, category: 'attribute',
    summary: '-X Status Penalty auf DEX-basierte Checks und DCs (AC, Reflex, Ranged/Finesse, Acrobatics, Stealth, Thievery).',
    modifiers: (v) => [createModifier({ slug: 'clumsy', label: `Clumsy ${v}`, value: -v, type: 'status', selector: 'dex-based', source: 'condition:clumsy' })],
  },
  enfeebled: {
    slug: 'enfeebled', name: 'Enfeebled', de: 'Entkräftet', valued: true, defaultValue: 1, category: 'attribute',
    summary: '-X Status Penalty auf STR-basierte Checks, Melee-Angriffe & Nahkampfschaden.',
    modifiers: (v) => [createModifier({ slug: 'enfeebled', label: `Enfeebled ${v}`, value: -v, type: 'status', selector: 'str-based', source: 'condition:enfeebled' })],
  },
  stupefied: {
    slug: 'stupefied', name: 'Stupefied', de: 'Benommen', valued: true, defaultValue: 1, category: 'attribute',
    summary: '-X Status Penalty auf INT/WIS/CHA-Checks & Spell DCs; DC (5 + X) Flat Check bei Zaubern.',
    modifiers: (v) => [createModifier({ slug: 'stupefied', label: `Stupefied ${v}`, value: -v, type: 'status', selector: 'mental-based', source: 'condition:stupefied' })],
  },
  drained: {
    slug: 'drained', name: 'Drained', de: 'Ausgezehrt', valued: true, defaultValue: 1, category: 'attribute',
    summary: '-X Status Penalty auf CON-Checks/Fortitude; Max HP sinken um Level * X.',
    modifiers: (v) => [createModifier({ slug: 'drained', label: `Drained ${v}`, value: -v, type: 'status', selector: 'con-based', source: 'condition:drained' })],
  },
  slowed: {
    slug: 'slowed', name: 'Slowed', de: 'Verlangsamt', valued: true, defaultValue: 1, category: 'action',
    summary: 'Verliert X Aktionen zu Beginn jedes Zuges (überlappt mit Stunned via max()).',
    modifiers: () => [],
  },
  quickened: {
    slug: 'quickened', name: 'Quickened', de: 'Beschleunigt', valued: false, category: 'action',
    summary: 'Erhält +1 zusätzliche Aktion zu Zugbeginn (typisch Stride/Strike).',
    modifiers: () => [],
  },
  stunned: {
    slug: 'stunned', name: 'Stunned', de: 'Betäubt', valued: true, defaultValue: 1, category: 'action',
    summary: 'Kann nicht handeln; verliert X Aktionen (reduziert Stunned-Wert bei Aktionsverlust), keine Reaktionen.',
    modifiers: () => [],
  },
  prone: {
    slug: 'prone', name: 'Prone', de: 'Liegend', valued: false, category: 'movement',
    implies: ['off-guard'],
    summary: 'Off-Guard; -2 Circumstance Penalty auf Angriffe; nur Crawl/Stand/Take Cover.',
    modifiers: () => [createModifier({ slug: 'prone-attack', label: 'Prone', value: -2, type: 'circumstance', selector: 'attack-roll', source: 'condition:prone' })],
  },
  grabbed: {
    slug: 'grabbed', name: 'Grabbed', de: 'Gepackt', valued: false, category: 'movement',
    implies: ['off-guard', 'immobilized'],
    summary: 'Off-Guard & Immobilized; DC 5 Flat Check bei Manipulate-Aktionen.',
    modifiers: () => [],
  },
  restrained: {
    slug: 'restrained', name: 'Restrained', de: 'Gefesselt', valued: false, category: 'movement',
    implies: ['grabbed', 'off-guard', 'immobilized'],
    summary: 'Impliziert Grabbed/Off-Guard/Immobilized; kann nur Escape/Force Open nutzen.',
    modifiers: () => [],
  },
  immobilized: {
    slug: 'immobilized', name: 'Immobilized', de: 'Bewegungsunfähig', valued: false, category: 'movement',
    summary: 'Kann keine Aktionen mit dem Move-Trait nutzen.',
    modifiers: () => [],
  },
  encumbered: {
    slug: 'encumbered', name: 'Encumbered', de: 'Überladen', valued: false, category: 'movement',
    implies: [{ slug: 'clumsy', value: 1 }],
    summary: 'Clumsy 1 und -10 ft Speed Penalty.',
    modifiers: () => [createModifier({ slug: 'encumbered-speed', label: 'Encumbered', value: -10, type: 'status', selector: 'speed', source: 'condition:encumbered' })],
  },
  blinded: {
    slug: 'blinded', name: 'Blinded', de: 'Geblendet', valued: false, category: 'sense',
    implies: ['off-guard'],
    summary: 'Kann nicht sehen; Terrain ist Difficult Terrain; -4 Status auf Perception; Gegner sind Hidden (DC 11).',
    modifiers: () => [createModifier({ slug: 'blinded-perception', label: 'Blinded', value: -4, type: 'status', selector: 'perception', source: 'condition:blinded' })],
  },
  dazzled: {
    slug: 'dazzled', name: 'Dazzled', de: 'Geblendet (leicht)', valued: false, category: 'sense',
    summary: 'Alle Kreaturen/Objekte sind Concealed (DC 5 Flat Check).',
    modifiers: () => [],
  },
  deafened: {
    slug: 'deafened', name: 'Deafened', de: 'Taub', valued: false, category: 'sense',
    summary: '-2 Status auf Perception (Gehör); DC 5 Flat Check bei Auditory-Aktionen.',
    modifiers: () => [createModifier({ slug: 'deafened-perception', label: 'Deafened', value: -2, type: 'status', selector: 'perception', source: 'condition:deafened' })],
  },
  concealed: { slug: 'concealed', name: 'Concealed', de: 'Verborgen', valued: false, category: 'sense', summary: 'DC 5 Flat Check zum Anvisieren.', modifiers: () => [] },
  hidden: { slug: 'hidden', name: 'Hidden', de: 'Versteckt', valued: false, category: 'sense', summary: 'DC 11 Flat Check zum Anvisieren; Ziel ist Off-Guard gegen dich.', modifiers: () => [] },
  invisible: { slug: 'invisible', name: 'Invisible', de: 'Unsichtbar', valued: false, category: 'sense', implies: ['undetected'], summary: 'Unsichtbar; Gegner müssen Seek nutzen.', modifiers: () => [] },
  observed: { slug: 'observed', name: 'Observed', de: 'Beobachtet', valued: false, category: 'sense', summary: 'Klar sichtbar und lokalisiert.', modifiers: () => [] },
  undetected: { slug: 'undetected', name: 'Undetected', de: 'Unentdeckt', valued: false, category: 'sense', summary: 'Position unbekannt; DC 11 Flat Check + richtiges Feld/Zielpunkt.', modifiers: () => [] },
  unnoticed: { slug: 'unnoticed', name: 'Unnoticed', de: 'Unbemerkt', valued: false, category: 'sense', implies: ['undetected'], summary: 'Gegner weiß nicht einmal von deiner Anwesenheit.', modifiers: () => [] },
  dying: {
    slug: 'dying', name: 'Dying', de: 'Sterbend', valued: true, defaultValue: 1, category: 'death',
    implies: ['unconscious'],
    summary: 'Bei 0 HP; Recovery Check DC (10 + Dying) zu Zugbeginn; Tod bei Dying >= 4 - Doomed.',
    modifiers: () => [],
  },
  wounded: { slug: 'wounded', name: 'Wounded', de: 'Verwundet', valued: true, defaultValue: 1, category: 'death', summary: 'Erhöht zukünftigen Dying-Wert um Wounded.', modifiers: () => [] },
  doomed: { slug: 'doomed', name: 'Doomed', de: 'Verhängnis', valued: true, defaultValue: 1, category: 'death', summary: 'Senkt tödlichen Dying-Schwellenwert um Doomed.', modifiers: () => [] },
  unconscious: {
    slug: 'unconscious', name: 'Unconscious', de: 'Bewusstlos', valued: false, category: 'death',
    implies: ['blinded', 'off-guard', 'prone'],
    summary: 'Handlungsunfähig; -4 Status auf AC, Perception & Reflex; liegt Prone.',
    modifiers: () => [
      createModifier({ slug: 'unconscious-ac', label: 'Unconscious', value: -4, type: 'status', selector: 'ac', source: 'condition:unconscious' }),
      createModifier({ slug: 'unconscious-reflex', label: 'Unconscious', value: -4, type: 'status', selector: 'reflex', source: 'condition:unconscious' }),
      createModifier({ slug: 'unconscious-perception', label: 'Unconscious', value: -4, type: 'status', selector: 'perception', source: 'condition:unconscious' }),
    ],
  },
  fatigued: {
    slug: 'fatigued', name: 'Fatigued', de: 'Erschöpft', valued: false, category: 'status',
    summary: '-1 Status Penalty auf AC und Saving Throws; keine Exploration Activities.',
    modifiers: () => [
      createModifier({ slug: 'fatigued-ac', label: 'Fatigued', value: -1, type: 'status', selector: 'ac', source: 'condition:fatigued' }),
      createModifier({ slug: 'fatigued-saves', label: 'Fatigued', value: -1, type: 'status', selector: 'saving-throw', source: 'condition:fatigued' }),
    ],
  },
  fascinated: {
    slug: 'fascinated', name: 'Fascinated', de: 'Fasziniert', valued: false, category: 'status',
    summary: '-2 Status auf Perception & Skills; keine Concentrate-Aktionen außer gegen Fokus-Ziel.',
    modifiers: () => [
      createModifier({ slug: 'fascinated-perc', label: 'Fascinated', value: -2, type: 'status', selector: 'perception', source: 'condition:fascinated' }),
      createModifier({ slug: 'fascinated-skill', label: 'Fascinated', value: -2, type: 'status', selector: 'skill-check', source: 'condition:fascinated' }),
    ],
  },
  fleeing: { slug: 'fleeing', name: 'Fleeing', de: 'Fliehend', valued: false, category: 'mental', summary: 'Muss alle Aktionen nutzen um vor der Quelle zu fliehen.', modifiers: () => [] },
  confused: { slug: 'confused', name: 'Confused', de: 'Verwirrt', valued: false, category: 'mental', implies: ['off-guard'], summary: 'Off-Guard; greift zufällige Ziele an; DC 11 Flat Check bei Schaden.', modifiers: () => [] },
  controlled: { slug: 'controlled', name: 'Controlled', de: 'Kontrolliert', valued: false, category: 'mental', summary: 'Kontrolleur bestimmt alle Aktionen.', modifiers: () => [] },
  paralyzed: { slug: 'paralyzed', name: 'Paralyzed', de: 'Gelähmt', valued: false, category: 'combat', implies: ['off-guard'], summary: 'Off-Guard; kann nur rein geistige Aktionen nutzen.', modifiers: () => [] },
  petrified: { slug: 'petrified', name: 'Petrified', de: 'Versteinert', valued: false, category: 'combat', implies: ['paralyzed'], summary: 'Zu Stein erstarrt; Hardness 8.', modifiers: () => [] },
  broken: { slug: 'broken', name: 'Broken', de: 'Beschädigt', valued: false, category: 'item', summary: 'Gegenstand unter Broken Threshold (BT); unbenutzbar bis Repair.', modifiers: () => [] },
  'persistent-damage': {
    slug: 'persistent-damage', name: 'Persistent Damage', de: 'Anhaltender Schaden', valued: true, defaultValue: 1, category: 'damage',
    summary: 'Erleidet am Zugende anhaltenden Schaden + DC 15 Flat Check zum Beenden.',
    modifiers: () => [],
  },
  'shield-raised': {
    slug: 'shield-raised', name: 'Shield Raised', de: 'Schild erhoben', valued: true, defaultValue: 2, category: 'buff',
    summary: '+X Circumstance Bonus auf AC bis zum Beginn des nächsten Zuges.',
    modifiers: (v) => [createModifier({ slug: 'shield-raised-ac', label: 'Raise a Shield', value: v, type: 'circumstance', selector: 'ac', source: 'action:raise-a-shield' })],
  },
  'courageous-anthem': {
    slug: 'courageous-anthem', name: 'Courageous Anthem', de: 'Hymne des Mutes', valued: true, defaultValue: 1, category: 'buff',
    summary: '+1 Status Bonus auf Angriffe, Schaden und Rettungswürfe gegen Furcht.',
    modifiers: (v) => [
      createModifier({ slug: 'courageous-anthem-atk', label: 'Courageous Anthem', value: v, type: 'status', selector: 'attack-roll', source: 'spell:courageous-anthem' }),
      createModifier({ slug: 'courageous-anthem-dmg', label: 'Courageous Anthem', value: v, type: 'status', selector: 'damage', source: 'spell:courageous-anthem' }),
    ],
  },
  blessed: {
    slug: 'blessed', name: 'Bless', de: 'Segen', valued: true, defaultValue: 1, category: 'buff',
    summary: '+1 Status Bonus auf Angriffswürfe.',
    modifiers: (v) => [createModifier({ slug: 'bless-atk', label: 'Bless', value: v, type: 'status', selector: 'attack-roll', source: 'spell:bless' })],
  },
  heroism: {
    slug: 'heroism', name: 'Heroism', de: 'Heldenmut', valued: true, defaultValue: 1, category: 'buff',
    summary: '+X Status Bonus auf Angriffe, Perception, Rettungswürfe & Skills.',
    modifiers: (v) => [createModifier({ slug: 'heroism', label: `Heroism +${v}`, value: v, type: 'status', selector: 'all-checks', source: 'spell:heroism' })],
  },
  'cover-lesser': {
    slug: 'cover-lesser', name: 'Lesser Cover', de: 'Leichte Deckung', valued: false, category: 'cover',
    summary: '+1 Circumstance Bonus auf AC.',
    modifiers: () => [createModifier({ slug: 'cover-lesser', label: 'Lesser Cover', value: 1, type: 'circumstance', selector: 'ac', source: 'cover' })],
  },
  'cover-standard': {
    slug: 'cover-standard', name: 'Standard Cover', de: 'Deckung', valued: false, category: 'cover',
    summary: '+2 Circumstance Bonus auf AC, Reflex und Stealth.',
    modifiers: () => [
      createModifier({ slug: 'cover-std-ac', label: 'Standard Cover', value: 2, type: 'circumstance', selector: 'ac', source: 'cover' }),
      createModifier({ slug: 'cover-std-ref', label: 'Standard Cover', value: 2, type: 'circumstance', selector: 'reflex', source: 'cover' }),
    ],
  },
  'cover-greater': {
    slug: 'cover-greater', name: 'Greater Cover', de: 'Starke Deckung', valued: false, category: 'cover',
    summary: '+4 Circumstance Bonus auf AC, Reflex und Stealth.',
    modifiers: () => [
      createModifier({ slug: 'cover-grt-ac', label: 'Greater Cover', value: 4, type: 'circumstance', selector: 'ac', source: 'cover' }),
      createModifier({ slug: 'cover-grt-ref', label: 'Greater Cover', value: 4, type: 'circumstance', selector: 'reflex', source: 'cover' }),
    ],
  },
  friendly: { slug: 'friendly', name: 'Friendly', de: 'Freundlich', valued: false, category: 'attitude', summary: 'Wohlwollende Haltung.', modifiers: () => [] },
  helpful: { slug: 'helpful', name: 'Helpful', de: 'Hilfsbereit', valued: false, category: 'attitude', summary: 'Unterstützt aktiv.', modifiers: () => [] },
  indifferent: { slug: 'indifferent', name: 'Indifferent', de: 'Gleichgültig', valued: false, category: 'attitude', summary: 'Neutrale Haltung.', modifiers: () => [] },
  unfriendly: { slug: 'unfriendly', name: 'Unfriendly', de: 'Unfreundlich', valued: false, category: 'attitude', summary: 'Abweisende Haltung.', modifiers: () => [] },
  hostile: { slug: 'hostile', name: 'Hostile', de: 'Feindselig', valued: false, category: 'attitude', summary: 'Offen feindlich.', modifiers: () => [] },
});

/** Expands explicit conditions with their PF2e implied conditions (acyclic DAG) */
export function expandConditions(conditions = []) {
  const bySlug = new Map();

  function upsert(slug, value, extra = {}) {
    const norm = normalizeConditionSlug(slug);
    const def = CONDITIONS_CATALOG[norm];
    if (!def) return;
    const val = def.valued ? Math.max(1, Math.trunc(Number(value ?? def.defaultValue ?? 1))) : null;
    const existing = bySlug.get(norm);
    if (!existing) {
      bySlug.set(norm, { ...extra, slug: norm, value: val, implied: Boolean(extra.implied) });
    } else {
      if (def.valued && val > (existing.value ?? 0)) existing.value = val;
      if (!extra.implied) existing.implied = false;
    }
    if (Array.isArray(def.implies)) {
      for (const imp of def.implies) {
        if (typeof imp === 'string') upsert(imp, null, { implied: true, impliedBy: norm });
        else upsert(imp.slug, imp.value, { implied: true, impliedBy: norm });
      }
    }
  }

  for (const c of conditions) {
    if (!c) continue;
    if (typeof c === 'string') upsert(c, null, { implied: false });
    else upsert(c.slug, c.value, { ...c, implied: false });
  }
  return [...bySlug.values()];
}

export function applyCondition(conditions = [], slug, { value = 1, durationRounds = null, damageType = null, formula = null, source = 'effect' } = {}) {
  const norm = normalizeConditionSlug(slug);
  const def = CONDITIONS_CATALOG[norm];
  if (!def) return [...conditions];

  const next = conditions.map((c) => ({ ...c }));
  // Persistent damage stacks by damageType!
  if (norm === 'persistent-damage') {
    const dt = damageType || 'bleed';
    const existing = next.find((c) => c.slug === norm && c.damageType === dt);
    if (existing) {
      existing.value = Math.max(existing.value || 1, value);
      if (formula) existing.formula = formula;
    } else {
      next.push({ slug: norm, value: Math.max(1, value), damageType: dt, formula: formula || `${Math.max(1, value)}d4`, durationRounds, source });
    }
    return next;
  }

  const existing = next.find((c) => normalizeConditionSlug(c.slug) === norm);
  if (existing) {
    if (def.valued) existing.value = Math.max(existing.value || 1, Math.max(1, Math.trunc(value)));
    if (durationRounds !== null) {
      existing.durationRounds = existing.durationRounds === null ? durationRounds : Math.max(existing.durationRounds, durationRounds);
    }
  } else {
    next.push({
      slug: norm,
      value: def.valued ? Math.max(1, Math.trunc(value)) : null,
      durationRounds,
      source,
    });
  }
  return next;
}

export function removeCondition(conditions = [], slug, damageType = null) {
  const norm = normalizeConditionSlug(slug);
  return conditions.filter((c) => {
    if (normalizeConditionSlug(c.slug) !== norm) return true;
    if (norm === 'persistent-damage' && damageType) return c.damageType !== damageType;
    return false;
  });
}

export function getConditionValue(conditions = [], slug) {
  const norm = normalizeConditionSlug(slug);
  const expanded = expandConditions(conditions);
  const found = expanded.find((c) => c.slug === norm);
  if (!found) return 0;
  return found.value ?? 1;
}

export function hasCondition(conditions = [], slug) {
  return getConditionValue(conditions, slug) > 0;
}

/**
 * PF2e Start-of-Turn Action Budget:
 * Base 3 actions - max(Slowed, Stunned) + (Quickened ? 1 : 0).
 * Stunned reduces by the number of actions lost; stunned prevents reactions!
 */
export function getActionsAtStartOfTurn(conditions = []) {
  const expanded = expandConditions(conditions);
  const unconscious = expanded.some((c) => c.slug === 'unconscious' || c.slug === 'paralyzed' || c.slug === 'petrified');
  if (unconscious) {
    return { actions: 0, reactions: 0, quickenedAction: false, stunnedConsumed: 0, updatedConditions: [...conditions] };
  }

  const slowed = getConditionValue(expanded, 'slowed');
  const stunned = getConditionValue(expanded, 'stunned');
  const quickened = hasCondition(expanded, 'quickened');

  const loss = Math.max(slowed, stunned);
  const baseBudget = 3 + (quickened ? 1 : 0);
  const actions = Math.max(0, baseBudget - loss);
  const reactions = stunned > 0 ? 0 : 1;

  // Reduce valued stunned by actions actually consumed
  const stunnedConsumed = Math.min(stunned, baseBudget);
  let updatedConditions = conditions.map((c) => ({ ...c }));
  if (stunnedConsumed > 0) {
    const remainingStun = stunned - stunnedConsumed;
    updatedConditions = updatedConditions
      .map((c) => (normalizeConditionSlug(c.slug) === 'stunned' ? { ...c, value: remainingStun } : c))
      .filter((c) => !(normalizeConditionSlug(c.slug) === 'stunned' && c.value <= 0));
  }

  // Raise a Shield expires at start of turn
  updatedConditions = updatedConditions.filter((c) => normalizeConditionSlug(c.slug) !== 'shield-raised');

  return {
    actions,
    reactions,
    quickenedAction: quickened && actions > 0,
    stunnedConsumed,
    updatedConditions,
  };
}

/** PF2e End-of-Turn Condition Reductions (Frightened -1, timed durations -1) */
export function reduceConditionsAtEndOfTurn(conditions = [], { delayed = false } = {}) {
  if (delayed) return { conditions: [...conditions], expired: [] };
  const expired = [];
  const next = [];

  for (const raw of conditions) {
    const c = { ...raw, slug: normalizeConditionSlug(raw.slug) };
    const def = CONDITIONS_CATALOG[c.slug];

    if (def?.reducesAtEndOfTurn && c.value) {
      c.value -= 1;
      if (c.value <= 0) {
        expired.push(c.slug);
        continue;
      }
    }

    if (typeof c.durationRounds === 'number') {
      c.durationRounds -= 1;
      if (c.durationRounds <= 0) {
        expired.push(c.slug);
        continue;
      }
    }
    next.push(c);
  }

  return { conditions: next, expired };
}

const SELECTOR_HIERARCHY = Object.freeze({
  ac: ['ac', 'dex-based', 'all'],
  fortitude: ['fortitude', 'saving-throw', 'con-based', 'all-checks', 'all'],
  reflex: ['reflex', 'saving-throw', 'dex-based', 'all-checks', 'all'],
  will: ['will', 'saving-throw', 'mental-based', 'all-checks', 'all'],
  perception: ['perception', 'mental-based', 'all-checks', 'all'],
  'attack-roll': ['attack-roll', 'all-checks', 'all'],
  'melee-str-attack': ['attack-roll', 'str-based', 'all-checks', 'all'],
  'melee-dex-attack': ['attack-roll', 'dex-based', 'all-checks', 'all'],
  'ranged-attack': ['attack-roll', 'dex-based', 'all-checks', 'all'],
  'spell-attack': ['attack-roll', 'spell-attack', 'mental-based', 'all-checks', 'all'],
  'spell-dc': ['spell-dc', 'mental-based', 'all'],
  'class-dc': ['class-dc', 'all'],
  damage: ['damage'],
  'str-damage': ['damage', 'str-based'],
  speed: ['speed'],
  'skill-str': ['skill-check', 'str-based', 'all-checks', 'all'],
  'skill-dex': ['skill-check', 'dex-based', 'all-checks', 'all'],
  'skill-con': ['skill-check', 'con-based', 'all-checks', 'all'],
  'skill-int': ['skill-check', 'mental-based', 'all-checks', 'all'],
  'skill-wis': ['skill-check', 'mental-based', 'all-checks', 'all'],
  'skill-cha': ['skill-check', 'mental-based', 'all-checks', 'all'],
});

export function collectConditionModifiers(conditions = [], targetSelector = 'all') {
  const expanded = expandConditions(conditions);
  const matchingSelectors = new Set(SELECTOR_HIERARCHY[targetSelector] || [targetSelector, 'all']);
  const mods = [];

  for (const cond of expanded) {
    const def = CONDITIONS_CATALOG[cond.slug];
    if (!def || typeof def.modifiers !== 'function') continue;
    for (const m of def.modifiers(cond.value ?? 1)) {
      if (matchingSelectors.has(m.selector)) {
        mods.push(m);
      }
    }
  }
  return mods;
}

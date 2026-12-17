/**
 * AETHERFALL // Pathfinder 2E (Remaster) Ancestries & Heritages
 * 16 Ancestries + Ancestry-specific Heritages + 7 Versatile Heritages.
 * Strict isolation: ancestry heritages are matched by ancestryId (never fuzzy trait matching!).
 */

export const ANCESTRIES = Object.freeze({
  human: {
    id: 'human', name: 'Human', de: 'Mensch', hp: 8, size: 'medium', speedFt: 25,
    boosts: ['free', 'free'], flaws: [],
    vision: 'normal', languages: ['Common'], traits: ['human', 'humanoid'],
    summary: 'Vielseitig und anpassungsfähig — ideal für jede Klasse und jedes Build.',
  },
  elf: {
    id: 'elf', name: 'Elf', de: 'Elf', hp: 6, size: 'medium', speedFt: 30,
    boosts: ['dex', 'int', 'free'], flaws: ['con'],
    vision: 'low-light', languages: ['Common', 'Elven'], traits: ['elf', 'humanoid'],
    summary: 'Schnelle 30 ft Bewegung, scharfe Sinne (Low-Light) und natürliche Geschicklichkeit.',
  },
  dwarf: {
    id: 'dwarf', name: 'Dwarf', de: 'Zwerg', hp: 10, size: 'medium', speedFt: 20,
    boosts: ['con', 'wis', 'free'], flaws: ['cha'],
    vision: 'darkvision', languages: ['Common', 'Dwarven'], traits: ['dwarf', 'humanoid'],
    summary: 'Zähe 10 HP, Darkvision und unerschütterliche Standhaftigkeit.',
  },
  gnome: {
    id: 'gnome', name: 'Gnome', de: 'Gnom', hp: 8, size: 'small', speedFt: 25,
    boosts: ['con', 'cha', 'free'], flaws: ['str'],
    vision: 'low-light', languages: ['Common', 'Fey', 'Gnomish'], traits: ['gnome', 'humanoid'],
    summary: 'Neugierige Fey-verbundene Entdecker mit starker Magie-Affinität.',
  },
  goblin: {
    id: 'goblin', name: 'Goblin', de: 'Goblin', hp: 6, size: 'small', speedFt: 25,
    boosts: ['dex', 'cha', 'free'], flaws: ['wis'],
    vision: 'darkvision', languages: ['Common', 'Goblin'], traits: ['goblin', 'humanoid'],
    summary: 'Wendig, furchtlos und voller unkonventioneller Tricks.',
  },
  halfling: {
    id: 'halfling', name: 'Halfling', de: 'Halbling', hp: 6, size: 'small', speedFt: 25,
    boosts: ['dex', 'wis', 'free'], flaws: ['str'],
    vision: 'normal', languages: ['Common', 'Halfling'], traits: ['halfling', 'humanoid'],
    summary: 'Scharfe Wahrnehmung (Keen Eyes) und legendäres Glück.',
  },
  orc: {
    id: 'orc', name: 'Orc', de: 'Ork', hp: 10, size: 'medium', speedFt: 25,
    boosts: ['free', 'free'], flaws: [],
    vision: 'darkvision', languages: ['Common', 'Orcish'], traits: ['orc', 'humanoid'],
    summary: 'Remaster Core Ancestry mit 10 HP, Darkvision und unbändiger Zähigkeit.',
  },
  leshy: {
    id: 'leshy', name: 'Leshy', de: 'Leshy', hp: 8, size: 'small', speedFt: 25,
    boosts: ['con', 'wis', 'free'], flaws: ['int'],
    vision: 'low-light', languages: ['Common', 'Fey'], traits: ['leshy', 'plant'],
    summary: 'Lebendige Naturgeister (Plant-Trait) mit Photosynthese-Heilung.',
  },
  catfolk: {
    id: 'catfolk', name: 'Catfolk (Amurrun)', de: 'Katzenmensch', hp: 8, size: 'medium', speedFt: 25,
    boosts: ['dex', 'cha', 'free'], flaws: ['wis'],
    vision: 'low-light', languages: ['Common', 'Amurrun'], traits: ['catfolk', 'humanoid'],
    summary: 'Geschmeidige Jäger, die Stürze abfedern (Land on Your Feet).',
  },
  kobold: {
    id: 'kobold', name: 'Kobold', de: 'Kobold', hp: 6, size: 'small', speedFt: 25,
    boosts: ['dex', 'cha', 'free'], flaws: ['con'],
    vision: 'darkvision', languages: ['Common', 'Draconic'], traits: ['kobold', 'humanoid'],
    summary: 'Clevere Fallensteller mit drakonischem Erbe.',
  },
  lizardfolk: {
    id: 'lizardfolk', name: 'Lizardfolk (Iruxi)', de: 'Echsenmensch', hp: 8, size: 'medium', speedFt: 25,
    boosts: ['str', 'wis', 'free'], flaws: ['int'],
    vision: 'normal', languages: ['Common', 'Iruxi'], traits: ['lizardfolk', 'humanoid'],
    summary: 'Kräftige Amphibien mit natürlichen Klauen (1d4 slashing).',
  },
  tengu: {
    id: 'tengu', name: 'Tengu', de: 'Tengu', hp: 6, size: 'medium', speedFt: 25,
    boosts: ['dex', 'free'], flaws: [],
    vision: 'low-light', languages: ['Common', 'Tengu'], traits: ['tengu', 'humanoid'],
    summary: 'Krähenartige Schwertmeister mit scharfem Schnabel (1d6 piercing) — KARASU-Liebling!',
  },
  hobgoblin: {
    id: 'hobgoblin', name: 'Hobgoblin', de: 'Hobgoblin', hp: 8, size: 'medium', speedFt: 25,
    boosts: ['con', 'int', 'free'], flaws: ['wis'],
    vision: 'darkvision', languages: ['Common', 'Goblin'], traits: ['hobgoblin', 'humanoid'],
    summary: 'Disziplinierte Taktiker mit eiserner Kampfausbildung.',
  },
  ratfolk: {
    id: 'ratfolk', name: 'Ratfolk (Ysoki)', de: 'Rattenmensch', hp: 6, size: 'small', speedFt: 25,
    boosts: ['dex', 'int', 'free'], flaws: ['str'],
    vision: 'low-light', languages: ['Common', 'Ysoki'], traits: ['ratfolk', 'humanoid'],
    summary: 'Einfallsreiche Händler und Tüftler mit Backentaschen.',
  },
  fetchling: {
    id: 'fetchling', name: 'Fetchling (Kayal)', de: 'Schattengeborener', hp: 8, size: 'medium', speedFt: 25,
    boosts: ['dex', 'free'], flaws: [],
    vision: 'darkvision', languages: ['Common', 'Shadowtongue'], traits: ['fetchling', 'humanoid'],
    summary: 'Wesen der Schattenebene mit meisterhafter Tarnung.',
  },
  kitsune: {
    id: 'kitsune', name: 'Kitsune', de: 'Kitsune', hp: 8, size: 'medium', speedFt: 25,
    boosts: ['cha', 'free'], flaws: [],
    vision: 'low-light', languages: ['Common'], traits: ['kitsune', 'humanoid'],
    summary: 'Charismatische Gestaltwandler mit Fuchs-Form und Illusionen.',
  },
});

/** Ancestry-specific Heritages — STRICTLY bound via ancestryId */
export const HERITAGES = Object.freeze({
  'skilled-human': { id: 'skilled-human', ancestryId: 'human', name: 'Skilled Heritage', de: 'Begabtes Erbe', grantsFreeSkill: true, summary: '+1 zusätzlicher Trained Skill (wird auf Stufe 5 Expert).' },
  'versatile-human': { id: 'versatile-human', ancestryId: 'human', name: 'Versatile Heritage', de: 'Vielseitiges Erbe', grantsGeneralFeatL1: true, summary: '+1 zusätzliches General Feat auf Stufe 1.' },
  'wintertouched-human': { id: 'wintertouched-human', ancestryId: 'human', name: 'Wintertouched Human', de: 'Winterberührt', resistance: { cold: 'halfLevelMin1' }, summary: 'Kälteresistenz (min. 1 / halbe Stufe).' },

  'cavern-elf': { id: 'cavern-elf', ancestryId: 'elf', name: 'Cavern Elf', de: 'Höhlenelf', vision: 'darkvision', summary: 'Erhält vollwertige Darkvision.' },
  'whisper-elf': { id: 'whisper-elf', ancestryId: 'elf', name: 'Whisper Elf', de: 'Flüsterelf', summary: '+2 Circumstance auf Seek gegen versteckte Gegner.' },
  'woodland-elf': { id: 'woodland-elf', ancestryId: 'elf', name: 'Woodland Elf', de: 'Waldelf', summary: 'Bessere Deckung und Klettern im Wald.' },

  'ancient-blooded-dwarf': { id: 'ancient-blooded-dwarf', ancestryId: 'dwarf', name: 'Ancient-Blooded Dwarf', de: 'Altblütiger Zwerg', summary: 'Reaktion Call on Ancient Blood (+1 Circumstance gegen Magie).' },
  'forge-dwarf': { id: 'forge-dwarf', ancestryId: 'dwarf', name: 'Forge Dwarf', de: 'Schmiedezwerg', resistance: { fire: 'halfLevelMin1' }, summary: 'Feuerresistenz (halbe Stufe, min. 1).' },
  'rock-dwarf': { id: 'rock-dwarf', ancestryId: 'dwarf', name: 'Rock Dwarf', de: 'Felsenzwerg', summary: '+2 Circumstance gegen Shove und Trip.' },

  'fey-touched-gnome': { id: 'fey-touched-gnome', ancestryId: 'gnome', name: 'Fey-Touched Gnome', de: 'Feenberührter Gnom', summary: 'Erhält 1 Primal Cantrip.' },
  'umbral-gnome': { id: 'umbral-gnome', ancestryId: 'gnome', name: 'Umbral Gnome', de: 'Schattengnom', vision: 'darkvision', summary: 'Erhält Darkvision.' },

  'charhide-goblin': { id: 'charhide-goblin', ancestryId: 'goblin', name: 'Charhide Goblin', de: 'Brandhaut-Goblin', resistance: { fire: 'halfLevelMin1' }, summary: 'Feuerresistenz + leichterer Flat Check gegen brennenden Schaden.' },
  'unbreakable-goblin': { id: 'unbreakable-goblin', ancestryId: 'goblin', name: 'Unbreakable Goblin', de: 'Unzerbrechlicher Goblin', hpBonus: 4, summary: 'Basis-HP steigt von 6 auf 10 HP!' },

  'gutsy-halfling': { id: 'gutsy-halfling', ancestryId: 'halfling', name: 'Gutsy Halfling', de: 'Mutiger Halbling', summary: 'Erfolg gegen Emotion/Fear-Effekte wird zu Kritischem Erfolg.' },
  'twilight-halfling': { id: 'twilight-halfling', ancestryId: 'halfling', name: 'Twilight Halfling', de: 'Dämmerungshalbling', vision: 'low-light', summary: 'Erhält Low-Light Vision.' },

  'badlands-orc': { id: 'badlands-orc', ancestryId: 'orc', name: 'Badlands Orc', de: 'Ödland-Ork', summary: 'Hustle-Ausdauer und Hitzeresistenz.' },
  'hold-scarred-orc': { id: 'hold-scarred-orc', ancestryId: 'orc', name: 'Hold-Scarred Orc', de: 'Festungs-Ork', hpBonus: 2, summary: '12 Basis-HP und Diehard General Feat.' },

  'leaf-leshy': { id: 'leaf-leshy', ancestryId: 'leshy', name: 'Leaf Leshy', de: 'Blatt-Leshy', summary: 'Nimmt keinen Fallschaden durch sanftes Gleiten.' },
  'fungus-leshy': { id: 'fungus-leshy', ancestryId: 'leshy', name: 'Fungus Leshy', de: 'Pilz-Leshy', vision: 'darkvision', summary: 'Erhält Darkvision.' },

  'clawed-catfolk': { id: 'clawed-catfolk', ancestryId: 'catfolk', name: 'Clawed Catfolk', de: 'Krallen-Katzenmensch', summary: 'Unbewaffnete Klauen (1d6 slashing, Agile, Finesse).' },
  'nine-lives-catfolk': { id: 'nine-lives-catfolk', ancestryId: 'catfolk', name: 'Nine Lives Catfolk', de: 'Neun-Leben-Katzenmensch', summary: 'Bei 0 HP durch Crit nur Dying 1 statt Dying 2.' },

  'dragonscaled-kobold': { id: 'dragonscaled-kobold', ancestryId: 'kobold', name: 'Dragonscaled Kobold', de: 'Drachenschuppen-Kobold', resistance: { fire: 'halfLevelMin1' }, summary: 'Elementar-Resistenz passend zum Drachenerbe.' },
  'spellscale-kobold': { id: 'spellscale-kobold', ancestryId: 'kobold', name: 'Spellscale Kobold', de: 'Zauberschuppen-Kobold', summary: '1 Arcane Cantrip angeboren.' },

  'cliffscale-lizardfolk': { id: 'cliffscale-lizardfolk', ancestryId: 'lizardfolk', name: 'Cliffscale Lizardfolk', de: 'Kliffschuppen-Echse', summary: 'Natürliche Kletterfähigkeit (Combat Climber).' },
  'wetlander-lizardfolk': { id: 'wetlander-lizardfolk', ancestryId: 'lizardfolk', name: 'Wetlander Lizardfolk', de: 'Sumpf-Echse', summary: '15 ft Swim Speed.' },

  'stormtossed-tengu': { id: 'stormtossed-tengu', ancestryId: 'tengu', name: 'Stormtossed Tengu', de: 'Sturm-Tengu', resistance: { electricity: 'halfLevelMin1' }, summary: 'Elektrizitätsresistenz + kein Malus bei Sturm.' },
  'skyborn-tengu': { id: 'skyborn-tengu', ancestryId: 'tengu', name: 'Skyborn Tengu', de: 'Himmels-Tengu', summary: 'Kein Fallschaden durch Federgleiten.' },

  'warmarch-hobgoblin': { id: 'warmarch-hobgoblin', ancestryId: 'hobgoblin', name: 'Warmarch Hobgoblin', de: 'Kriegsmarsch-Hobgoblin', summary: 'Immun gegen einfache Erschöpfung bei Gewaltmärschen.' },
  'smokeworker-hobgoblin': { id: 'smokeworker-hobgoblin', ancestryId: 'hobgoblin', name: 'Smokeworker Hobgoblin', de: 'Rauchwerker-Hobgoblin', resistance: { fire: 'halfLevelMin1' }, summary: 'Feuerresistenz + Sicht durch Rauch.' },

  'deep-rat': { id: 'deep-rat', ancestryId: 'ratfolk', name: 'Deep Rat', de: 'Tiefenratte', vision: 'darkvision', summary: 'Erhält Darkvision.' },
  'shadow-rat': { id: 'shadow-rat', ancestryId: 'ratfolk', name: 'Shadow Rat', de: 'Schattenratte', summary: 'Gegner erhalten bei Seek im Halbdunkel -2.' },

  'bright-fetchling': { id: 'bright-fetchling', ancestryId: 'fetchling', name: 'Bright Fetchling', de: 'Licht-Schattengeborener', summary: 'Angeborene Licht- & Tanzende-Lichter-Zauber.' },
  'liminal-fetchling': { id: 'liminal-fetchling', ancestryId: 'fetchling', name: 'Liminal Fetchling', de: 'Grenzgänger-Fetchling', summary: '+1 Circumstance auf Undetected/Hidden-Aufdeckung.' },

  'celestial-envoy-kitsune': { id: 'celestial-envoy-kitsune', ancestryId: 'kitsune', name: 'Celestial Envoy Kitsune', de: 'Himmlischer Kitsune', summary: 'Angeborener Divine Cantrip & heilige Aura.' },
  'dark-fields-kitsune': { id: 'dark-fields-kitsune', ancestryId: 'kitsune', name: 'Dark Fields Kitsune', de: 'Schattenfeld-Kitsune', summary: 'Erhält Invigorating Fear bei Demoralize.' },
});

/** Versatile Heritages — Legal for ANY Ancestry */
export const VERSATILE_HERITAGES = Object.freeze({
  nephilim: { id: 'nephilim', versatile: true, name: 'Nephilim (Versatile)', de: 'Nephilim (Vielseitig)', vision: 'low-light', traits: ['nephilim'], summary: 'Remaster-Erbe himmlischer oder infernaler Abstammung.' },
  changeling: { id: 'changeling', versatile: true, name: 'Changeling (Versatile)', de: 'Wechselbalg (Vielseitig)', vision: 'low-light', traits: ['changeling'], summary: 'Kind einer Hexe mit einem heterochromatischen Auge.' },
  dhampir: { id: 'dhampir', versatile: true, name: 'Dhampir (Versatile)', de: 'Dhampir (Vielseitig)', vision: 'low-light', traits: ['dhampir'], voidHealing: true, summary: 'Halbvampir mit Void Healing (statt Vitality).' },
  duskwalker: { id: 'duskwalker', versatile: true, name: 'Duskwalker (Versatile)', de: 'Dämmerungswandler (Vielseitig)', vision: 'darkvision', traits: ['duskwalker'], summary: 'Wiedergeborene Seele der Psychopomps mit Darkvision.' },
  beastkin: { id: 'beastkin', versatile: true, name: 'Beastkin (Versatile)', de: 'Bestienblut (Vielseitig)', traits: ['beastkin'], summary: 'Hybrid-Gestalt mit Biss-Angriff (1d4 piercing).' },
  aiuvarin: { id: 'aiuvarin', versatile: true, name: 'Aiuvarin / Half-Elf (Versatile)', de: 'Aiuvarin / Halbelf (Vielseitig)', vision: 'low-light', traits: ['elf', 'aiuvarin'], summary: 'Zugang zu Elfen-Ancestry-Feats & Low-Light Vision.' },
  dromaar: { id: 'dromaar', versatile: true, name: 'Dromaar / Half-Orc (Versatile)', de: 'Dromaar / Halbork (Vielseitig)', vision: 'low-light', traits: ['orc', 'dromaar'], summary: 'Zugang zu Ork-Ancestry-Feats & Low-Light Vision.' },
});

export function getAncestryById(id) {
  return ANCESTRIES[id] || null;
}

export function getHeritageById(id) {
  return HERITAGES[id] || VERSATILE_HERITAGES[id] || null;
}

/** Strict non-overlapping Heritage-to-Ancestry check (prevents e.g. Hobgoblin taking Goblin heritage!) */
export function isHeritageValidForAncestry(heritageId, ancestryId) {
  if (!heritageId || !ancestryId || !ANCESTRIES[ancestryId]) return false;
  if (VERSATILE_HERITAGES[heritageId]) return true;
  const h = HERITAGES[heritageId];
  return Boolean(h && h.ancestryId === ancestryId);
}

export function getLegalHeritagesForAncestry(ancestryId) {
  if (!ANCESTRIES[ancestryId]) return [];
  const specific = Object.values(HERITAGES).filter((h) => h.ancestryId === ancestryId);
  return [...specific, ...Object.values(VERSATILE_HERITAGES)];
}

export function resolveVision(ancestryId, heritageId) {
  const rank = { normal: 0, 'low-light': 1, darkvision: 2, 'greater-darkvision': 3 };
  const anc = ANCESTRIES[ancestryId];
  const her = getHeritageById(heritageId);
  let best = anc?.vision || 'normal';
  if (her?.vision && (rank[her.vision] ?? 0) > (rank[best] ?? 0)) {
    best = her.vision;
  }
  return best;
}

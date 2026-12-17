/**
 * AETHERFALL // Pathfinder 2E (Remaster) Backgrounds Catalog (32 Backgrounds)
 * Each grants 2 Attribute Boosts (1 restricted choice + 1 free), 1 Trained Skill,
 * 1 Trained Lore Skill, and 1 Level-1 Skill Feat.
 */

export const BACKGROUNDS = Object.freeze({
  acolyte: { id: 'acolyte', name: 'Acolyte', de: 'Akolyth', boostOptions: ['int', 'wis'], skill: 'religion', lore: 'Scribing Lore', skillFeat: 'student-of-the-canon', summary: 'Klosterausbildung in Theologie und heiligen Schriften.' },
  acrobat: { id: 'acrobat', name: 'Acrobat', de: 'Akrobat', boostOptions: ['str', 'dex'], skill: 'acrobatics', lore: 'Circus Lore', skillFeat: 'steady-balance', summary: 'Jahrelanges Training auf dem Hochseil und in Arenen.' },
  artisan: { id: 'artisan', name: 'Artisan', de: 'Handwerker', boostOptions: ['str', 'int'], skill: 'crafting', lore: 'Guild Lore', skillFeat: 'specialty-crafting', summary: 'Meisterhafte Lehre in einer angesehenen Handwerksgilde.' },
  artist: { id: 'artist', name: 'Artist', de: 'Künstler', boostOptions: ['dex', 'cha'], skill: 'crafting', lore: 'Art Lore', skillFeat: 'specialty-crafting', summary: 'Schöpfer feiner Kunstwerke mit scharfem Auge für Details.' },
  bandit: { id: 'bandit', name: 'Bandit', de: 'Bandit', boostOptions: ['dex', 'cha'], skill: 'intimidation', lore: 'Underworld Lore', skillFeat: 'group-coercion', summary: 'Überlebenskünstler der Grenzlande und Schattenpfade.' },
  barkeep: { id: 'barkeep', name: 'Barkeep', de: 'Schankwirt', boostOptions: ['con', 'cha'], skill: 'diplomacy', lore: 'Alcohol Lore', skillFeat: 'hobnobber', summary: 'Kennt jedes Gerücht in der Taverne und beruhigt jede Schlägerei.' },
  blacksmith: { id: 'blacksmith', name: 'Blacksmith', de: 'Schmied', boostOptions: ['str', 'int'], skill: 'crafting', lore: 'Smithing Lore', skillFeat: 'quick-repair', summary: 'Repariert Rüstungen und Schilde im Handumdrehen.' },
  bounty_hunter: { id: 'bounty_hunter', name: 'Bounty Hunter', de: 'Kopfgeldjäger', boostOptions: ['str', 'wis'], skill: 'survival', lore: 'Legal Lore', skillFeat: 'experienced-tracker', summary: 'Spürt Gesuchte über Kontinente hinweg auf.' },
  charlatan: { id: 'charlatan', name: 'Charlatan', de: 'Scharlatan', boostOptions: ['int', 'cha'], skill: 'deception', lore: 'Underworld Lore', skillFeat: 'charming-liar', summary: 'Verkauft falsche Wunder und gewinnt dabei Freunde.' },
  criminal: { id: 'criminal', name: 'Criminal', de: 'Krimineller', boostOptions: ['dex', 'int'], skill: 'stealth', lore: 'Underworld Lore', skillFeat: 'experienced-smuggler', summary: 'Geschult in Einbruch, Schmuggel und lautlosem Verschwinden.' },
  detective: { id: 'detective', name: 'Detective', de: 'Detektiv', boostOptions: ['int', 'wis'], skill: 'society', lore: 'Underworld Lore', skillFeat: 'streetwise', summary: 'Löst Mysterien durch scharfe Beobachtung und Kontakte.' },
  emissary: { id: 'emissary', name: 'Emissary', de: 'Gesandter', boostOptions: ['int', 'cha'], skill: 'society', lore: 'Politics Lore', skillFeat: 'multilingual', summary: 'Diplomat zwischen Königreichen und Handelsstädten.' },
  entertainer: { id: 'entertainer', name: 'Entertainer', de: 'Unterhaltungskünstler', boostOptions: ['dex', 'cha'], skill: 'performance', lore: 'Theater Lore', skillFeat: 'fascinating-performance', summary: 'Fesselt ganze Tavernen und Höfe mit Darbietungen.' },
  farmhand: { id: 'farmhand', name: 'Farmhand', de: 'Bauernhelfer', boostOptions: ['con', 'wis'], skill: 'athletics', lore: 'Farming Lore', skillFeat: 'assurance-athletics', summary: 'Harte körperliche Arbeit stählte Ausdauer und Kraft.' },
  field_medic: { id: 'field_medic', name: 'Field Medic', de: 'Feldsanitäter', boostOptions: ['con', 'wis'], skill: 'medicine', lore: 'Warfare Lore', skillFeat: 'battle-medicine', summary: 'Rettet Kameraden mitten im Gefecht mit Battle Medicine!' },
  fortune_teller: { id: 'fortune_teller', name: 'Fortune Teller', de: 'Wahrsager', boostOptions: ['int', 'cha'], skill: 'occultism', lore: 'Fortune-Telling Lore', skillFeat: 'oddity-identification', summary: 'Liest Omen, Sterne und verborgene arkane Muster.' },
  gambler: { id: 'gambler', name: 'Gambler', de: 'Spieler', boostOptions: ['dex', 'cha'], skill: 'deception', lore: 'Games Lore', skillFeat: 'lie-to-me', summary: 'Durchschaut jeden Bluff am Spieltisch.' },
  gladiator: { id: 'gladiator', name: 'Gladiator', de: 'Gladiator', boostOptions: ['str', 'cha'], skill: 'performance', lore: 'Gladiatorial Lore', skillFeat: 'impressive-performance', summary: 'Kämpft zur Begeisterung tobender Arenen.' },
  guard: { id: 'guard', name: 'Guard', de: 'Stadtwache', boostOptions: ['str', 'cha'], skill: 'intimidation', lore: 'Legal Lore', skillFeat: 'quick-coercion', summary: 'Hält Ordnung auf den Straßen und an den Stadttoren.' },
  herbalist: { id: 'herbalist', name: 'Herbalist', de: 'Kräuterkundiger', boostOptions: ['con', 'wis'], skill: 'nature', lore: 'Herbalism Lore', skillFeat: 'natural-medicine', summary: 'Heilt Wunden mit Wildkräutern und Nature-Wissen.' },
  hermit: { id: 'hermit', name: 'Hermit', de: 'Einsiedler', boostOptions: ['con', 'int'], skill: 'nature', lore: 'Wilderness Lore', skillFeat: 'dubious-knowledge', summary: 'Lebte fern der Zivilisation und sammelte tiefes Wissen.' },
  hunter: { id: 'hunter', name: 'Hunter', de: 'Jäger', boostOptions: ['dex', 'wis'], skill: 'survival', lore: 'Tanning Lore', skillFeat: 'survey-wildlife', summary: 'Meister des Fährtenlesens in tiefen Wäldern.' },
  merchant: { id: 'merchant', name: 'Merchant', de: 'Kaufmann', boostOptions: ['int', 'cha'], skill: 'diplomacy', lore: 'Mercantile Lore', skillFeat: 'bargain-hunter', summary: 'Handelsprofi für Auktionshäuser, Karawanen und beste Preise!' },
  miner: { id: 'miner', name: 'Miner', de: 'Bergarbeiter', boostOptions: ['str', 'wis'], skill: 'survival', lore: 'Mining Lore', skillFeat: 'terrain-expertise', summary: 'Kennt unterirdische Tunnel, Erzadern und Gefahren.' },
  noble: { id: 'noble', name: 'Noble', de: 'Adeliger', boostOptions: ['int', 'cha'], skill: 'society', lore: 'Heraldry Lore', skillFeat: 'courtly-graces', summary: 'Aufgewachsen an fürstlichen Höfen mit Etikette und Einfluss.' },
  nomad: { id: 'nomad', name: 'Nomad', de: 'Nomade', boostOptions: ['con', 'wis'], skill: 'survival', lore: 'Desert Lore', skillFeat: 'assurance-survival', summary: 'Rastloser Reisender endloser Steppen und Handelsrouten.' },
  sailor: { id: 'sailor', name: 'Sailor', de: 'Seemann', boostOptions: ['str', 'dex'], skill: 'athletics', lore: 'Sailing Lore', skillFeat: 'underwater-marauder', summary: 'Erfahren auf hoher See, in Takelage und Entergefechten.' },
  scholar: { id: 'scholar', name: 'Scholar', de: 'Gelehrter', boostOptions: ['int', 'wis'], skill: 'arcana', lore: 'Academia Lore', skillFeat: 'assurance-arcana', summary: 'Jahrelange Studien in großen Bibliotheken und Akademien.' },
  scout: { id: 'scout', name: 'Scout', de: 'Kundschafter', boostOptions: ['dex', 'wis'], skill: 'survival', lore: 'Terrain Lore', skillFeat: 'forager', summary: 'Erkundet feindliches Gebiet ungesehen vor der Truppe.' },
  street_urchin: { id: 'street_urchin', name: 'Street Urchin', de: 'Straßenkind', boostOptions: ['dex', 'con'], skill: 'thievery', lore: 'City Lore', skillFeat: 'pickpocket', summary: 'Überlebte in den Gassen durch flinke Finger und Instinkt.' },
  tinker: { id: 'tinker', name: 'Tinker', de: 'Tüftler', boostOptions: ['dex', 'int'], skill: 'crafting', lore: 'Engineering Lore', skillFeat: 'specialty-crafting', summary: 'Konstruiert Uhrwerke, Fallen und mechanische Wunder.' },
  warrior: { id: 'warrior', name: 'Warrior', de: 'Krieger', boostOptions: ['str', 'con'], skill: 'intimidation', lore: 'Warfare Lore', skillFeat: 'intimidating-glare', summary: 'Veteran zahlreicher Schlachten mit durchdringendem Blick.' },
});

export function getBackgroundById(id) {
  return BACKGROUNDS[id] || null;
}

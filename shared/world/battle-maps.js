/**
 * AETHERFALL // 5 Pre-Generated Gridless Test Battle Maps (in exact Feet)
 * + WorldPack v1 Campaign Swapper Schema ("Kumpel-Karte" custom image & story importer/exporter)
 */

export const TEST_BATTLE_MAPS = Object.freeze({
  oakhaven_square: {
    id: 'oakhaven_square',
    name: 'Oakhaven Tavern & Town Square',
    de: 'Oakhaven Taverne & Marktplatz',
    theme: 'town',
    widthFt: 140,
    heightFt: 100,
    ambientLight: 'bright',
    settlementLevel: 4,
    isTradeHub: true,
    safeSpawn: { x: 42, y: 52 },
    backgroundColor: '#262b22',
    description: 'Zentraler MMO-Treffpunkt mit Taverne, NPC-Händler, Marktbrett, Türen, Fenstern und Brunnen.',
    walls: [
      // Tavern Building (North-West)
      { id: 'w-tav-n', x1: 12, y1: 12, x2: 62, y2: 12, type: 'wall' },
      { id: 'w-tav-w', x1: 12, y1: 12, x2: 12, y2: 42, type: 'wall' },
      { id: 'w-tav-e', x1: 62, y1: 12, x2: 62, y2: 42, type: 'wall' },
      { id: 'w-tav-s1', x1: 12, y1: 42, x2: 32, y2: 42, type: 'wall' },
      { id: 'd-tav-main', x1: 32, y1: 42, x2: 40, y2: 42, type: 'door', open: true },
      { id: 'w-tav-win', x1: 40, y1: 42, x2: 50, y2: 42, type: 'window' },
      { id: 'w-tav-s2', x1: 50, y1: 42, x2: 62, y2: 42, type: 'wall' },
      // Smithy / Market Hall (East)
      { id: 'w-sm-n', x1: 92, y1: 14, x2: 128, y2: 14, type: 'wall' },
      { id: 'w-sm-e', x1: 128, y1: 14, x2: 128, y2: 48, type: 'wall' },
      { id: 'w-sm-s', x1: 92, y1: 48, x2: 128, y2: 48, type: 'wall' },
      { id: 'w-sm-w1', x1: 92, y1: 14, x2: 92, y2: 26, type: 'wall' },
      { id: 'd-sm-door', x1: 92, y1: 26, x2: 92, y2: 34, type: 'door', open: false },
      { id: 'w-sm-w2', x1: 92, y1: 34, x2: 92, y2: 48, type: 'wall' },
    ],
    lights: [
      { id: 'l-hearth', x: 22, y: 24, brightFt: 25, dimFt: 45, color: '#ffae42' },
      { id: 'l-fountain', x: 70, y: 60, brightFt: 35, dimFt: 55, color: '#ffe5a3' },
      { id: 'l-forge', x: 118, y: 28, brightFt: 20, dimFt: 35, color: '#ff6d3a' },
    ],
    terrainZones: [
      { id: 'tz-cobble', label: 'Marktplatz', kind: 'road', shape: 'rect', x: 20, y: 46, w: 96, h: 40, color: 'rgba(130, 122, 108, 0.35)' },
      { id: 'tz-tavfloor', label: 'Taverne "Zum Raben"', kind: 'floor', shape: 'rect', x: 12, y: 12, w: 50, h: 30, color: 'rgba(120, 82, 48, 0.55)' },
      { id: 'tz-smithy', label: 'Runenschmiede', kind: 'floor', shape: 'rect', x: 92, y: 14, w: 36, h: 34, color: 'rgba(95, 86, 82, 0.55)' },
      { id: 'tz-fountain', label: 'Stadtbrunnen', kind: 'difficult', shape: 'circle', x: 70, y: 62, r: 8, color: 'rgba(46, 134, 193, 0.55)' },
    ],
    npcs: [
      { id: 'npc-innkeeper', name: 'Bram (Wirt & Questgeber)', x: 28, y: 24, color: '#f5cf7b', role: 'quest' },
      { id: 'npc-merchant-oak', name: 'Lyra (Händlerin L4)', x: 86, y: 56, color: '#22d3ee', role: 'merchant', settlementLevel: 4 },
    ],
    pins: [
      { id: 'pin-tavern', title: 'Taverne "Zum Raben"', x: 36, y: 26, journalId: 'journal-oakhaven' },
      { id: 'pin-board', title: 'Auktions- & Auftragsbrett', x: 78, y: 48, journalId: 'journal-economy' },
    ],
  },

  whispering_woods: {
    id: 'whispering_woods',
    name: 'Whispering Woods Goblin Ambush',
    de: 'Flüsterwald Goblin-Hinterhalt',
    theme: 'forest',
    widthFt: 160,
    heightFt: 120,
    ambientLight: 'bright',
    settlementLevel: 2,
    safeSpawn: { x: 26, y: 60 },
    backgroundColor: '#1b2b1a',
    description: 'Waldstraße mit Brücke über einen reißenden Bach (Difficult Terrain), Felsen (Cover) und Goblin-Hinterhalt.',
    walls: [
      // Boulders & Thick Trees (line-of-sight & cover blockers)
      { id: 'w-rock1', x1: 52, y1: 30, x2: 64, y2: 34, type: 'wall' },
      { id: 'w-rock2', x1: 64, y1: 34, x2: 58, y2: 44, type: 'wall' },
      { id: 'w-rock3', x1: 96, y1: 72, x2: 112, y2: 76, type: 'wall' },
      { id: 'w-log1',  x1: 102, y1: 32, x2: 118, y2: 46, type: 'wall' },
      { id: 'w-cliff', x1: 40, y1: 96, x2: 78, y2: 96, type: 'wall' },
    ],
    lights: [
      { id: 'l-campfire', x: 126, y: 54, brightFt: 20, dimFt: 40, color: '#ff8a3d' },
    ],
    terrainZones: [
      { id: 'tz-road', label: 'Waldstraße', kind: 'road', shape: 'rect', x: 0, y: 52, w: 160, h: 16, color: 'rgba(138, 114, 82, 0.42)' },
      { id: 'tz-river', label: 'Wildbach (Difficult Terrain)', kind: 'difficult', shape: 'rect', x: 74, y: 0, w: 14, h: 120, color: 'rgba(34, 116, 165, 0.55)' },
      { id: 'tz-bridge', label: 'Holzbrücke', kind: 'floor', shape: 'rect', x: 72, y: 51, w: 18, h: 18, color: 'rgba(142, 98, 56, 0.85)' },
      { id: 'tz-brush1', label: 'Dichtes Unterholz', kind: 'difficult', shape: 'circle', x: 46, y: 24, r: 14, color: 'rgba(22, 85, 36, 0.55)' },
      { id: 'tz-brush2', label: 'Dichtes Unterholz', kind: 'difficult', shape: 'circle', x: 116, y: 88, r: 16, color: 'rgba(22, 85, 36, 0.55)' },
    ],
    npcs: [
      { id: 'sp-gob1', name: 'Goblin Warrior', creatureId: 'goblin-warrior', x: 106, y: 48, color: '#4caf50', role: 'enemy' },
      { id: 'sp-gob2', name: 'Goblin Pyro', creatureId: 'goblin-pyro', x: 122, y: 62, color: '#ff7043', role: 'enemy' },
      { id: 'sp-gob3', name: 'Goblin Commando', creatureId: 'goblin-commando', x: 112, y: 68, color: '#66bb6a', role: 'enemy' },
    ],
    pins: [
      { id: 'pin-ambush', title: 'Überfallene Karawane', x: 82, y: 60, journalId: 'journal-woods' },
    ],
  },

  sunken_ossuary: {
    id: 'sunken_ossuary',
    name: 'Sunken Ossuary Crypt',
    de: 'Versunkene Beinhaus-Krypta',
    theme: 'dungeon',
    widthFt: 150,
    heightFt: 120,
    ambientLight: 'dark',
    settlementLevel: 1,
    safeSpawn: { x: 24, y: 60 },
    backgroundColor: '#10121a',
    description: 'Stockfinsterer Dungeon mit geschlossenen Türen, Fackeln (Darkvision/FoW Test!) und Untoten.',
    walls: [
      // Outer Dungeon Walls
      { id: 'w-cry-n', x1: 10, y1: 14, x2: 140, y2: 14, type: 'wall' },
      { id: 'w-cry-s', x1: 10, y1: 106, x2: 140, y2: 106, type: 'wall' },
      { id: 'w-cry-w', x1: 10, y1: 14, x2: 10, y2: 106, type: 'wall' },
      { id: 'w-cry-e', x1: 140, y1: 14, x2: 140, y2: 106, type: 'wall' },
      // Inner Hall Partition + Door
      { id: 'w-cry-m1', x1: 54, y1: 14, x2: 54, y2: 52, type: 'wall' },
      { id: 'd-cry-1',  x1: 54, y1: 52, x2: 54, y2: 66, type: 'door', open: false },
      { id: 'w-cry-m2', x1: 54, y1: 66, x2: 54, y2: 106, type: 'wall' },
      // Inner Sanctum Partition + Secret Door
      { id: 'w-cry-m3', x1: 102, y1: 14, x2: 102, y2: 46, type: 'wall' },
      { id: 'd-cry-2',  x1: 102, y1: 46, x2: 102, y2: 60, type: 'door', open: false },
      { id: 'w-cry-m4', x1: 102, y1: 60, x2: 102, y2: 106, type: 'wall' },
    ],
    lights: [
      { id: 'l-entry-torch', x: 24, y: 52, brightFt: 20, dimFt: 40, color: '#ff9e44' },
      { id: 'l-altar-void', x: 122, y: 60, brightFt: 15, dimFt: 30, color: '#9b6bff' },
    ],
    terrainZones: [
      { id: 'tz-crypt-floor', label: 'Steinfliesen', kind: 'floor', shape: 'rect', x: 10, y: 14, w: 130, h: 92, color: 'rgba(42, 47, 64, 0.55)' },
      { id: 'tz-void-circle', label: 'Nekrotischer Runenkreis (Hazard)', kind: 'hazard', shape: 'circle', x: 80, y: 60, r: 10, color: 'rgba(155, 107, 255, 0.35)' },
    ],
    npcs: [
      { id: 'sp-skel1', name: 'Skeleton Guard A', creatureId: 'skeleton-guard', x: 76, y: 42, color: '#cfd8dc', role: 'enemy' },
      { id: 'sp-skel2', name: 'Skeleton Guard B', creatureId: 'skeleton-guard', x: 76, y: 78, color: '#cfd8dc', role: 'enemy' },
      { id: 'sp-ghoul1', name: 'Crypt Ghoul', creatureId: 'ghoul', x: 120, y: 58, color: '#80cbc4', role: 'enemy' },
    ],
    pins: [
      { id: 'pin-ossuary', title: 'Altar der Vergessenen', x: 126, y: 60, journalId: 'journal-crypt' },
    ],
  },

  grand_bazaar: {
    id: 'grand_bazaar',
    name: 'Grand Caravan Trade Bazaar',
    de: 'Großer Karawanen-Handelsbasar',
    theme: 'bazaar',
    widthFt: 160,
    heightFt: 110,
    ambientLight: 'bright',
    settlementLevel: 8,
    isTradeHub: true,
    safeSpawn: { x: 40, y: 56 },
    backgroundColor: '#2d2419',
    description: 'Regionales Handelszentrum (Settlement Level 8) mit Auktionshaus, Runenschmied, Alchemie & Karawanen-Arbitrage.',
    walls: [
      { id: 'w-st1', x1: 24, y1: 20, x2: 52, y2: 20, type: 'wall' },
      { id: 'w-st2', x1: 68, y1: 20, x2: 96, y2: 20, type: 'wall' },
      { id: 'w-st3', x1: 112, y1: 20, x2: 140, y2: 20, type: 'wall' },
      { id: 'w-st4', x1: 24, y1: 86, x2: 52, y2: 86, type: 'wall' },
      { id: 'w-st5', x1: 112, y1: 86, x2: 140, y2: 86, type: 'wall' },
    ],
    lights: [
      { id: 'l-baz1', x: 80, y: 55, brightFt: 55, dimFt: 85, color: '#ffd98a' },
    ],
    terrainZones: [
      { id: 'tz-carpet', label: 'Auktions-Pavillon', kind: 'floor', shape: 'rect', x: 60, y: 38, w: 42, h: 34, color: 'rgba(180, 48, 60, 0.42)' },
      { id: 'tz-stalls-n', label: 'Händlerstände Nord', kind: 'floor', shape: 'rect', x: 20, y: 12, w: 124, h: 16, color: 'rgba(212, 166, 74, 0.25)' },
    ],
    npcs: [
      { id: 'npc-ah-master', name: 'Kaelen (Auktionsmeister L8)', x: 80, y: 48, color: '#f5cf7b', role: 'merchant', settlementLevel: 8 },
      { id: 'npc-runesmith', name: 'Thora (Runenschmiedin L8)', x: 124, y: 30, color: '#a855f7', role: 'merchant', settlementLevel: 8 },
      { id: 'npc-alchemist', name: 'Zix (Alchemist)', x: 38, y: 30, color: '#22c55e', role: 'merchant', settlementLevel: 6 },
    ],
    pins: [
      { id: 'pin-ah', title: 'Preisstatistiken & Auktionshaus', x: 80, y: 55, journalId: 'journal-economy' },
    ],
  },

  ironspire_arena: {
    id: 'ironspire_arena',
    name: 'Ironspire Tactical Combat Arena',
    de: 'Ironspire Taktik-Kampfarena',
    theme: 'arena',
    widthFt: 120,
    heightFt: 120,
    ambientLight: 'bright',
    settlementLevel: 10,
    safeSpawn: { x: 28, y: 60 },
    backgroundColor: '#241e1c',
    description: 'Spezielle Taktik-Arena mit 4 Deckungssäulen, Podest & Lavagitter — perfekt für PF2e-Kampfsimulationen & F3-Tests!',
    walls: [
      // 4 Tactical Cover Pillars (6x6 ft cross walls)
      { id: 'w-p1a', x1: 36, y1: 36, x2: 42, y2: 36, type: 'wall' },
      { id: 'w-p1b', x1: 36, y1: 36, x2: 36, y2: 42, type: 'wall' },
      { id: 'w-p2a', x1: 78, y1: 36, x2: 84, y2: 36, type: 'wall' },
      { id: 'w-p2b', x1: 84, y1: 36, x2: 84, y2: 42, type: 'wall' },
      { id: 'w-p3a', x1: 36, y1: 84, x2: 42, y2: 84, type: 'wall' },
      { id: 'w-p3b', x1: 36, y1: 78, x2: 36, y2: 84, type: 'wall' },
      { id: 'w-p4a', x1: 78, y1: 84, x2: 84, y2: 84, type: 'wall' },
      { id: 'w-p4b', x1: 84, y1: 78, x2: 84, y2: 84, type: 'wall' },
    ],
    lights: [
      { id: 'l-ar-1', x: 60, y: 60, brightFt: 55, dimFt: 75, color: '#ffd285' },
      { id: 'l-ar-lava', x: 60, y: 95, brightFt: 15, dimFt: 25, color: '#ff4500' },
    ],
    terrainZones: [
      { id: 'tz-sand', label: 'Kampfarena-Sand', kind: 'floor', shape: 'circle', x: 60, y: 60, r: 52, color: 'rgba(176, 146, 102, 0.25)' },
      { id: 'tz-podium', label: 'Erhöhtes Zentrum', kind: 'floor', shape: 'circle', x: 60, y: 60, r: 14, color: 'rgba(212, 166, 74, 0.22)' },
      { id: 'tz-lava', label: 'Lavagitter (Hazard 2d6 Fire)', kind: 'hazard', shape: 'circle', x: 60, y: 95, r: 10, color: 'rgba(239, 68, 68, 0.45)' },
    ],
    npcs: [
      { id: 'sp-arena-orc', name: 'Orc Champion', creatureId: 'orc-brute', x: 82, y: 60, color: '#558b2f', role: 'enemy' },
    ],
    pins: [
      { id: 'pin-arena', title: 'Arena-Regeln & Kampfsimulator', x: 60, y: 60, journalId: 'journal-arena' },
    ],
  },
});

export const DEFAULT_JOURNALS = Object.freeze({
  'journal-oakhaven': {
    id: 'journal-oakhaven',
    title: 'Chronik von Oakhaven & Welt-Einführung',
    category: 'Story',
    gmOnly: false,
    content: 'Willkommen in **Oakhaven**, dem Startknotenpunkt der Welt Aetherfall!\n\n- Sprich mit **Lyra** für Ausrüstung nach PF2e Settlement Level 4.\n- Nutze das **Auktionsbrett** für Preisstatistiken und Spieler-Handel.\n- Zoome heraus bis zum **3D-Globus (LOD 0)** oder springe direkt in die **Ironspire Combat Arena**.\n- Drücke **F3**, um das interaktive Debug- & Test-Labor zu öffnen!',
  },
  'journal-woods': {
    id: 'journal-woods',
    title: 'Der Flüsterwald-Hinterhalt',
    category: 'Quest',
    gmOnly: false,
    content: 'Eine Handelskarawane auf dem Weg zum Großen Basar wurde an der alten Holzbrücke von Goblins überfallen. Achte auf den **Wildbach (Difficult Terrain)** und nutze die Felsen als **Standard Cover (+2 AC)**!',
  },
  'journal-crypt': {
    id: 'journal-crypt',
    title: 'Das versunkene Beinhaus (Darkvision-Test)',
    category: 'Dungeon',
    gmOnly: false,
    content: 'Die Kammern hinter dem ersten Tor liegen in **völliger Dunkelheit**. Charaktere ohne Darkvision oder Fackel/Light-Cantrip erleiden Concealed-Checks. Vorsicht vor dem **Nekrotischen Runenkreis** in der Mittelhalle!',
  },
  'journal-economy': {
    id: 'journal-economy',
    title: 'Leitfaden: Pathfinder 2E Wirtschaft & Arbitrage',
    category: 'Economy',
    gmOnly: false,
    content: 'Aetherfall nutzt das originale **PF2e Währungs- & Handelssystem**:\n- `1 pp = 10 gp = 100 sp = 1.000 cp` (1.000 Münzen = 1 Bulk).\n- Standard-Items verkaufen NPCs für 50%, **Trade Goods** (Seide, Dawnsilver-Erz, Rubine) für **100%**!\n- Im **Auktionshaus** siehst du Live-OHLC-Charts, VWAP, Spread und Angebots-/Nachfrage-Verhältnisse.',
  },
  'journal-arena': {
    id: 'journal-arena',
    title: 'Ironspire Arena — Kampfsimulation & Tests',
    category: 'Combat',
    gmOnly: false,
    content: 'Teste hier die komplette **Pathfinder 2E 3-Aktionen-Ökonomie**:\n- Gridless Bewegung in **Feet (`ft`)**, automatisches **Flanking (Off-Guard)**, **MAP (0 / -5 / -10)**, **Shield Block**, **Zauber & AoE-Templates**, **Dying/Recovery** und **100x Monte-Carlo KI-Simulation**!',
  },
});

/** Validates a Buddy Campaign WorldPack v1 (.aetherpack.json) before Hot-Swap! */
export function validateWorldPack(pack) {
  const errors = [];
  if (!pack || typeof pack !== 'object') return { valid: false, errors: ['Leeres WorldPack.'] };
  if (!pack.name || String(pack.name).trim().length < 2) errors.push('WorldPack benötigt einen Namen.');
  if (!['procedural-seed', 'custom-image', 'hybrid'].includes(pack.mode)) {
    errors.push('WorldPack mode muss "procedural-seed", "custom-image" oder "hybrid" sein.');
  }
  if (pack.mode === 'custom-image' && !pack.imageUrl && !pack.imageDataUrl) {
    errors.push('Modus "custom-image" erfordert imageUrl oder imageDataUrl (PNG/JPG/WebP).');
  }
  if (pack.imageDataUrl && !/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(pack.imageDataUrl)) {
    errors.push('Nur PNG, JPEG oder WebP als Bild-Upload erlaubt (kein SVG aus Sicherheitsgründen).');
  }
  return { valid: errors.length === 0, errors };
}

export function getBattleMapById(id) {
  return TEST_BATTLE_MAPS[id] ? structuredClone(TEST_BATTLE_MAPS[id]) : null;
}

export function listBattleMaps() {
  return Object.values(TEST_BATTLE_MAPS).map((m) => structuredClone(m));
}

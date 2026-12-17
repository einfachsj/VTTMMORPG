/**
 * VTTMMORPG // Modular Paper-Doll & Blender-3D Token Renderer
 * Composites:
 *  1. Ancestry Body Shape & Portrait Art (Human, Elf, Dwarf, Orc, Tengu, etc.)
 *  2. Modular Character Creator Appearance Parts (Cloak, Outfit/Armor, Headgear, Weapon emblem, Aura)
 *  3. Real Blender 3D-Rendered Token Bezels:
 *     - Normal Render:  ./assets/frames/frame_normal.png
 *     - Premium Render: ./assets/frames/frame_premium.png (+ animated arcane shimmer)
 *  4. Realtime Combat Overlays (Directional facing indicator, Raise Shield cyan aegis ring, Frightened violet halo)
 *  5. Clean Nameplate + Compact HP Bar + Role/Disposition Icon (NPC 💬, Hostile ⚔️, Peaceful 🌿)
 *  6. Interactive Floating Speech Bubble above the Token
 */

export const ANCESTRY_VISUALS = Object.freeze({
  human:      { portrait: './assets/tokens/hero_human.png',     bodyShape: 'balanced', shoulders: 1.00, heightScale: 1.00, label: 'Human · Balanced Stature',         labelDe: 'Human · Balanced Stature' },
  elf:        { portrait: './assets/tokens/hero_elf.png',       bodyShape: 'slender',  shoulders: 0.86, heightScale: 1.08, label: 'Elf · Slender & Tall',             labelDe: 'Elf · Slender & Tall' },
  dwarf:      { portrait: './assets/tokens/hero_dwarf.png',     bodyShape: 'stout',    shoulders: 1.16, heightScale: 0.84, label: 'Dwarf · Stout & Broad',            labelDe: 'Dwarf · Stout & Broad' },
  orc:        { portrait: './assets/tokens/hero_orc.png',       bodyShape: 'hulking',  shoulders: 1.24, heightScale: 1.10, label: 'Orc · Hulking & Muscular',         labelDe: 'Orc · Hulking & Muscular' },
  tengu:      { portrait: './assets/tokens/hero_tengu.png',     bodyShape: 'avian',    shoulders: 0.92, heightScale: 0.96, label: 'Tengu · Feathered & Agile',        labelDe: 'Tengu · Feathered & Agile' },
  goblin:     { portrait: './assets/tokens/monster_goblin.png', bodyShape: 'compact',  shoulders: 0.82, heightScale: 0.72, label: 'Goblin · Compact & Nimble',        labelDe: 'Goblin · Compact & Nimble' },
  halfling:   { portrait: './assets/tokens/hero_human.png',     bodyShape: 'petite',   shoulders: 0.80, heightScale: 0.74, label: 'Halfling · Petite & Agile',        labelDe: 'Halfling · Petite & Agile' },
  gnome:      { portrait: './assets/tokens/hero_elf.png',       bodyShape: 'petite',   shoulders: 0.82, heightScale: 0.76, label: 'Gnome · Petite & Spirited',        labelDe: 'Gnome · Petite & Spirited' },
  leshy:      { portrait: './assets/tokens/peaceful_cat.png',   bodyShape: 'compact',  shoulders: 0.84, heightScale: 0.78, label: 'Leshy · Compact Nature Spirit',    labelDe: 'Leshy · Compact Nature Spirit' },
  catfolk:    { portrait: './assets/tokens/hero_elf.png',       bodyShape: 'agile',    shoulders: 0.94, heightScale: 1.00, label: 'Catfolk · Lithe & Agile',          labelDe: 'Catfolk · Lithe & Agile' },
  kobold:     { portrait: './assets/tokens/monster_goblin.png', bodyShape: 'compact',  shoulders: 0.78, heightScale: 0.74, label: 'Kobold · Compact & Scaled',        labelDe: 'Kobold · Compact & Scaled' },
  lizardfolk: { portrait: './assets/tokens/hero_orc.png',       bodyShape: 'hulking',  shoulders: 1.14, heightScale: 1.06, label: 'Lizardfolk · Broad & Powerful',    labelDe: 'Lizardfolk · Broad & Powerful' },
  hobgoblin:  { portrait: './assets/tokens/hero_orc.png',       bodyShape: 'broad',    shoulders: 1.12, heightScale: 1.02, label: 'Hobgoblin · Broad & Disciplined',  labelDe: 'Hobgoblin · Broad & Disciplined' },
  ratfolk:    { portrait: './assets/tokens/hero_tengu.png',     bodyShape: 'petite',   shoulders: 0.80, heightScale: 0.76, label: 'Ratfolk · Petite & Quick',         labelDe: 'Ratfolk · Petite & Quick' },
  fetchling:  { portrait: './assets/tokens/hero_elf.png',       bodyShape: 'slender',  shoulders: 0.92, heightScale: 1.02, label: 'Fetchling · Slender Shadowborn',   labelDe: 'Fetchling · Slender Shadowborn' },
  kitsune:    { portrait: './assets/tokens/hero_elf.png',       bodyShape: 'slender',  shoulders: 0.90, heightScale: 0.98, label: 'Kitsune · Graceful & Lithe',       labelDe: 'Kitsune · Graceful & Lithe' },
});

export const APPEARANCE_PARTS = Object.freeze({
  cloaks: [
    { id: 'forest',   name: 'Forest Green',  color: '#2d5a3c' },
    { id: 'crimson',  name: 'Crimson',       color: '#8c2430' },
    { id: 'midnight', name: 'Midnight Blue', color: '#1f355c' },
    { id: 'obsidian', name: 'Obsidian',      color: '#222633' },
    { id: 'ochre',    name: 'Gold Ochre',    color: '#9c7428' },
    { id: 'violet',   name: 'Arcane Violet', color: '#5b348c' },
  ],
  outfits: [
    { id: 'leather',  name: 'Travel Leather',  trim: '#8d623b', icon: '🧥' },
    { id: 'plate',    name: 'Steel Plate',     trim: '#9aa7bd', icon: '🛡️' },
    { id: 'robe',     name: 'Arcane Robe',     trim: '#9b6bff', icon: '🔮' },
    { id: 'cloak',    name: 'Ranger Garb',     trim: '#3f7d4f', icon: '🏹' },
    { id: 'vestment', name: 'Temple Vestment', trim: '#d4a64a', icon: '✨' },
  ],
  headgear: [
    { id: 'none',    name: 'None',         badge: '' },
    { id: 'hood',    name: 'Travel Hood',  badge: 'hood' },
    { id: 'helm',    name: 'Iron Helm',    badge: 'helm' },
    { id: 'circlet', name: 'Gold Circlet', badge: 'circlet' },
    { id: 'hat',     name: 'Pointed Hat',  badge: 'hat' },
  ],
  weapons: [
    { id: 'sword',  name: 'Sword',    icon: '⚔️' },
    { id: 'bow',    name: 'Bow',      icon: '🏹' },
    { id: 'staff',  name: 'Staff',    icon: '🪄' },
    { id: 'axe',    name: 'Greataxe', icon: '🪓' },
    { id: 'shield', name: 'Shield',   icon: '🛡️' },
  ],
  auras: [
    { id: 'none',    name: 'No Aura',      color: null },
    { id: 'gold',    name: 'Golden Glow',  color: 'rgba(245, 207, 123, 0.42)' },
    { id: 'emerald', name: 'Forest Light', color: 'rgba(52, 211, 153, 0.36)' },
    { id: 'arcane',  name: 'Arcane Blue',  color: 'rgba(56, 189, 248, 0.42)' },
  ],
});

export const DISPOSITION_META = Object.freeze({
  player:   { icon: '',   color: '#f5cf7b', bg: 'rgba(14, 18, 28, 0.86)', border: 'rgba(212, 166, 74, 0.65)', label: 'Player' },
  npc:      { icon: '💬', color: '#7dd3fc', bg: 'rgba(12, 24, 42, 0.88)', border: 'rgba(56, 189, 248, 0.65)', label: 'NPC' },
  hostile:  { icon: '⚔️', color: '#fca5a5', bg: 'rgba(48, 12, 16, 0.90)', border: 'rgba(239, 68, 68, 0.80)',  label: 'Hostile' },
  peaceful: { icon: '🌿', color: '#86efac', bg: 'rgba(12, 36, 22, 0.88)', border: 'rgba(34, 197, 94, 0.65)',  label: 'Peaceful' },
});

const imageCache = new Map();

export function getCachedImage(src) {
  if (!src) return null;
  let rec = imageCache.get(src);
  if (!rec) {
    const img = new Image();
    rec = { img, loaded: false, failed: false };
    img.onload = () => { rec.loaded = true; };
    img.onerror = () => { rec.failed = true; };
    img.src = src;
    imageCache.set(src, rec);
  }
  return rec.loaded ? rec.img : null;
}

// Preload Blender 3D frames and core portraits immediately
export function preloadCoreTokenAssets() {
  getCachedImage('./assets/frames/frame_normal.png');
  getCachedImage('./assets/frames/frame_premium.png');
  getCachedImage('./assets/tokens/token_backdrop_base.png');
  for (const v of Object.values(ANCESTRY_VISUALS)) getCachedImage(v.portrait);
  getCachedImage('./assets/tokens/npc_innkeeper.png');
  getCachedImage('./assets/tokens/npc_merchant.png');
  getCachedImage('./assets/tokens/monster_goblin.png');
  getCachedImage('./assets/tokens/monster_orc_raider.png');
  getCachedImage('./assets/tokens/monster_skeleton.png');
  getCachedImage('./assets/tokens/peaceful_cat.png');
}

function resolveDisposition(tok) {
  return tok.disposition
    || (tok.team === 'enemy' || tok.kind === 'monster' ? 'hostile'
      : tok.kind === 'npc' ? 'npc'
        : 'player');
}

/**
 * Renders a complete modular RPG Token (portrait + ancestry body-shape scale + puzzle accents
 * + Blender 3D Normal/Premium ring + realtime combat status overlays) at (cx, cy) with pixel radius `rPx`.
 */
export function drawRenderedToken(ctx, tok, cx, cy, rPx, timeMs = 0, opts = null) {
  const ancVis = ANCESTRY_VISUALS[tok.ancestryId] || ANCESTRY_VISUALS.human;
  const app = tok.appearance || {};
  const portraitSrc = tok.portrait || ancVis.portrait;
  const isPremium = (app.tokenTier || tok.tokenTier) === 'premium';
  const disp = resolveDisposition(tok);
  const dispMeta = DISPOSITION_META[disp] || DISPOSITION_META.player;
  const rt = tok.rt || null;

  const shieldUpSec = Number(rt?.shieldUpSec) || 0;
  const frightened = Math.max(0, Math.trunc(Number(rt?.frightened) || 0));

  ctx.save();

  // Optional Premium or Custom Aura Glow
  const auraDef = APPEARANCE_PARTS.auras.find((a) => a.id === app.aura);
  const glowColor = isPremium ? 'rgba(56, 189, 248, 0.34)' : auraDef?.color;
  if (glowColor) {
    const pulse = 1 + Math.sin(timeMs * 0.003) * 0.06;
    const g = ctx.createRadialGradient(cx, cy, rPx * 0.7, cx, cy, rPx * 1.45 * pulse);
    g.addColorStop(0, glowColor);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rPx * 1.45 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  // Frightened Purple Halo (underneath token rim for dramatic readability)
  if (frightened > 0) {
    const dreadPulse = 1 + Math.sin(timeMs * 0.007) * 0.08;
    const haloR = rPx * 1.48 * dreadPulse;
    const fg = ctx.createRadialGradient(cx, cy, rPx * 0.85, cx, cy, haloR);
    fg.addColorStop(0, 'rgba(192, 132, 252, 0.42)');
    fg.addColorStop(0.55, 'rgba(147, 51, 234, 0.22)');
    fg.addColorStop(1, 'rgba(88, 28, 135, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shimmering Cyan Protective Glow (Raise Shield active)
  if (shieldUpSec > 0) {
    const fade = shieldUpSec < 0.75 ? Math.max(0.25, shieldUpSec / 0.75) : 1;
    const shimmer = 0.85 + Math.sin(timeMs * 0.009) * 0.15;
    const sg = ctx.createRadialGradient(cx, cy, rPx * 0.88, cx, cy, rPx * 1.42);
    sg.addColorStop(0, `rgba(56, 189, 248, ${(0.28 * fade * shimmer).toFixed(3)})`);
    sg.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(cx, cy, rPx * 1.42, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drop shadow on floor (subtle, natural grounding)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(cx + 1.5, cy + rPx * 0.14, rPx * 1.0, rPx * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();

  // Clipped Circular Portrait Interior (100% unified canonical dark obsidian studio backdrop)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rPx * 0.94, 0, Math.PI * 2);
  ctx.clip();

  // Canonical studio backdrop for every token
  const bgImg = getCachedImage('./assets/tokens/token_backdrop_base.png');
  if (bgImg) {
    ctx.drawImage(bgImg, cx - rPx, cy - rPx, rPx * 2, rPx * 2);
  } else {
    const bgGrad = ctx.createRadialGradient(cx, cy - rPx * 0.15, rPx * 0.1, cx, cy, rPx);
    bgGrad.addColorStop(0, '#171f2b');
    bgGrad.addColorStop(1, '#090d14');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(cx - rPx, cy - rPx, rPx * 2, rPx * 2);
  }

  // Portrait scaled by Ancestry body proportions (stout dwarf vs slender elf vs hulking orc)
  const portraitImg = getCachedImage(portraitSrc);
  if (portraitImg) {
    const sx = (ancVis.shoulders || 1.0) * 1.04;
    const sy = (ancVis.heightScale || 1.0) * 1.04;
    const drawW = rPx * 1.92 * sx;
    const drawH = rPx * 1.92 * sy;
    ctx.drawImage(portraitImg, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
  } else {
    ctx.fillStyle = tok.color || '#d4a64a';
    ctx.fillRect(cx - rPx, cy - rPx, rPx * 2, rPx * 2);
    ctx.fillStyle = '#080a10';
    ctx.font = `800 ${Math.round(rPx * 0.78)}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText((tok.name || '?')[0].toUpperCase(), cx, cy + rPx * 0.28);
  }

  // Subtle Cloak/Outfit shoulder wash when player customized appearance
  const cloakDef = APPEARANCE_PARTS.cloaks.find((c) => c.id === app.cloak);
  const outfitDef = APPEARANCE_PARTS.outfits.find((o) => o.id === app.outfit);
  if (disp === 'player' && (cloakDef || outfitDef)) {
    const grad = ctx.createLinearGradient(cx, cy + rPx * 0.35, cx, cy + rPx);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `${cloakDef?.color || outfitDef?.trim || '#d4a64a'}77`);
    ctx.fillStyle = grad;
    ctx.fillRect(cx - rPx, cy, rPx * 2, rPx);
  }

  // Subtle Headgear visual crest at top of portrait when chosen in Creator
  if (app.headgear === 'circlet') {
    ctx.strokeStyle = 'rgba(235, 198, 120, 0.88)';
    ctx.lineWidth = Math.max(1.2, rPx * 0.06);
    ctx.beginPath();
    ctx.arc(cx, cy - rPx * 0.42, rPx * 0.34, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (app.headgear === 'hood') {
    ctx.strokeStyle = cloakDef?.color || '#2d5a3c';
    ctx.lineWidth = Math.max(2.5, rPx * 0.14);
    ctx.beginPath();
    ctx.arc(cx, cy - rPx * 0.05, rPx * 0.86, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  } else if (app.headgear === 'helm') {
    ctx.strokeStyle = 'rgba(168, 182, 204, 0.85)';
    ctx.lineWidth = Math.max(2.0, rPx * 0.11);
    ctx.beginPath();
    ctx.arc(cx, cy - rPx * 0.12, rPx * 0.72, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  }
  ctx.restore();

  // Delicate, thin Blender 3D-Rendered Fantasy Bezel Frame
  const frameImg = getCachedImage(isPremium ? './assets/frames/frame_premium.png' : './assets/frames/frame_normal.png');
  if (frameImg) {
    const frameScale = isPremium ? 2.24 : 2.16;
    const fSize = rPx * frameScale;
    ctx.drawImage(frameImg, cx - fSize / 2, cy - fSize / 2, fSize, fSize);
  } else {
    ctx.strokeStyle = isPremium ? 'rgba(229, 194, 122, 0.85)' : dispMeta.border;
    ctx.lineWidth = isPremium ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, rPx * 0.98, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Delicate thin disposition accent hairline (hostile crimson / peaceful sage / NPC sky)
  if (disp !== 'player') {
    ctx.strokeStyle = dispMeta.border;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, rPx * 1.04, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Subtle Directional Facing Indicator when actively moving or swinging
  const isActivelyMovingOrSwinging = Boolean(
    opts?.showFacing
    || tok._isMoving
    || (Number.isFinite(tok._swingUntilMs) && tok._swingUntilMs > timeMs)
    || rt?.windup
    || (rt?.gcdSec > 0.02)
    || rt?.aiState === 'chase'
    || rt?.aiState === 'windup'
  );
  const facingRad = Number.isFinite(opts?.facingRad)
    ? opts.facingRad
    : (Number.isFinite(tok._facingRad)
      ? tok._facingRad
      : (Number.isFinite(rt?.facingRad) ? rt.facingRad : tok.facingRad));

  if (isActivelyMovingOrSwinging && Number.isFinite(facingRad) && tok.alive !== false) {
    const arcR = rPx * 1.14;
    const tipR = rPx * 1.34;
    const wingSpread = 0.24;
    const accentColor = disp === 'hostile'
      ? 'rgba(248, 113, 113, 0.92)'
      : disp === 'npc'
        ? 'rgba(125, 211, 252, 0.85)'
        : 'rgba(245, 207, 123, 0.90)';

    ctx.save();
    // Subtle directional rim arc
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = Math.max(1.5, rPx * 0.08);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, arcR, facingRad - 0.42, facingRad + 0.42);
    ctx.stroke();

    // Crisp compact facing chevron pointer
    const tipX = cx + Math.cos(facingRad) * tipR;
    const tipY = cy + Math.sin(facingRad) * tipR;
    const leftX = cx + Math.cos(facingRad - wingSpread) * (arcR - 0.5);
    const leftY = cy + Math.sin(facingRad - wingSpread) * (arcR - 0.5);
    const rightX = cx + Math.cos(facingRad + wingSpread) * (arcR - 0.5);
    const rightY = cy + Math.sin(facingRad + wingSpread) * (arcR - 0.5);

    ctx.fillStyle = accentColor;
    ctx.strokeStyle = 'rgba(6, 9, 16, 0.85)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(leftX, leftY);
    ctx.lineTo(rightX, rightY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Shimmering Cyan Protective Ring when Raise Shield is active (`tok.rt?.shieldUpSec > 0`)
  if (shieldUpSec > 0 && tok.alive !== false) {
    const fade = shieldUpSec < 0.75 ? Math.max(0.3, shieldUpSec / 0.75) : 1;
    const pulse = 0.82 + Math.sin(timeMs * 0.01) * 0.18;
    const rot = timeMs * 0.0024;
    const ringR = rPx * 1.17;

    ctx.save();
    // Primary translucent cyan protective circle
    ctx.strokeStyle = `rgba(56, 189, 248, ${(0.86 * fade * pulse).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.8, rPx * 0.095);
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating bright specular runic segments
    ctx.strokeStyle = `rgba(186, 230, 253, ${(0.92 * fade).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.2, rPx * 0.055);
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a0 = rot + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR + 2.2, a0, a0 + 0.65);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Crisp Purple Frightened Ring & Condition Pip when `tok.rt?.frightened > 0`
  if (frightened > 0 && tok.alive !== false) {
    const rot = -timeMs * 0.002;
    const ringR = rPx * (shieldUpSec > 0 ? 1.28 : 1.15);

    ctx.save();
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.88)';
    ctx.lineWidth = Math.max(1.5, rPx * 0.08);
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, rot, rot + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (rPx >= 14) {
      const bx = cx + rPx * 0.74;
      const by = cy - rPx * 0.70;
      const br = Math.max(7, rPx * 0.27);
      ctx.fillStyle = 'rgba(46, 16, 101, 0.92)';
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.92)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f3e8ff';
      ctx.font = `700 ${Math.max(8, Math.round(rPx * 0.30))}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`F${frightened}`, bx, by + 0.5);
    }
    ctx.restore();
  }

  // Clean Compact Weapon Badge on bottom-right rim (if player customized weapon)
  const wpnDef = APPEARANCE_PARTS.weapons.find((w) => w.id === app.weaponVisual);
  if (wpnDef && rPx >= 18) {
    ctx.fillStyle = 'rgba(10, 14, 24, 0.9)';
    ctx.beginPath();
    ctx.arc(cx + rPx * 0.72, cy + rPx * 0.68, Math.max(7, rPx * 0.3), 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `${Math.max(9, Math.round(rPx * 0.36))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(wpnDef.icon, cx + rPx * 0.72, cy + rPx * 0.70);
  }

  ctx.restore();
}

/**
 * Draws the clean, readable Nameplate + Compact HP Bar + Disposition Icon for a Token.
 */
export function drawTokenNameplate(ctx, tok, cx, cy, rPx) {
  const disp = resolveDisposition(tok);
  const meta = DISPOSITION_META[disp] || DISPOSITION_META.player;
  const label = meta.icon ? `${meta.icon} ${tok.name}` : tok.name;

  ctx.save();
  ctx.font = '600 11px Inter, sans-serif';
  const tw = ctx.measureText(label).width;
  const padX = 7;
  const pillW = tw + padX * 2;
  const pillH = 19;
  const px = cx - pillW / 2;
  const py = cy + rPx + 8;

  // Compact HP bar cleanly displayed for any combatant, hostile monster, or damaged player
  const maxHp = Number(tok.maxHp) || 0;
  const curHp = tok.hp != null ? Number(tok.hp) : maxHp;
  const showHpBar = maxHp > 0 && (
    disp === 'hostile'
    || tok.isCombatant
    || curHp < maxHp
    || Boolean(tok.rt && (tok.rt.windup || tok.rt.shieldUpSec > 0 || tok.rt.frightened > 0))
  );

  if (showHpBar) {
    const bw = Math.max(38, rPx * 2.05);
    const bh = 5;
    const bx = cx - bw / 2;
    const by = cy - rPx - 12;
    const ratio = Math.max(0, Math.min(1, curHp / Math.max(1, maxHp)));

    // Dark recessed bar track with subtle border
    ctx.fillStyle = 'rgba(6, 9, 16, 0.88)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 2.5);
    ctx.fill();
    ctx.stroke();

    if (ratio > 0) {
      let fill = '#22c55e';
      if (disp === 'hostile') fill = '#ef4444';
      else if (ratio <= 0.25) fill = '#ef4444';
      else if (ratio <= 0.5) fill = '#f59e0b';

      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(bx + 0.5, by + 0.5, Math.max(2, (bw - 1) * ratio), bh - 1, 2);
      ctx.fill();
    }
  }

  // Rounded dark translucent nameplate pill
  ctx.fillStyle = meta.bg;
  ctx.strokeStyle = meta.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(px, py, pillW, pillH, 9);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = meta.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, py + pillH / 2 + 0.5);
  ctx.restore();
}

/**
 * Draws a crisp RPG Lobby Speech Bubble floating directly above a speaking Token.
 */
export function drawTokenSpeechBubble(ctx, bubble, cx, cy, rPx, nowMs) {
  if (!bubble || !bubble.text) return;
  const age = nowMs - (bubble.ts || nowMs);
  const ttl = bubble.ttl || 7000;
  if (age > ttl) return;

  const alpha = age > ttl - 900 ? Math.max(0, (ttl - age) / 900) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '500 12px Inter, sans-serif';

  // Wrap text to max ~210px wide
  const words = String(bubble.text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > 205 && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  const clipped = lines.slice(0, 3);

  const lineH = 16;
  const maxW = Math.max(64, ...clipped.map((l) => ctx.measureText(l).width));
  const boxW = maxW + 20;
  const boxH = clipped.length * lineH + 14;
  const bx = cx - boxW / 2;
  const by = cy - rPx - boxH - 20;

  ctx.fillStyle = 'rgba(13, 18, 30, 0.94)';
  ctx.strokeStyle = 'rgba(245, 207, 123, 0.78)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 10);
  ctx.fill();
  ctx.stroke();

  // Speech pointer triangle
  ctx.beginPath();
  ctx.moveTo(cx - 6, by + boxH);
  ctx.lineTo(cx, by + boxH + 7);
  ctx.lineTo(cx + 6, by + boxH);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  clipped.forEach((l, idx) => {
    ctx.fillText(l, cx, by + 13 + idx * lineH);
  });
  ctx.restore();
}

/**
 * VTTMMORPG // Fullscreen Step-by-Step Character Creator + Live PF2e Remaster Rule Coach
 * Designed for the 96vw x 94vh Creator modal with a live 220x220 Token Preview Canvas:
 *  Step 1: Ancestry & Heritage (4-column grid, auto-sanitized switches with 0 rule errors)
 *  Step 2: Token & Style (Normal vs. Premium 3D Fantasy Ring + modular puzzle parts)
 *  Step 3: Class & Background (All 23 PF2e Remaster classes, Subclass, Key Attribute, 32 Backgrounds)
 *  Step 4: Attributes, Skills & Feats (Boosts, Skills, strict legal Feats & Spells filter)
 *  Step 5: Name, Gear & Enter World (Hero Name, Level 1-20, Presets, 15 gp Starting Gear)
 */

import { ATTRIBUTES, ATTRIBUTE_LABELS } from '../shared/pf2e/constants.js';
import { ANCESTRIES, getLegalHeritagesForAncestry } from '../shared/pf2e/ancestries.js';
import { BACKGROUNDS } from '../shared/pf2e/backgrounds.js';
import { CLASSES, getAllowedKeyAttributes } from '../shared/pf2e/classes.js';
import { CORE_SKILLS } from '../shared/pf2e/skills.js';
import { FEATS } from '../shared/pf2e/feats.js';
import { SPELLS } from '../shared/pf2e/spells.js';
import { ALL_ITEMS } from '../shared/pf2e/equipment.js';
import {
  validateCharacter,
  filterLegalOptions,
  sanitizeCharacterAfterSwitch,
  computeSkillBudgetAndRanks,
} from '../shared/pf2e/validator.js';
import { computeCharacterStats, ICONIC_PRESETS } from '../shared/pf2e/character-engine.js';
import { formatCp } from '../shared/pf2e/economy-engine.js';
import { ANCESTRY_VISUALS, APPEARANCE_PARTS, drawRenderedToken } from './token-renderer.js';

const ANCESTRY_BODY_LABELS = Object.freeze({
  human: 'Human · Balanced Stature',
  elf: 'Elf · Slender & Tall',
  dwarf: 'Dwarf · Stout & Broad',
  orc: 'Orc · Hulking & Muscular',
  tengu: 'Tengu · Feathered & Agile',
  goblin: 'Goblin · Compact & Nimble',
  halfling: 'Halfling · Petite & Agile',
  gnome: 'Gnome · Petite & Spirited',
  leshy: 'Leshy · Compact Nature Spirit',
  catfolk: 'Catfolk · Lithe & Agile',
  kobold: 'Kobold · Compact & Scaled',
  lizardfolk: 'Lizardfolk · Broad & Powerful',
  hobgoblin: 'Hobgoblin · Broad & Disciplined',
  ratfolk: 'Ratfolk · Petite & Quick',
  fetchling: 'Fetchling · Slender Shadowborn',
  kitsune: 'Kitsune · Graceful & Lithe',
});

const PART_LABELS = Object.freeze({
  cloaks: {
    forest: 'Forest Green',
    crimson: 'Crimson',
    midnight: 'Midnight Blue',
    obsidian: 'Obsidian',
    ochre: 'Golden Ochre',
    violet: 'Arcane Violet',
  },
  outfits: {
    leather: 'Traveler Leather',
    plate: 'Steel Plate',
    robe: 'Arcane Robe',
    cloak: 'Ranger Garb',
    vestment: 'Temple Vestment',
  },
  headgear: {
    none: 'No Headgear',
    hood: 'Traveler Hood',
    helm: 'Iron Helm',
    circlet: 'Gold Circlet',
    hat: 'Pointed Hat',
  },
  weapons: {
    sword: 'Sword',
    bow: 'Bow',
    staff: 'Staff',
    axe: 'Battleaxe',
    shield: 'Shield',
  },
  auras: {
    none: 'No Aura',
    gold: 'Golden Shimmer',
    emerald: 'Forest Glow',
    arcane: 'Arcane Blue',
  },
});

const VISION_LABELS = Object.freeze({
  normal: 'Normal Vision',
  'low-light': 'Low-Light Vision',
  darkvision: 'Darkvision',
  'greater-darkvision': 'Greater Darkvision',
});

const ROLE_LABELS = Object.freeze({
  martial: 'Martial',
  caster: 'Spellcaster',
  alchemical: 'Alchemical',
  kinetic: 'Kinetic',
  hybrid: 'Hybrid',
});

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtMod(n) {
  return `${n >= 0 ? '+' : ''}${n}`;
}

function getBodyLabel(ancestryId) {
  const vis = ANCESTRY_VISUALS[ancestryId] || ANCESTRY_VISUALS.human;
  return vis?.labelEn || vis?.label || ANCESTRY_BODY_LABELS[ancestryId] || 'Balanced Stature';
}

function getPartLabel(group, item) {
  return PART_LABELS[group]?.[item.id] || item.nameEn || item.name || item.id;
}

function getIssueText(issue) {
  return issue?.message || issue?.messageEn || issue?.messageDe || 'Rule validation notice.';
}

function pickDistinctAttributes(preferred, count, forbidden = new Set()) {
  const chosen = [];
  const seen = new Set(forbidden);
  for (const attr of preferred) {
    if (chosen.length >= count) break;
    if (ATTRIBUTES.includes(attr) && !seen.has(attr)) {
      seen.add(attr);
      chosen.push(attr);
    }
  }
  for (const attr of ATTRIBUTES) {
    if (chosen.length >= count) break;
    if (!seen.has(attr)) {
      seen.add(attr);
      chosen.push(attr);
    }
  }
  return chosen;
}

/**
 * Runs shared `sanitizeCharacterAfterSwitch` and guarantees that ancestry free boosts,
 * background boosts, milestone level boosts, and trained skills stay 100% legal
 * with zero rule errors right after switching Ancestry, Class, Background, or Level.
 */
function sanitizeDraftCleanly(char) {
  let next = sanitizeCharacterAfterSwitch(char);
  next.boosts = { ...(next.boosts || {}) };
  next.level = Math.max(1, Math.min(20, Math.floor(Number(next.level) || 1)));

  const anc = ANCESTRIES[next.ancestryId];
  const bg = BACKGROUNDS[next.backgroundId];
  const cls = CLASSES[next.classId];
  const allowedKeys = cls ? getAllowedKeyAttributes(cls.id, next.subclassId) : ['str'];
  const keyAttr = allowedKeys.includes(next.boosts.classKey) ? next.boosts.classKey : allowedKeys[0];
  next.boosts.classKey = keyAttr;

  const priorityOrder = [keyAttr, 'con', 'dex', 'wis', 'str', 'int', 'cha'];

  // Step A: Ancestry Boosts
  if (anc) {
    if (next.useAlternateAncestryBoosts) {
      const existing = Array.isArray(next.boosts.ancestry) ? next.boosts.ancestry : [];
      next.boosts.ancestry = pickDistinctAttributes([...existing, ...priorityOrder], 2);
    } else {
      const fixedSet = new Set((anc.boosts || []).filter((x) => x !== 'free'));
      const freeCount = (anc.boosts || []).filter((x) => x === 'free').length;
      const existing = Array.isArray(next.boosts.ancestryFree) ? next.boosts.ancestryFree : [];
      next.boosts.ancestryFree = pickDistinctAttributes([...existing, ...priorityOrder], freeCount, fixedSet);
    }
  }

  // Step B: Background Boosts (1 restricted + 1 free, distinct)
  if (bg) {
    const existing = Array.isArray(next.boosts.background)
      ? [...new Set(next.boosts.background.filter((a) => ATTRIBUTES.includes(a)))]
      : [];
    const hasRestricted = existing.some((a) => bg.boostOptions.includes(a));
    if (existing.length !== 2 || !hasRestricted) {
      const restrictedPick = bg.boostOptions.includes(keyAttr) ? keyAttr : bg.boostOptions[0];
      const secondPool = [...existing.filter((a) => a !== restrictedPick), ...priorityOrder];
      next.boosts.background = pickDistinctAttributes([restrictedPick, ...secondPool], 2);
    }
  }

  // Step D: 4 Free Boosts at Level 1
  const existingFree1 = Array.isArray(next.boosts.free1) ? next.boosts.free1 : [];
  next.boosts.free1 = pickDistinctAttributes([...existingFree1, ...priorityOrder], 4);

  // Level 5 / 10 / 15 / 20 Milestone Boosts
  for (const tier of [5, 10, 15, 20]) {
    if (next.level >= tier) {
      const k = `level${tier}`;
      const existingTier = Array.isArray(next.boosts[k]) ? next.boosts[k] : [];
      next.boosts[k] = pickDistinctAttributes([...existingTier, ...priorityOrder], 4);
    }
  }

  // Re-audit skills so switching Ancestry/Class/Background never leaves duplicate or excess skills
  const preReport = validateCharacter(next);
  const intMod = preReport.attributes?.int ?? 0;
  const sk = computeSkillBudgetAndRanks(next, intMod);
  const autoSet = new Set(sk.uniqueAuto);
  const cleanedSkills = [];
  for (const s of Array.isArray(next.trainedSkills) ? next.trainedSkills : []) {
    if (CORE_SKILLS[s] && !autoSet.has(s) && !cleanedSkills.includes(s)) {
      cleanedSkills.push(s);
    }
  }
  next.trainedSkills = cleanedSkills.slice(0, sk.freeTrainedSlots);

  // Strip any feats or spells rendered illegal by the new boosts/skills/level
  next = sanitizeCharacterAfterSwitch(next);

  // Sync portrait to the selected ancestry visual
  const ancVis = ANCESTRY_VISUALS[next.ancestryId] || ANCESTRY_VISUALS.human;
  if (ancVis?.portrait) next.portrait = ancVis.portrait;

  return next;
}

export function renderCharacterCreatorModal({ initialChar = null, container, tabsEl, onSaveCharacter }) {
  let draft = initialChar
    ? structuredClone(initialChar)
    : structuredClone(ICONIC_PRESETS.bram_fighter);

  if (!initialChar) {
    draft.id = `char-${Date.now()}`;
    draft.name = 'Wayfarer';
  }
  draft.appearance = {
    cloak: 'forest',
    outfit: 'leather',
    headgear: 'none',
    weaponVisual: 'sword',
    aura: 'none',
    tokenTier: 'normal',
    ...(draft.appearance || {}),
  };

  let stepIdx = 0;
  let showLocked = false;
  let previewRaf = null;

  const steps = [
    { id: 'ancestry', label: '1 · Ancestry & Heritage' },
    { id: 'look', label: '2 · Token & Style' },
    { id: 'class', label: '3 · Class & Background' },
    { id: 'rules', label: '4 · Attributes, Skills & Feats' },
    { id: 'finish', label: '5 · Name, Gear & Enter World' },
  ];

  function renderPreviewCanvas(canvas) {
    if (!canvas || !canvas.isConnected) return;
    const ctx = canvas.getContext('2d');
    const ancVis = ANCESTRY_VISUALS[draft.ancestryId] || ANCESTRY_VISUALS.human;
    draft.portrait = ancVis.portrait;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawRenderedToken(
      ctx,
      {
        name: draft.name || 'Wayfarer',
        ancestryId: draft.ancestryId,
        portrait: draft.portrait,
        appearance: draft.appearance,
        disposition: 'player',
      },
      canvas.width / 2,
      canvas.height / 2,
      82,
      performance.now(),
    );
    previewRaf = requestAnimationFrame(() => renderPreviewCanvas(canvas));
  }

  function draw() {
    if (previewRaf) cancelAnimationFrame(previewRaf);
    const step = steps[stepIdx].id;
    const report = validateCharacter(draft, { enforceStartingBudget: draft.level === 1 });
    const stats = computeCharacterStats(draft);
    const anc = ANCESTRIES[draft.ancestryId] || ANCESTRIES.human;
    const cls = CLASSES[draft.classId] || CLASSES.fighter;
    const bg = BACKGROUNDS[draft.backgroundId] || BACKGROUNDS.warrior;

    tabsEl.classList.remove('hidden');
    tabsEl.innerHTML = steps
      .map((s, idx) => `<button class="${idx === stepIdx ? 'active' : ''}" data-step-idx="${idx}">${s.label}</button>`)
      .join('');
    tabsEl.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        stepIdx = Number(b.dataset.stepIdx);
        draw();
      };
    });

    let leftHtml = '';

    if (step === 'ancestry') {
      const legalHeritages = getLegalHeritagesForAncestry(draft.ancestryId);
      const selectedHeritage = legalHeritages.find((h) => h.id === draft.heritageId) || legalHeritages[0];
      const boostSummary = (anc.boosts || []).map((x) => (x === 'free' ? 'Free' : x.toUpperCase())).join(' · ');
      const flawSummary = (anc.flaws || []).length ? ` · Flaw: ${anc.flaws.map((x) => x.toUpperCase()).join(', ')}` : '';

      leftHtml = `
        <div class="card" style="margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
            <h3 style="margin:0;">Choose Ancestry — Defines Token Body Shape & Base Vitals</h3>
            <span class="pill gold">${Object.keys(ANCESTRIES).length} PF2e Remaster Ancestries</span>
          </div>
          <div class="grid-4" style="gap:10px;max-height:48vh;overflow-y:auto;padding-right:4px;">
            ${Object.values(ANCESTRIES).map((a) => {
              const active = a.id === draft.ancestryId;
              const boostsTxt = (a.boosts || []).map((x) => (x === 'free' ? 'Free' : x.toUpperCase())).join(', ');
              const flawsTxt = (a.flaws || []).length ? ` / -${a.flaws.map((x) => x.toUpperCase()).join(', -')}` : '';
              return `
                <button class="${active ? 'active' : ''}" data-pick-anc="${a.id}" style="text-align:left;padding:11px 12px;display:flex;flex-direction:column;gap:4px;min-height:92px;justify-content:space-between;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;width:100%;">
                    <strong style="font-size:0.88rem;">${escapeHtml(a.name)}</strong>
                    <span class="pill" style="font-size:0.66rem;padding:1px 6px;">${a.size === 'small' ? 'Small' : 'Medium'}</span>
                  </div>
                  <span class="muted" style="font-size:0.73rem;">${escapeHtml(getBodyLabel(a.id))}</span>
                  <span style="font-size:0.73rem;color:var(--gold-bright);">${a.hp} HP · ${a.speedFt} ft · ${VISION_LABELS[a.vision] || a.vision}</span>
                  <span class="muted" style="font-size:0.7rem;">Boosts: ${boostsTxt}${flawsTxt}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <h3 style="margin:0;">Heritage (Strictly Filtered for ${escapeHtml(anc.name)})</h3>
            <span class="muted" style="font-size:0.75rem;">${legalHeritages.length} legal options</span>
          </div>
          <select id="selHeritage" style="width:100%;padding:9px 11px;">
            ${legalHeritages.map((h) => `
              <option value="${h.id}" ${h.id === draft.heritageId ? 'selected' : ''}>
                ${escapeHtml(h.name)} ${h.versatile ? '[Versatile Heritage]' : `[${escapeHtml(anc.name)}]`}
              </option>
            `).join('')}
          </select>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
            <span class="pill">Base HP: ${anc.hp}${selectedHeritage?.hpBonus ? ` (+${selectedHeritage.hpBonus})` : ''}</span>
            <span class="pill">Speed: ${anc.speedFt} ft</span>
            <span class="pill">Vision: ${VISION_LABELS[stats.vision] || stats.vision}</span>
            <span class="pill">Languages: ${(anc.languages || ['Common']).join(', ')}</span>
            <span class="pill gold">Boosts: ${boostSummary}${flawSummary}</span>
          </div>
        </div>
      `;
    } else if (step === 'look') {
      const app = draft.appearance;
      leftHtml = `
        <div class="card" style="margin-bottom:14px;">
          <h3>Token Frame Tier (Blender 3D Fantasy Ring)</h3>
          <div class="grid-2" style="gap:12px;">
            <button class="${app.tokenTier === 'normal' ? 'primary' : ''}" data-tier="normal" style="padding:14px;text-align:left;">
              <strong style="font-size:0.92rem;">Normal 3D Ring</strong>
              <div style="font-size:0.76rem;opacity:0.86;margin-top:4px;">Sleek dark iron and brushed bronze sculpted fantasy bezel.</div>
            </button>
            <button class="${app.tokenTier === 'premium' ? 'primary' : ''}" data-tier="premium" style="padding:14px;text-align:left;">
              <strong style="font-size:0.92rem;">✨ Premium 3D Ring</strong>
              <div style="font-size:0.76rem;opacity:0.86;margin-top:4px;">Filigree antique gold 3D fantasy ring with animated arcane shimmer.</div>
            </button>
          </div>
        </div>

        <div class="card" style="margin-bottom:14px;">
          <h3>Cloak & Color Accent</h3>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${APPEARANCE_PARTS.cloaks.map((c) => `
              <button class="part-swatch ${app.cloak === c.id ? 'active' : ''}" data-part="cloak" data-val="${c.id}">
                <span class="swatch-dot" style="background:${c.color};"></span>${escapeHtml(getPartLabel('cloaks', c))}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:14px;">
          <div class="card">
            <h3>Outfit & Armor</h3>
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              ${APPEARANCE_PARTS.outfits.map((o) => `
                <button class="part-swatch ${app.outfit === o.id ? 'active' : ''}" data-part="outfit" data-val="${o.id}">${o.icon} ${escapeHtml(getPartLabel('outfits', o))}</button>
              `).join('')}
            </div>
          </div>
          <div class="card">
            <h3>Headgear</h3>
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              ${APPEARANCE_PARTS.headgear.map((h) => `
                <button class="part-swatch ${app.headgear === h.id ? 'active' : ''}" data-part="headgear" data-val="${h.id}">${escapeHtml(getPartLabel('headgear', h))}</button>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <h3>Weapon Emblem</h3>
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              ${APPEARANCE_PARTS.weapons.map((w) => `
                <button class="part-swatch ${app.weaponVisual === w.id ? 'active' : ''}" data-part="weaponVisual" data-val="${w.id}">${w.icon} ${escapeHtml(getPartLabel('weapons', w))}</button>
              `).join('')}
            </div>
          </div>
          <div class="card">
            <h3>Subtle Aura</h3>
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              ${APPEARANCE_PARTS.auras.map((a) => `
                <button class="part-swatch ${app.aura === a.id ? 'active' : ''}" data-part="aura" data-val="${a.id}">${escapeHtml(getPartLabel('auras', a))}</button>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    } else if (step === 'class') {
      const allowedKeys = getAllowedKeyAttributes(draft.classId, draft.subclassId);
      const subclassLabel = cls?.subclasses?.required ? 'Subclass (Required)' : 'Subclass (Optional)';
      const bgSkillName = CORE_SKILLS[bg?.skill]?.name || bg?.skill || '—';
      const bgFeatName = FEATS[bg?.skillFeat]?.name || bg?.skillFeat || '—';

      leftHtml = `
        <div class="card" style="margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <h3 style="margin:0;">Class — All ${Object.keys(CLASSES).length} Pathfinder 2E Remaster Classes</h3>
            <span class="pill gold">${cls.hpPerLevel} HP / Level · ${ROLE_LABELS[cls.role] || cls.role}</span>
          </div>
          <div class="grid-4" style="gap:8px;max-height:34vh;overflow-y:auto;padding-right:4px;margin-bottom:12px;">
            ${Object.values(CLASSES).map((c) => {
              const active = c.id === draft.classId;
              const keys = (c.keyAttributes || []).map((k) => k.toUpperCase()).join('/');
              const trad = c.spellcasting?.tradition ? ` · ${c.spellcasting.tradition}` : '';
              return `
                <button class="${active ? 'active' : ''}" data-pick-class="${c.id}" style="text-align:left;padding:9px 10px;display:flex;flex-direction:column;gap:3px;">
                  <strong style="font-size:0.84rem;">${escapeHtml(c.name)}</strong>
                  <span style="font-size:0.71rem;color:var(--gold-bright);">${c.hpPerLevel} HP · Key: ${keys}</span>
                  <span class="muted" style="font-size:0.69rem;text-transform:capitalize;">${ROLE_LABELS[c.role] || c.role}${trad}</span>
                </button>
              `;
            }).join('')}
          </div>
          <div class="grid-2" style="gap:12px;">
            <label style="display:flex;flex-direction:column;gap:4px;">
              <span class="muted" style="font-size:0.75rem;font-weight:600;">${subclassLabel}</span>
              <select id="selSubclass" style="width:100%;">
                ${(cls?.subclasses?.options || []).map((o) => `<option value="${o.id}" ${o.id === draft.subclassId ? 'selected' : ''}>${escapeHtml(o.name)}</option>`).join('') || '<option value="">None</option>'}
              </select>
            </label>
            <label style="display:flex;flex-direction:column;gap:4px;">
              <span class="muted" style="font-size:0.75rem;font-weight:600;">Key Attribute</span>
              <select id="selKeyAttr" style="width:100%;">
                ${allowedKeys.map((a) => `<option value="${a}" ${a === draft.boosts?.classKey ? 'selected' : ''}>${ATTRIBUTE_LABELS[a].short} — ${ATTRIBUTE_LABELS[a].en}</option>`).join('')}
              </select>
            </label>
          </div>
        </div>

        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <h3 style="margin:0;">Background (${Object.keys(BACKGROUNDS).length} PF2e Backgrounds)</h3>
            <span class="pill">Boosts: ${(bg.boostOptions || []).map((x) => x.toUpperCase()).join(' / ')} + Free</span>
          </div>
          <select id="selBackground" style="width:100%;padding:9px 11px;margin-bottom:10px;">
            ${Object.values(BACKGROUNDS).map((b) => {
              const skName = CORE_SKILLS[b.skill]?.name || b.skill;
              return `<option value="${b.id}" ${b.id === draft.backgroundId ? 'selected' : ''}>${escapeHtml(b.name)} — ${escapeHtml(skName)} (${b.boostOptions.map((x) => x.toUpperCase()).join('/')})</option>`;
            }).join('')}
          </select>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <span class="pill green">Trained Skill: ${escapeHtml(bgSkillName)}</span>
            <span class="pill">Lore: ${escapeHtml(bg?.lore || '—')}</span>
            <span class="pill purple">Skill Feat: ${escapeHtml(bgFeatName)}</span>
          </div>
        </div>
      `;
    } else if (step === 'rules') {
      const fixedAnc = (anc?.boosts || []).filter((x) => x !== 'free');
      const freeAncCount = (anc?.boosts || []).filter((x) => x === 'free').length;
      const b = draft.boosts || {};
      const sk = report.skills;
      const featFilter = filterLegalOptions(draft, 'feat');
      const spellFilter = filterLegalOptions(draft, 'spell');

      const boostRow = (g, arr, max, dis = new Set()) => `
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
          ${ATTRIBUTES.map((a) => {
            const on = (arr || []).includes(a);
            const locked = dis.has(a);
            return `<button class="${on ? 'primary' : ''}" data-boost-group="${g}" data-attr="${a}" data-max="${max}" ${locked ? 'disabled title="Fixed by Ancestry"' : ''}>${a.toUpperCase()}${locked ? ' (Fixed)' : on ? ' ✓' : ''}</button>`;
          }).join('')}
        </div>
      `;

      const milestoneTiers = [5, 10, 15, 20].filter((tier) => (draft.level || 1) >= tier);

      leftHtml = `
        <div class="card" style="margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <h3 style="margin:0;">Final Attribute Modifiers</h3>
            <label style="font-size:0.76rem;cursor:pointer;display:flex;align-items:center;gap:6px;">
              <input type="checkbox" id="chkAltAncBoosts" ${draft.useAlternateAncestryBoosts ? 'checked' : ''} />
              Use Alternate Ancestry Boosts (2 Free, no Flaws)
            </label>
          </div>
          <div style="display:grid;grid-template-columns:repeat(6, minmax(0, 1fr));gap:8px;">
            ${ATTRIBUTES.map((a) => `
              <div style="background:#0b0f18;border:1px solid var(--border-soft);border-radius:9px;padding:7px;text-align:center;">
                <div class="muted" style="font-size:0.68rem;">${ATTRIBUTE_LABELS[a].short}</div>
                <div style="font-size:1.05rem;font-weight:700;color:var(--gold-bright);">${fmtMod(stats.attributes[a])}</div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:12px;">
          <div class="card">
            <h3>${draft.useAlternateAncestryBoosts ? 'Ancestry Alternate Boosts (2 Free)' : `Ancestry Boosts (${freeAncCount} Free)`}</h3>
            ${draft.useAlternateAncestryBoosts
              ? boostRow('ancestry', b.ancestry || [], 2)
              : boostRow('ancestryFree', b.ancestryFree || [], freeAncCount, new Set(fixedAnc))}
          </div>
          <div class="card">
            <h3>Background Boosts (2 picks — include ${bg.boostOptions.map((x) => x.toUpperCase()).join(' or ')})</h3>
            ${boostRow('background', b.background || [], 2)}
          </div>
        </div>

        <div class="card" style="margin-bottom:12px;">
          <h3>Level 1 Free Attribute Boosts (4 Distinct Picks)</h3>
          ${boostRow('free1', b.free1 || [], 4)}
          ${milestoneTiers.map((tier) => `
            <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border-soft);">
              <div class="muted" style="font-size:0.76rem;font-weight:600;">Level ${tier} Milestone Boosts (4 Distinct Picks)</div>
              ${boostRow(`level${tier}`, b[`level${tier}`] || [], 4)}
            </div>
          `).join('')}
        </div>

        <div class="card" style="margin-bottom:12px;">
          <h3>Trained Skills (${sk.chosenTrained.length} / ${sk.freeTrainedSlots} Free Slots)</h3>
          <div class="grid-4">
            ${Object.values(CORE_SKILLS).map((s) => {
              const auto = sk.uniqueAuto.includes(s.id);
              const picked = sk.chosenTrained.includes(s.id);
              return `<button class="${auto ? 'success' : picked ? 'primary' : ''}" data-skill-toggle="${s.id}" ${auto ? 'disabled title="Granted by Class or Background"' : ''}>${escapeHtml(s.name)} ${auto ? '🔒' : picked ? '✓' : ''}</button>`;
            }).join('')}
          </div>
        </div>

        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <h3 style="margin:0;">Legal Feats (${featFilter.legal.length}) & Spells (${spellFilter.legal.length})</h3>
            <label style="font-size:0.76rem;cursor:pointer;display:flex;align-items:center;gap:6px;">
              <input type="checkbox" id="chkShowLocked" ${showLocked ? 'checked' : ''} />
              Show locked options
            </label>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
            ${(draft.feats || []).map((id) => `<button class="danger" data-remove-feat="${id}">✖ ${escapeHtml(FEATS[id]?.name || id)}</button>`).join('')}
            ${(draft.spells || []).map((id) => `<button class="danger" data-remove-spell="${id}">✖ ✨ ${escapeHtml(SPELLS[id]?.name || id)}</button>`).join('')}
          </div>
          <div class="grid-2" style="max-height:210px;overflow-y:auto;padding-right:4px;">
            ${featFilter.legal.map((f) => `
              <button data-add-feat="${f.id}" style="text-align:left;font-size:0.76rem;display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span>+ ${escapeHtml(f.name)}</span>
                <span class="muted" style="font-size:0.7rem;text-transform:capitalize;">${escapeHtml(f.category)} L${f.level}</span>
              </button>
            `).join('')}
            ${spellFilter.legal.map((sp) => `
              <button data-add-spell="${sp.id}" style="text-align:left;font-size:0.76rem;display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span>+ ✨ ${escapeHtml(sp.name)}</span>
                <span class="muted" style="font-size:0.7rem;">${sp.rank === 0 ? 'Cantrip' : `Rank ${sp.rank}`}</span>
              </button>
            `).join('')}
          </div>
          ${showLocked ? `
            <div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border-soft);max-height:130px;overflow-y:auto;font-size:0.74rem;color:#fca5a5;">
              <div style="font-weight:700;margin-bottom:4px;color:var(--muted);">Locked Options (${featFilter.locked.length} Feats · ${spellFilter.locked.length} Spells)</div>
              ${featFilter.locked.slice(0, 14).map((l) => `<div>🚫 ${escapeHtml(l.item.name)}: ${escapeHtml(l.reasons.join(' '))}</div>`).join('')}
              ${spellFilter.locked.slice(0, 10).map((l) => `<div>🚫 ✨ ${escapeHtml(l.item.name)}: ${escapeHtml(l.reasons.join(' '))}</div>`).join('')}
            </div>
          ` : ''}
        </div>
      `;
    } else if (step === 'finish') {
      const totalCost = (draft.inventory || []).reduce((sum, e) => sum + ((ALL_ITEMS[e.itemId]?.priceCp || 0) * (e.qty || 1)), 0);
      const budgetLabel = draft.level === 1
        ? `Starting Gear (${formatCp(totalCost)} / 15 gp Budget)`
        : `Equipment (${formatCp(totalCost)} Total Value)`;
      const availableItems = Object.values(ALL_ITEMS).filter((i) => i.level <= (draft.level || 1));

      leftHtml = `
        <div class="card" style="margin-bottom:14px;">
          <h3>Hero Name, Level & Quick-Build Preset</h3>
          <div class="grid-3" style="gap:12px;">
            <label style="display:flex;flex-direction:column;gap:4px;">
              <span class="muted" style="font-size:0.75rem;font-weight:600;">Hero Name</span>
              <input id="inpCharName" value="${escapeHtml(draft.name || '')}" placeholder="Enter hero name..." style="width:100%;" />
            </label>
            <label style="display:flex;flex-direction:column;gap:4px;">
              <span class="muted" style="font-size:0.75rem;font-weight:600;">Level (1–20)</span>
              <input id="inpCharLevel" type="number" min="1" max="20" value="${draft.level || 1}" style="width:100%;" />
            </label>
            <label style="display:flex;flex-direction:column;gap:4px;">
              <span class="muted" style="font-size:0.75rem;font-weight:600;">Load Preset Build</span>
              <select id="selPreset" style="width:100%;">
                <option value="">— Custom Build —</option>
                ${Object.entries(ICONIC_PRESETS).map(([k, p]) => `<option value="${k}">${escapeHtml(p.name)} (${escapeHtml(CLASSES[p.classId]?.name || p.classId)})</option>`).join('')}
              </select>
            </label>
          </div>
        </div>

        <div class="card" style="margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <h3 style="margin:0;">${budgetLabel}</h3>
            <span class="pill ${draft.level === 1 && totalCost > 1500 ? 'red' : 'gold'}">${formatCp(totalCost)}</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
            ${(draft.inventory || []).map((e, i) => `
              <button class="danger" data-rem-item="${i}">✖ ${escapeHtml(ALL_ITEMS[e.itemId]?.name || e.itemId)}</button>
            `).join('') || '<span class="muted" style="font-size:0.78rem;">No gear selected yet.</span>'}
          </div>
          <div class="grid-3" style="max-height:30vh;overflow-y:auto;padding-right:4px;gap:8px;">
            ${availableItems.map((item) => `
              <button data-add-item="${item.id}" style="text-align:left;font-size:0.76rem;display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span>+ ${escapeHtml(item.name)}</span>
                <span class="muted" style="font-size:0.71rem;">${formatCp(item.priceCp)}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <strong style="color:var(--gold-bright);">Ready for Adventure</strong>
            <div class="muted" style="font-size:0.77rem;">Your character will spawn immediately inside the Wayfarer Tavern with live dynamic vision.</div>
          </div>
          <button id="btnCommitCharMain" class="primary" style="padding:11px 22px;font-size:0.9rem;" ${report.valid ? '' : 'disabled'}>
            🏮 Enter Wayfarer Tavern
          </button>
        </div>
      `;
    }

    // Persistent Right Preview Column: Huge 220x220 Live Token Render + Derived Stats + English Rule Coach
    const rightHtml = `
      <aside class="creator-preview-panel">
        <canvas id="creatorTokenPreview" width="220" height="220" style="width:220px;height:220px;max-width:100%;"></canvas>
        <div style="text-align:center;">
          <div id="previewHeroName" style="font-weight:700;color:var(--gold-bright);font-size:1.05rem;">${escapeHtml(draft.name || 'Wayfarer')}</div>
          <div class="muted" style="font-size:0.79rem;">${escapeHtml(anc.name)} · ${escapeHtml(cls.name)} · Level ${draft.level}</div>
          <div class="muted" style="font-size:0.74rem;margin-top:2px;">${escapeHtml(getBodyLabel(draft.ancestryId))}</div>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;">
          <span class="pill green">HP ${stats.maxHp}</span>
          <span class="pill gold">AC ${stats.ac}</span>
          <span class="pill">${stats.speedFt} ft</span>
          <span class="pill">Perc ${fmtMod(stats.perception)}</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;">
          <span class="pill">Fort ${fmtMod(stats.saves.fortitude.total)}</span>
          <span class="pill">Ref ${fmtMod(stats.saves.reflex.total)}</span>
          <span class="pill">Will ${fmtMod(stats.saves.will.total)}</span>
          <span class="pill ${report.valid ? 'green' : 'red'}">${report.valid ? 'PF2e Legal' : `${report.errorCount} ${report.errorCount === 1 ? 'Error' : 'Errors'}`}</span>
        </div>

        ${!report.valid ? '<button id="btnCoachAutoFix" style="width:100%;font-size:0.78rem;">🪄 Auto-Fix Rules</button>' : ''}

        <div style="width:100%;max-height:190px;overflow-y:auto;">
          ${report.errors.map((e) => `<div class="issue-item error">❌ ${escapeHtml(getIssueText(e))}</div>`).join('')}
          ${report.warnings.map((w) => `<div class="issue-item warning">⚠️ ${escapeHtml(getIssueText(w))}</div>`).join('')}
          ${report.valid ? '<div class="issue-item tip">✅ 100% Pathfinder 2E Remaster legal — zero rule conflicts.</div>' : ''}
        </div>

        <div style="display:flex;gap:8px;width:100%;margin-top:4px;">
          ${stepIdx > 0 ? '<button id="btnPrevStep" style="flex:1;">← Back</button>' : ''}
          ${stepIdx < steps.length - 1
            ? '<button id="btnNextStep" class="primary" style="flex:1;">Next →</button>'
            : `<button id="btnCommitChar" class="primary" style="flex:1;" ${report.valid ? '' : 'disabled'}>🏮 Enter Wayfarer Tavern</button>`}
        </div>
      </aside>
    `;

    container.innerHTML = `<div class="creator-layout"><div>${leftHtml}</div>${rightHtml}</div>`;

    const previewCanvas = container.querySelector('#creatorTokenPreview');
    if (previewCanvas) renderPreviewCanvas(previewCanvas);

    // Event bindings
    const bind = (sel, evt, fn) => {
      const el = container.querySelector(sel);
      if (el) el[evt] = fn;
    };

    container.querySelectorAll('[data-pick-anc]').forEach((b) => {
      b.onclick = () => {
        draft.ancestryId = b.dataset.pickAnc;
        draft = sanitizeDraftCleanly(draft);
        draw();
      };
    });
    bind('#selHeritage', 'onchange', (e) => {
      draft.heritageId = e.target.value;
      draft = sanitizeDraftCleanly(draft);
      draw();
    });

    container.querySelectorAll('[data-tier]').forEach((b) => {
      b.onclick = () => {
        draft.appearance.tokenTier = b.dataset.tier;
        draw();
      };
    });
    container.querySelectorAll('[data-part]').forEach((b) => {
      b.onclick = () => {
        draft.appearance[b.dataset.part] = b.dataset.val;
        draw();
      };
    });

    container.querySelectorAll('[data-pick-class]').forEach((b) => {
      b.onclick = () => {
        draft.classId = b.dataset.pickClass;
        draft = sanitizeDraftCleanly(draft);
        draw();
      };
    });
    bind('#selSubclass', 'onchange', (e) => {
      draft.subclassId = e.target.value || null;
      draft = sanitizeDraftCleanly(draft);
      draw();
    });
    bind('#selKeyAttr', 'onchange', (e) => {
      draft.boosts = { ...(draft.boosts || {}), classKey: e.target.value };
      draw();
    });
    bind('#selBackground', 'onchange', (e) => {
      draft.backgroundId = e.target.value;
      draft = sanitizeDraftCleanly(draft);
      draw();
    });

    bind('#chkAltAncBoosts', 'onchange', (e) => {
      draft.useAlternateAncestryBoosts = e.target.checked;
      draft = sanitizeDraftCleanly(draft);
      draw();
    });

    container.querySelectorAll('[data-boost-group]').forEach((b) => {
      b.onclick = () => {
        const g = b.dataset.boostGroup;
        const a = b.dataset.attr;
        const max = Number(b.dataset.max);
        draft.boosts = draft.boosts || {};
        const set = new Set(draft.boosts[g] || []);
        if (set.has(a)) set.delete(a);
        else if (set.size < max) set.add(a);
        draft.boosts[g] = [...set];
        draw();
      };
    });

    container.querySelectorAll('[data-skill-toggle]').forEach((b) => {
      b.onclick = () => {
        const s = b.dataset.skillToggle;
        const set = new Set(draft.trainedSkills || []);
        if (set.has(s)) set.delete(s);
        else if (set.size < report.skills.freeTrainedSlots) set.add(s);
        draft.trainedSkills = [...set];
        draw();
      };
    });

    bind('#chkShowLocked', 'onchange', (e) => {
      showLocked = e.target.checked;
      draw();
    });
    container.querySelectorAll('[data-add-feat]').forEach((b) => {
      b.onclick = () => {
        draft.feats = [...(draft.feats || []), b.dataset.addFeat];
        draw();
      };
    });
    container.querySelectorAll('[data-remove-feat]').forEach((b) => {
      b.onclick = () => {
        draft.feats = (draft.feats || []).filter((x) => x !== b.dataset.removeFeat);
        draw();
      };
    });
    container.querySelectorAll('[data-add-spell]').forEach((b) => {
      b.onclick = () => {
        draft.spells = [...(draft.spells || []), b.dataset.addSpell];
        draw();
      };
    });
    container.querySelectorAll('[data-remove-spell]').forEach((b) => {
      b.onclick = () => {
        draft.spells = (draft.spells || []).filter((x) => x !== b.dataset.removeSpell);
        draw();
      };
    });

    bind('#inpCharName', 'oninput', (e) => {
      draft.name = e.target.value;
      const previewName = container.querySelector('#previewHeroName');
      if (previewName) previewName.textContent = draft.name || 'Wayfarer';
      const liveCheck = validateCharacter(draft, { enforceStartingBudget: draft.level === 1 });
      const btnA = container.querySelector('#btnCommitChar');
      const btnB = container.querySelector('#btnCommitCharMain');
      if (btnA) btnA.disabled = !liveCheck.valid;
      if (btnB) btnB.disabled = !liveCheck.valid;
    });
    bind('#inpCharLevel', 'onchange', (e) => {
      draft.level = Math.max(1, Math.min(20, Number(e.target.value) || 1));
      draft = sanitizeDraftCleanly(draft);
      draw();
    });
    bind('#selPreset', 'onchange', (e) => {
      if (e.target.value && ICONIC_PRESETS[e.target.value]) {
        const preset = structuredClone(ICONIC_PRESETS[e.target.value]);
        draft = {
          ...preset,
          id: draft.id,
          appearance: {
            cloak: 'forest',
            outfit: 'leather',
            headgear: 'none',
            weaponVisual: 'sword',
            aura: 'none',
            tokenTier: 'normal',
            ...(preset.appearance || {}),
          },
        };
        draw();
      }
    });

    container.querySelectorAll('[data-add-item]').forEach((b) => {
      b.onclick = () => {
        draft.inventory = [...(draft.inventory || []), { itemId: b.dataset.addItem, qty: 1, equipped: true }];
        draw();
      };
    });
    container.querySelectorAll('[data-rem-item]').forEach((b) => {
      b.onclick = () => {
        draft.inventory.splice(Number(b.dataset.remItem), 1);
        draw();
      };
    });

    bind('#btnCoachAutoFix', 'onclick', () => {
      draft = sanitizeDraftCleanly(draft);
      if (!draft.name || String(draft.name).trim().length < 2) draft.name = 'Wayfarer';
      draw();
    });
    bind('#btnPrevStep', 'onclick', () => {
      stepIdx = Math.max(0, stepIdx - 1);
      draw();
    });
    bind('#btnNextStep', 'onclick', () => {
      stepIdx = Math.min(steps.length - 1, stepIdx + 1);
      draw();
    });

    const commit = async () => {
      if (previewRaf) cancelAnimationFrame(previewRaf);
      await onSaveCharacter?.(draft);
    };
    bind('#btnCommitChar', 'onclick', commit);
    bind('#btnCommitCharMain', 'onclick', commit);
  }

  draw();
}

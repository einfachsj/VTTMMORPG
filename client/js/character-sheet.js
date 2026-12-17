/**
 * VTTMMORPG // Clean Minimalist Pathfinder 2E Remaster Character Sheet
 * 100% English, zero duplicated stats — crisp 4-tab layout with live Token portrait & clickable rolls.
 */

import { computeCharacterStats, exportCharacterJson } from '../shared/pf2e/character-engine.js';
import { CONDITIONS_CATALOG, applyCondition, removeCondition } from '../shared/pf2e/conditions.js';
import { SPELLS } from '../shared/pf2e/spells.js';
import { FEATS } from '../shared/pf2e/feats.js';
import { getItemById } from '../shared/pf2e/equipment.js';
import { formatCp, coinsToCp } from '../shared/pf2e/economy-engine.js';
import { ATTRIBUTES, ATTRIBUTE_LABELS } from '../shared/pf2e/constants.js';
import { drawRenderedToken } from './token-renderer.js';

const VISION_LABELS = Object.freeze({
  normal: 'Normal Vision',
  'low-light': 'Low-Light Vision',
  darkvision: 'Darkvision',
  'greater-darkvision': 'Greater Darkvision',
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

export function renderCharacterSheetModal({ character, container, tabsEl, onRoll, onSaveCharacter, onOpenCreator }) {
  let activeTab = 'overview';
  let localChar = structuredClone(character);

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'combat', label: 'Combat & Skills' },
    { id: 'inventory', label: 'Inventory' },
    { id: 'abilities', label: 'Feats & Spells' },
  ];

  function draw() {
    const st = computeCharacterStats(localChar);
    tabsEl.classList.remove('hidden');
    tabsEl.innerHTML = tabs
      .map((t) => `<button class="${t.id === activeTab ? 'active' : ''}" data-t="${t.id}">${t.label}</button>`)
      .join('');
    tabsEl.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        activeTab = b.dataset.t;
        draw();
      };
    });

    // Single clean non-duplicated identity header
    const headerHtml = `
      <div class="card" style="margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:12px;">
          <canvas id="sheetTokenCanvas" width="76" height="76"></canvas>
          <div>
            <div style="font-size:1.12rem;font-weight:700;color:var(--gold-bright);">${escapeHtml(localChar.name)}</div>
            <div class="muted" style="font-size:0.79rem;">
              ${escapeHtml(st.ancestry.name)} · ${escapeHtml(st.class.name)} · Level ${st.level} · ${st.speedFt} ft · ${VISION_LABELS[st.vision] || st.vision}
            </div>
          </div>
        </div>
        <div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;">
          <span class="pill green">HP ${st.hp}/${st.maxHp}</span>
          <span class="pill gold">AC ${st.ac}</span>
          <span class="pill">Hero ${st.heroPoints}/3</span>
          <button id="btnSheetEdit">Edit / Level Up</button>
          <button id="btnSheetExport" class="ghost">Export JSON</button>
        </div>
      </div>
    `;

    let bodyHtml = '';
    if (activeTab === 'overview') {
      bodyHtml = `
        <div class="grid-3">
          <div class="card">
            <h3>Attributes</h3>
            <div class="grid-3">
              ${ATTRIBUTES.map((a) => `
                <button class="roll-btn" data-label="${ATTRIBUTE_LABELS[a].en}" data-mod="${st.attributes[a]}" style="text-align:center;padding:9px 4px;">
                  <div class="muted" style="font-size:0.68rem;">${ATTRIBUTE_LABELS[a].short}</div>
                  <div style="font-size:1.1rem;font-weight:700;color:var(--gold-bright);">${fmtMod(st.attributes[a])}</div>
                </button>
              `).join('')}
            </div>
          </div>

          <div class="card">
            <h3>Perception & Saving Throws</h3>
            <div style="display:flex;flex-direction:column;gap:6px;">
              <button class="roll-btn" data-label="Perception" data-mod="${st.perception}" style="display:flex;justify-content:space-between;align-items:center;">
                <span>Perception <span class="muted">(${st.perceptionRank})</span></span>
                <strong style="color:var(--gold-bright);">${fmtMod(st.perception)}</strong>
              </button>
              <button class="roll-btn" data-label="Fortitude Save" data-mod="${st.saves.fortitude.total}" style="display:flex;justify-content:space-between;align-items:center;">
                <span>Fortitude <span class="muted">(${st.saves.fortitude.rankCode})</span></span>
                <strong style="color:var(--gold-bright);">${fmtMod(st.saves.fortitude.total)}</strong>
              </button>
              <button class="roll-btn" data-label="Reflex Save" data-mod="${st.saves.reflex.total}" style="display:flex;justify-content:space-between;align-items:center;">
                <span>Reflex <span class="muted">(${st.saves.reflex.rankCode})</span></span>
                <strong style="color:var(--gold-bright);">${fmtMod(st.saves.reflex.total)}</strong>
              </button>
              <button class="roll-btn" data-label="Will Save" data-mod="${st.saves.will.total}" style="display:flex;justify-content:space-between;align-items:center;">
                <span>Will <span class="muted">(${st.saves.will.rankCode})</span></span>
                <strong style="color:var(--gold-bright);">${fmtMod(st.saves.will.total)}</strong>
              </button>
            </div>
          </div>

          <div class="card">
            <h3>Conditions (${st.conditions.length})</h3>
            <div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px;">
              ${st.conditions.length
                ? st.conditions.map((c) => {
                    const def = CONDITIONS_CATALOG[c.slug];
                    const condName = def?.name || c.slug;
                    return `<span class="pill red">${escapeHtml(condName)}${c.value ? ` ${c.value}` : ''} ${c.implied ? '' : `<a href="#" data-rem-cond="${c.slug}" title="Remove condition" style="color:#fff;margin-left:3px;text-decoration:none;">×</a>`}</span>`;
                  }).join('')
                : '<span class="muted">No active conditions.</span>'}
            </div>
            <div style="display:flex;gap:6px;">
              <select id="selAddCond" style="flex:1;">
                ${Object.values(CONDITIONS_CATALOG).slice(0, 24).map((c) => `<option value="${c.slug}">${escapeHtml(c.name)}</option>`).join('')}
              </select>
              <button id="btnAddCond" title="Add condition">+</button>
            </div>
          </div>
        </div>
      `;
    } else if (activeTab === 'combat') {
      bodyHtml = `
        <div class="card" style="margin-bottom:12px;">
          <h3>Weapon Strikes (MAP 1 / 2 / 3)</h3>
          ${st.strikes.map((s) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:#0c111b;border-radius:8px;margin-bottom:6px;flex-wrap:wrap;gap:8px;">
              <div>
                <strong>${escapeHtml(s.name)}</strong>
                <span class="muted"> · ${escapeHtml(s.damageFormula)} ${escapeHtml(s.damageType)} · ${s.ranged ? `${s.rangeFt} ft Range` : `${s.reachFt} ft Reach`}</span>
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button class="primary roll-btn" data-label="${escapeHtml(s.name)} (1st)" data-mod="${s.map[0]}">${fmtMod(s.map[0])}</button>
                <button class="roll-btn" data-label="${escapeHtml(s.name)} (2nd MAP)" data-mod="${s.map[1]}">${fmtMod(s.map[1])}</button>
                <button class="roll-btn" data-label="${escapeHtml(s.name)} (3rd MAP)" data-mod="${s.map[2]}">${fmtMod(s.map[2])}</button>
                <button class="dmg-btn" data-label="${escapeHtml(s.name)} Damage" data-formula="${escapeHtml(s.damageFormula)}">${escapeHtml(s.damageFormula)}</button>
              </div>
            </div>
          `).join('')}
        </div>

        <div class="card">
          <h3>Skills</h3>
          <div class="grid-4">
            ${Object.values(st.skills).map((sk) => `
              <button class="roll-btn" data-label="${escapeHtml(sk.name)}" data-mod="${sk.total}" style="display:flex;justify-content:space-between;align-items:center;">
                <span>${escapeHtml(sk.name)} <span class="muted">${sk.rankCode}</span></span>
                <strong style="color:var(--gold-bright);">${fmtMod(sk.total)}</strong>
              </button>
            `).join('')}
            ${st.loreSkill ? `
              <button class="roll-btn" data-label="${escapeHtml(st.loreSkill.name)}" data-mod="${st.loreSkill.total}" style="display:flex;justify-content:space-between;align-items:center;">
                <span>${escapeHtml(st.loreSkill.name)} <span class="muted">${st.loreSkill.rankCode}</span></span>
                <strong style="color:var(--gold-bright);">${fmtMod(st.loreSkill.total)}</strong>
              </button>
            ` : ''}
          </div>
        </div>
      `;
    } else if (activeTab === 'inventory') {
      const totalCp = coinsToCp(localChar.coins || {});
      bodyHtml = `
        <div class="grid-2" style="margin-bottom:12px;">
          <div class="card">
            <h3>Coin Purse</h3>
            <div style="font-size:1.05rem;font-weight:700;color:var(--gold-bright);">${formatCp(totalCp)}</div>
          </div>
          <div class="card">
            <h3>Carrying Capacity (Bulk)</h3>
            <div style="font-size:1.05rem;font-weight:700;color:${st.bulk.isEncumbered ? 'var(--red)' : 'var(--green)'};">
              ${st.bulk.display} / ${st.bulk.encumberedLimit}B <span class="muted">(Max ${st.bulk.maxLimit}B)</span>
            </div>
          </div>
        </div>

        <div class="card">
          <h3>Equipment (${(localChar.inventory || []).length})</h3>
          <table class="data-table">
            <thead>
              <tr><th>Item</th><th>Category</th><th>Qty</th><th>Bulk</th><th>Value</th><th>Status</th></tr>
            </thead>
            <tbody>
              ${(localChar.inventory || []).map((e, idx) => {
                const def = getItemById(e.itemId || e.id);
                return `<tr>
                  <td><strong>${escapeHtml(def?.name || e.itemId)}</strong></td>
                  <td class="muted" style="text-transform:capitalize;">${escapeHtml(def?.kind || '—')}</td>
                  <td>${e.qty || 1}</td>
                  <td>${def?.bulkUnits ? (def.bulkUnits >= 10 ? `${def.bulkUnits / 10}B` : `${def.bulkUnits}L`) : '—'}</td>
                  <td>${formatCp(def?.priceCp || 0)}</td>
                  <td><button class="ghost" data-toggle-eq="${idx}" style="padding:2px 8px;font-size:0.72rem;">${e.equipped ? 'Equipped' : 'Stowed'}</button></td>
                </tr>`;
              }).join('') || '<tr><td colspan="6" class="muted">Inventory is empty.</td></tr>'}
            </tbody>
          </table>
        </div>
      `;
    } else if (activeTab === 'abilities') {
      bodyHtml = `
        <div class="grid-2">
          <div class="card">
            <h3>Feats (${(localChar.feats || []).length})</h3>
            ${(localChar.feats || []).map((id) => {
              const f = FEATS[id];
              return `<div style="padding:8px 10px;background:#0c111b;border-radius:8px;margin-bottom:6px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <strong>${escapeHtml(f?.name || id)}</strong>
                  <span class="pill" style="text-transform:capitalize;">${escapeHtml(f?.category || 'feat')} L${f?.level || 1}</span>
                </div>
                ${f?.summaryEn || f?.summary ? `<div class="muted" style="font-size:0.76rem;margin-top:3px;">${escapeHtml(f.summaryEn || f.summary)}</div>` : ''}
              </div>`;
            }).join('') || '<div class="muted">No feats selected.</div>'}
          </div>

          <div class="card">
            <h3>${st.spellcasting ? `Spells (${st.spellcasting.tradition.toUpperCase()} · DC ${st.spellcasting.dc} · Atk ${fmtMod(st.spellcasting.attack)})` : 'Spells'}</h3>
            ${st.spellcasting
              ? (localChar.spells || []).map((id) => {
                  const sp = SPELLS[id];
                  if (!sp) return '';
                  return `<div style="padding:8px 10px;background:#0c111b;border-radius:8px;margin-bottom:6px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                      <strong>${escapeHtml(sp.name)}</strong>
                      <span class="pill purple">${sp.rank === 0 ? 'Cantrip' : `Rank ${sp.rank}`} · ${sp.actions}◆</span>
                    </div>
                    ${sp.summaryEn || sp.summary ? `<div class="muted" style="font-size:0.76rem;margin-top:3px;">${escapeHtml(sp.summaryEn || sp.summary)}</div>` : ''}
                  </div>`;
                }).join('') || '<div class="muted">No spells prepared.</div>'
              : `<div class="muted">${escapeHtml(st.class.name)} does not have a spellcasting tradition.</div>`}
          </div>
        </div>
      `;
    }

    container.innerHTML = headerHtml + bodyHtml;

    const tokCanvas = container.querySelector('#sheetTokenCanvas');
    if (tokCanvas) {
      drawRenderedToken(
        tokCanvas.getContext('2d'),
        {
          name: localChar.name,
          ancestryId: localChar.ancestryId,
          portrait: localChar.portrait,
          appearance: localChar.appearance,
          disposition: 'player',
        },
        38,
        38,
        30,
        performance.now(),
      );
    }

    container.querySelectorAll('.roll-btn').forEach((b) => {
      b.onclick = () => onRoll?.(b.dataset.label, `1d20+${b.dataset.mod}`.replace('+-', '-'));
    });
    container.querySelectorAll('.dmg-btn').forEach((b) => {
      b.onclick = () => onRoll?.(b.dataset.label, b.dataset.formula);
    });
    container.querySelectorAll('[data-toggle-eq]').forEach((b) => {
      b.onclick = async () => {
        const i = Number(b.dataset.toggleEq);
        if (localChar.inventory?.[i]) {
          localChar.inventory[i].equipped = !localChar.inventory[i].equipped;
          await onSaveCharacter?.(localChar);
          draw();
        }
      };
    });

    const addCond = container.querySelector('#btnAddCond');
    if (addCond) {
      addCond.onclick = async () => {
        const slug = container.querySelector('#selAddCond').value;
        localChar.conditions = applyCondition(localChar.conditions || [], slug, { value: 1 });
        await onSaveCharacter?.(localChar);
        draw();
      };
    }
    container.querySelectorAll('[data-rem-cond]').forEach((a) => {
      a.onclick = async (e) => {
        e.preventDefault();
        localChar.conditions = removeCondition(localChar.conditions || [], a.dataset.remCond);
        await onSaveCharacter?.(localChar);
        draw();
      };
    });

    container.querySelector('#btnSheetEdit').onclick = () => onOpenCreator?.(localChar);
    container.querySelector('#btnSheetExport').onclick = () => {
      const blob = new Blob([JSON.stringify(exportCharacterJson(localChar), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${localChar.name.replace(/\W+/g, '_')}_vttmmorpg.json`;
      a.click();
      URL.revokeObjectURL(url);
    };
  }

  draw();
}

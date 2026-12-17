/**
 * VTTMMORPG // World Atlas, Seed World Generator, Battle Map Editor & Custom WorldPack Swapper (v1)
 * Lets GMs regenerate scalable seed worlds OR hot-swap a custom world map image + story journals live!
 */

import { apiBridge } from './api-bridge.js';
import { WORLD_SCALE_PRESETS } from '../shared/world/world-generator.js';

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderMapEditorModal({ world, scene, packs, container, tabsEl, onWorldSwapped, onSceneUpdated }) {
  let activeTab = 'swapper';
  let status = '';
  let uploadedImageDataUrl = null;

  const tabs = [
    { id: 'swapper', label: '🗺️ World Atlas & Custom WorldPack Swapper' },
    { id: 'seed', label: '🌍 Seed & World Scale' },
    { id: 'scene', label: '🧱 Battle Map Editor' },
    { id: 'story', label: '📜 Story Journal' },
  ];

  function draw() {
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

    const note = status ? `<div class="issue-item tip" style="margin-bottom:10px;">${escapeHtml(status)}</div>` : '';

    if (activeTab === 'swapper') {
      container.innerHTML = `
        ${note}
        <div class="grid-2">
          <div class="card">
            <h3>🗺️ Upload Custom World Map (Hot-Swap)</h3>
            <p class="muted" style="font-size:0.78rem;margin-bottom:8px;">
              Upload any PNG, JPG, or WebP world map image. Every connected player receives the updated world atlas live without restarting, while all battle map portals remain clickable.
            </p>
            <div style="display:flex;flex-direction:column;gap:8px;">
              <label>Campaign / World Name:<br/><input id="inpWpName" value="Custom Campaign World" style="width:100%;margin-top:3px;" /></label>
              <label>Author / Game Master:<br/><input id="inpWpAuthor" value="Game Master" style="width:100%;margin-top:3px;" /></label>
              <label>Map Width in Miles (Scale):<br/><input id="inpWpMiles" type="number" value="1500" style="width:140px;margin-top:3px;" /></label>
              <label>World Map Image (PNG / JPG / WebP):<br/><input id="inpWpFile" type="file" accept="image/png,image/jpeg,image/webp" style="width:100%;margin-top:3px;" /></label>
              <button id="btnActivateCustomMap" class="primary">🚀 Activate Custom World Map (Hot-Swap)</button>
            </div>
          </div>

          <div class="card">
            <h3>📦 WorldPack Export & Archive (.worldpack.json)</h3>
            <p class="muted" style="font-size:0.78rem;margin-bottom:8px;">
              Export your complete world—including settlements, battle map anchors, and trade roads—as a portable JSON file, or switch between saved WorldPacks.
            </p>
            <button id="btnExportPack" style="width:100%;margin-bottom:10px;">📤 Export Current WorldPack</button>
            <h3>Saved WorldPacks (${(packs || []).length})</h3>
            <div style="display:flex;flex-direction:column;gap:5px;">
              ${(packs || []).map((p) => `
                <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;background:#0e1322;border-radius:6px;">
                  <span><strong>${escapeHtml(p.name)}</strong> <span class="pill">${escapeHtml(p.mode)}</span></span>
                  <button data-activate-pack="${p.id}" ${p.active ? 'disabled' : ''}>${p.active ? 'Active' : 'Activate'}</button>
                </div>
              `).join('') || '<span class="muted">Default procedural seed world is currently active.</span>'}
            </div>
          </div>
        </div>
      `;

      container.querySelector('#inpWpFile').onchange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          uploadedImageDataUrl = reader.result;
          status = `🖼️ Image "${file.name}" loaded — click Activate to hot-swap!`;
          draw();
        };
        reader.readAsDataURL(file);
      };

      container.querySelector('#btnActivateCustomMap').onclick = async () => {
        if (!uploadedImageDataUrl) {
          status = '❌ Please select a PNG, JPG, or WebP image first.';
          draw();
          return;
        }
        const pack = {
          name: container.querySelector('#inpWpName').value || 'Custom World',
          author: container.querySelector('#inpWpAuthor').value || 'Game Master',
          mode: 'custom-image',
          imageDataUrl: uploadedImageDataUrl,
          milesWidth: Number(container.querySelector('#inpWpMiles').value || 1500),
          settlements: world?.settlements || [],
          battleMapAnchors: world?.battleMapAnchors || [],
          roads: world?.roads || [],
        };
        const r = await apiBridge.apiFetch('/api/world/packs', {
          method: 'POST',
          body: JSON.stringify({ pack, activate: true }),
        });
        if (r.ok) {
          status = '✅ Custom world map activated live! Zoom to LOD 0–3 to view it.';
          onWorldSwapped?.(r.world);
        } else {
          status = `❌ ${(r.errors || [r.error]).join(', ')}`;
        }
        draw();
      };

      container.querySelector('#btnExportPack').onclick = () => {
        const blob = new Blob([JSON.stringify({ ...world, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(world?.name || 'vttmmorpg_world').replace(/\W+/g, '_')}.worldpack.json`;
        a.click();
        URL.revokeObjectURL(url);
      };

      container.querySelectorAll('[data-activate-pack]').forEach((b) => {
        b.onclick = async () => {
          const r = await apiBridge.apiFetch(`/api/world/packs/${b.dataset.activatePack}/activate`, { method: 'POST' });
          if (r.ok) {
            status = '✅ WorldPack activated!';
            onWorldSwapped?.(r.world);
            draw();
          }
        };
      });
    } else if (activeTab === 'seed') {
      container.innerHTML = `
        ${note}
        <div class="card">
          <h3>🌍 Regenerate Scalable Seed World</h3>
          <div class="grid-2" style="margin-bottom:10px;">
            <label>World Seed (Number):<br/><input id="inpSeed" type="number" value="${world?.seed || 20261217}" style="width:100%;margin-top:4px;" /></label>
            <label>World Scale:<br/>
              <select id="selScale" style="width:100%;margin-top:4px;">
                ${Object.values(WORLD_SCALE_PRESETS).map((p) => `<option value="${p.id}" ${p.id === world?.scale ? 'selected' : ''}>${escapeHtml(p.label)} — ${p.settlementCount} Settlements</option>`).join('')}
              </select>
            </label>
          </div>
          <div style="display:flex;gap:8px;">
            <button id="btnRandomSeed">🎲 Random Seed</button>
            <button id="btnApplySeed" class="primary">🌍 Generate World from Seed</button>
          </div>
        </div>
      `;
      container.querySelector('#btnRandomSeed').onclick = () => {
        container.querySelector('#inpSeed').value = Math.floor(100000 + Math.random() * 90000000);
      };
      container.querySelector('#btnApplySeed').onclick = async () => {
        const seed = Number(container.querySelector('#inpSeed').value || 20261217);
        const scale = container.querySelector('#selScale').value;
        const r = await apiBridge.apiFetch('/api/world/seed', {
          method: 'POST',
          body: JSON.stringify({ seed, scale }),
        });
        if (r.ok) {
          status = `✅ New world generated (Seed ${seed}, Scale ${scale})!`;
          onWorldSwapped?.(r.world);
          draw();
        }
      };
    } else if (activeTab === 'scene') {
      container.innerHTML = `
        ${note}
        <div class="card">
          <h3>🧱 Edit Active Battle Map: ${escapeHtml(scene?.name || '—')}</h3>
          <div class="grid-3" style="margin-bottom:10px;">
            <label>Width (Feet):<br/><input id="inpScW" type="number" value="${scene?.widthFt || 140}" style="width:100%;margin-top:4px;" /></label>
            <label>Height (Feet):<br/><input id="inpScH" type="number" value="${scene?.heightFt || 100}" style="width:100%;margin-top:4px;" /></label>
            <label>Ambient Lighting:<br/>
              <select id="selScLight" style="width:100%;margin-top:4px;">
                <option value="bright" ${scene?.ambientLight === 'bright' ? 'selected' : ''}>Bright Light (Daytime)</option>
                <option value="dark" ${scene?.ambientLight === 'dark' ? 'selected' : ''}>Darkness (Dynamic Vision + Fog of War)</option>
              </select>
            </label>
          </div>
          <p class="muted" style="font-size:0.78rem;margin-bottom:10px;">
            Tip: Click doors directly on the map canvas to toggle sightlines and passage, or switch to Darkness to preview dynamic raycast Fog of War live.
          </p>
          <button id="btnSaveScene" class="primary">💾 Save Battle Map Settings</button>
        </div>
      `;
      container.querySelector('#btnSaveScene').onclick = async () => {
        const updated = {
          ...scene,
          widthFt: Number(container.querySelector('#inpScW').value || 140),
          heightFt: Number(container.querySelector('#inpScH').value || 100),
          ambientLight: container.querySelector('#selScLight').value,
        };
        const r = await apiBridge.apiFetch(`/api/world/scenes/${scene.id}`, {
          method: 'PUT',
          body: JSON.stringify(updated),
        });
        if (r.ok) {
          status = '✅ Battle map saved and synced to all clients!';
          onSceneUpdated?.(r.scene);
          draw();
        }
      };
    } else if (activeTab === 'story') {
      container.innerHTML = `
        ${note}
        <div class="card">
          <h3>📜 Create Story Journal / Campaign Entry</h3>
          <div style="display:flex;flex-direction:column;gap:8px;">
            <input id="inpJTitle" placeholder="Entry title (e.g., Chapter 1: Whispers at Wayfarer Tavern)" />
            <select id="selJCat">
              <option value="Story">Story</option>
              <option value="Quest">Quest</option>
              <option value="NPC">NPC</option>
              <option value="Lore">Lore</option>
            </select>
            <textarea id="inpJContent" rows="6" placeholder="Write your story entry, quest hooks, or player handouts here..."></textarea>
            <button id="btnSaveJournal" class="primary">💾 Save Story Journal</button>
          </div>
        </div>
      `;
      container.querySelector('#btnSaveJournal').onclick = async () => {
        const title = container.querySelector('#inpJTitle').value.trim();
        const content = container.querySelector('#inpJContent').value.trim();
        if (!title) {
          status = '❌ Title is required.';
          draw();
          return;
        }
        const r = await apiBridge.apiFetch('/api/world/journals', {
          method: 'POST',
          body: JSON.stringify({
            title,
            category: container.querySelector('#selJCat').value,
            content,
            gmOnly: false,
          }),
        });
        if (r.ok) {
          status = `✅ Journal "${title}" saved!`;
          draw();
        }
      };
    }
  }

  draw();
}

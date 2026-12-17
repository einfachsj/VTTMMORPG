/**
 * VTTMMORPG // Admin & GM Console Controller (/admin)
 * Handles Login ('1234'), Live Telemetry, Stuck-Player Rescue, Character/Inventory Inspector,
 * Custom WorldPack Hot-Swap, Economy Controls, Server Announcements & Immutable Audit Logs.
 */

import { formatCp, coinsToCp } from '../shared/pf2e/economy-engine.js';

let adminToken = '';
let activeMod = 'overview';
let overview = null;
let statusMsg = '';
let uploadedImg = null;

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function basePrefix() {
  const p = window.location.pathname;
  if (p.startsWith('/.proxy/pathfinder')) return '/.proxy/pathfinder';
  if (p.startsWith('/.proxy')) return '/.proxy';
  if (p.startsWith('/pathfinder')) return '/pathfinder';
  return '';
}

async function api(subPath, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
  const res = await fetch(`${basePrefix()}${subPath}`, { credentials: 'include', ...opts, headers });
  const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  return { status: res.status, ...data };
}

async function loadOverview() {
  const r = await api('/api/admin/overview');
  if (!r.ok) {
    showLogin();
    return;
  }
  overview = r;
  document.getElementById('admVersion').textContent = r.version || 'v000001';
  document.getElementById('defaultPwdWarn').classList.toggle('hidden', !r.isDefaultPassword);
  renderModule();
}

function showLogin() {
  document.getElementById('loginView').classList.remove('hidden');
  document.getElementById('dashboardView').classList.add('hidden');
}

function showDashboard() {
  document.getElementById('loginView').classList.add('hidden');
  document.getElementById('dashboardView').classList.remove('hidden');
  loadOverview();
}

function renderModule() {
  document.querySelectorAll('#admNav button').forEach((b) => b.classList.toggle('active', b.dataset.mod === activeMod));
  const main = document.getElementById('admMain');
  const d = overview;
  if (!d) return;

  const toast = statusMsg ? `<div class="toast">${escapeHtml(statusMsg)}</div>` : '';

  if (activeMod === 'overview') {
    main.innerHTML = `
      ${toast}
      <div class="kpi-grid">
        <div class="kpi"><div class="label">Online Players (WS)</div><div class="val">${d.connections.length}</div></div>
        <div class="kpi"><div class="label">Active MMO Bots</div><div class="val">${d.telemetry.activeBots}</div></div>
        <div class="kpi"><div class="label">Server Tick</div><div class="val">${d.telemetry.lastTickMs} ms</div></div>
        <div class="kpi"><div class="label">Memory (RSS)</div><div class="val">${d.memoryMb} MB</div></div>
        <div class="kpi"><div class="label">Total Gold (MMO)</div><div class="val">${formatCp(d.economy.totalGoldCp)}</div></div>
        <div class="kpi"><div class="label">World Status</div><div class="val">${d.telemetry.worldPaused ? '⏸️ Paused' : '🟢 Active'}</div></div>
      </div>
      <div class="card">
        <h2>Active Zone Shards &amp; Battle Maps (Spatial Hash AOI)</h2>
        <table>
          <thead><tr><th>Scene / Shard</th><th>Players</th><th>Bots</th><th>NPCs / Monsters</th><th>Total</th></tr></thead>
          <tbody>
            ${d.telemetry.shards.map((s) => `
              <tr>
                <td><strong>${escapeHtml(s.name)}</strong> (<code>${escapeHtml(s.id)}</code>)</td>
                <td>${s.players}</td>
                <td>${s.bots}</td>
                <td>${s.npcs}</td>
                <td><strong>${s.total}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  } else if (activeMod === 'players') {
    main.innerHTML = `
      ${toast}
      <div class="card">
        <h2>🧭 Online Players &amp; One-Click Stuck Rescue</h2>
        ${d.connections.length === 0 ? '<p class="muted">No live WebSocket players are currently connected. Open VTTMMORPG in another tab to test live controls.</p>' : `
          <table>
            <thead><tr><th>Player / ID</th><th>Scene</th><th>Position (ft)</th><th>GM Actions</th></tr></thead>
            <tbody>
              ${d.connections.map((c) => `
                <tr>
                  <td><strong>${escapeHtml(c.name)}</strong><br/><span class="muted">${escapeHtml(c.id)}</span></td>
                  <td><code>${escapeHtml(c.sceneId)}</code></td>
                  <td>(${c.x}, ${c.y} ft)</td>
                  <td style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button class="primary" data-unstuck="${escapeHtml(c.id)}">🧭 Unstuck (Safe Spawn)</button>
                    <button data-tp-hub="${escapeHtml(c.id)}">🏰 Teleport to Oakhaven</button>
                    <button data-tp-arena="${escapeHtml(c.id)}">⚔️ Teleport to Arena</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `}
      </div>
    `;
    main.querySelectorAll('[data-unstuck]').forEach((b) => {
      b.onclick = async () => {
        const r = await api('/api/admin/unstuck', {
          method: 'POST',
          body: JSON.stringify({ entityId: b.dataset.unstuck, forceToSpawn: true }),
        });
        statusMsg = r.ok
          ? `🧭 Player ${b.dataset.unstuck} rescued safely to (${r.dest.x}, ${r.dest.y} ft)!`
          : `❌ ${r.error}`;
        loadOverview();
      };
    });
    main.querySelectorAll('[data-tp-hub]').forEach((b) => {
      b.onclick = async () => {
        await api('/api/admin/teleport', {
          method: 'POST',
          body: JSON.stringify({ entityId: b.dataset.tpHub, sceneId: 'oakhaven_square', x: 42, y: 52 }),
        });
        statusMsg = `🏰 Player ${b.dataset.tpHub} teleported to Oakhaven Square!`;
        loadOverview();
      };
    });
    main.querySelectorAll('[data-tp-arena]').forEach((b) => {
      b.onclick = async () => {
        await api('/api/admin/teleport', {
          method: 'POST',
          body: JSON.stringify({ entityId: b.dataset.tpArena, sceneId: 'ironspire_arena', x: 40, y: 60 }),
        });
        statusMsg = `⚔️ Player ${b.dataset.tpArena} teleported to Ironspire Arena!`;
        loadOverview();
      };
    });
  } else if (activeMod === 'characters') {
    main.innerHTML = `
      ${toast}
      <div class="card">
        <h2>📜 Saved PF2e Characters (${d.characters.length})</h2>
        <table>
          <thead><tr><th>Name</th><th>Class &amp; Level</th><th>Wealth</th><th>Items</th><th>GM Actions</th></tr></thead>
          <tbody>
            ${d.characters.map((c) => `
              <tr>
                <td><strong>${escapeHtml(c.name)}</strong><br/><span class="muted">${escapeHtml(c.id)}</span></td>
                <td style="text-transform:capitalize;">${escapeHtml(c.classId)} · L${c.level}</td>
                <td>${formatCp(coinsToCp(c.coins || {}))}</td>
                <td>${(c.inventory || []).length} items</td>
                <td style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="success" data-heal="${escapeHtml(c.id)}">❤️ Full Heal</button>
                  <button class="primary" data-gold="${escapeHtml(c.id)}">💰 +10 gp</button>
                  <button data-potion="${escapeHtml(c.id)}">🧪 +Healing Potion</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    main.querySelectorAll('[data-heal]').forEach((b) => {
      b.onclick = async () => {
        await api('/api/admin/grant', { method: 'POST', body: JSON.stringify({ charId: b.dataset.heal, healFull: true }) });
        statusMsg = '❤️ Character fully healed and active conditions cleared!';
        loadOverview();
      };
    });
    main.querySelectorAll('[data-gold]').forEach((b) => {
      b.onclick = async () => {
        await api('/api/admin/grant', { method: 'POST', body: JSON.stringify({ charId: b.dataset.gold, addCp: 1000 }) });
        statusMsg = '💰 Granted +10 gp (1,000 cp)!';
        loadOverview();
      };
    });
    main.querySelectorAll('[data-potion]').forEach((b) => {
      b.onclick = async () => {
        await api('/api/admin/grant', {
          method: 'POST',
          body: JSON.stringify({ charId: b.dataset.potion, itemId: 'minor-healing-potion', qty: 1 }),
        });
        statusMsg = '🧪 Minor Healing Potion added to inventory!';
        loadOverview();
      };
    });
  } else if (activeMod === 'world') {
    main.innerHTML = `
      ${toast}
      <div class="card">
        <h2>🗺️ Active World &amp; Custom WorldPack Hot-Swap (Zero Downtime)</h2>
        <p class="muted" style="margin-bottom:10px;">
          Active World: <strong>${escapeHtml(d.world.name)}</strong> · Mode: <code>${escapeHtml(d.world.mode)}</code> · Seed: <code>${escapeHtml(d.world.seed)}</code> · Scale: <code>${escapeHtml(d.world.scale)}</code>
        </p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
          <input id="admSeed" type="number" value="${d.world.seed}" style="width:150px;" />
          <select id="admScale">
            <option value="compact" ${d.world.scale === 'compact' ? 'selected' : ''}>Compact (400 mi)</option>
            <option value="standard" ${!d.world.scale || d.world.scale === 'standard' ? 'selected' : ''}>Standard (1200 mi)</option>
            <option value="epic" ${d.world.scale === 'epic' ? 'selected' : ''}>Epic (2400 mi)</option>
            <option value="titan" ${d.world.scale === 'titan' ? 'selected' : ''}>Titan (4000 mi)</option>
          </select>
          <button id="btnAdmGenSeed" class="primary">🌍 Generate Seed World</button>
        </div>
        <hr style="border-color:var(--border-soft);margin:14px 0;" />
        <h3 style="color:var(--gold-bright);margin-bottom:8px;">Upload Custom Campaign World Map</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <input id="admCustomName" value="Custom Campaign World" placeholder="World name..." />
          <input id="admCustomFile" type="file" accept="image/png,image/jpeg,image/webp" />
          <button id="btnAdmSwapCustom" class="success">🚀 Activate Live Hot-Swap</button>
        </div>
      </div>
    `;
    main.querySelector('#btnAdmGenSeed').onclick = async () => {
      await api('/api/world/seed', {
        method: 'POST',
        body: JSON.stringify({ seed: Number(main.querySelector('#admSeed').value), scale: main.querySelector('#admScale').value }),
      });
      statusMsg = '🌍 New scalable seed world activated live!';
      loadOverview();
    };
    main.querySelector('#admCustomFile').onchange = (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        uploadedImg = rd.result;
        statusMsg = `🖼️ Map "${f.name}" ready for live hot-swap!`;
        renderModule();
      };
      rd.readAsDataURL(f);
    };
    main.querySelector('#btnAdmSwapCustom').onclick = async () => {
      if (!uploadedImg) {
        statusMsg = '❌ Please select a PNG, JPG, or WebP image first.';
        renderModule();
        return;
      }
      const r = await api('/api/world/packs', {
        method: 'POST',
        body: JSON.stringify({
          pack: {
            name: main.querySelector('#admCustomName').value || 'Custom World',
            mode: 'custom-image',
            imageDataUrl: uploadedImg,
            settlements: d.world.settlements,
            battleMapAnchors: d.world.battleMapAnchors,
            roads: d.world.roads,
          },
          activate: true,
        }),
      });
      statusMsg = r.ok ? '✅ Custom world map activated live with zero downtime!' : `❌ ${r.errors?.join(', ') || r.error}`;
      loadOverview();
    };
  } else if (activeMod === 'economy') {
    main.innerHTML = `
      ${toast}
      <div class="card">
        <h2>⚖️ PF2e Economy &amp; Auction House Controls</h2>
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:14px;flex-wrap:wrap;">
          <label>Auction House Tax Rate (%): <input id="inpTax" type="number" min="0" max="25" value="${d.economy.taxRatePct}" style="width:80px;" /></label>
          <button id="btnSaveTax" class="primary">Save</button>
          <button id="btnAdmSimMarket">📈 Simulate +30 Trades</button>
        </div>
        <table>
          <thead><tr><th>Item</th><th>PF2e Base</th><th>Last Price</th><th>VWAP</th><th>vs Base</th><th>Volume</th></tr></thead>
          <tbody>
            ${d.economy.priceStats.map((s) => `
              <tr>
                <td><strong>${escapeHtml(s.name)}</strong></td>
                <td>${formatCp(s.basePriceCp)}</td>
                <td>${formatCp(s.lastCp)}</td>
                <td>${formatCp(s.vwapCp)}</td>
                <td>${s.vsBasePct >= 0 ? '+' : ''}${s.vsBasePct}%</td>
                <td>${s.totalVolume}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    main.querySelector('#btnSaveTax').onclick = async () => {
      await api('/api/admin/economy/tax', {
        method: 'POST',
        body: JSON.stringify({ taxRatePct: Number(main.querySelector('#inpTax').value) }),
      });
      statusMsg = '✅ Market tax rate updated!';
      loadOverview();
    };
    main.querySelector('#btnAdmSimMarket').onclick = async () => {
      await api('/api/economy/simulate', { method: 'POST', body: JSON.stringify({ count: 30 }) });
      statusMsg = '📈 Simulated 30 market trades!';
      loadOverview();
    };
  } else if (activeMod === 'settings') {
    main.innerHTML = `
      ${toast}
      <div class="card">
        <h2>⚙️ Live World Controls, Global Broadcast &amp; MMO Bot Swarm</h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
          <button id="btnTogglePause" class="${d.telemetry.worldPaused ? 'success' : 'danger'}">${d.telemetry.worldPaused ? '▶️ Resume World' : '⏸️ Pause World Globally'}</button>
          <button data-adm-bots="0">🛑 0 Bots</button>
          <button data-adm-bots="100" class="primary">🤖 100 MMO Bots</button>
          <button data-adm-bots="500" class="primary">🤖 500 MMO Bots</button>
        </div>
        <div style="display:flex;gap:8px;margin-bottom:16px;">
          <input id="inpAnnounce" placeholder="Send a global server announcement to all connected players..." style="flex:1;" />
          <button id="btnSendAnnounce" class="primary">📢 Broadcast</button>
        </div>
        <h3 style="color:var(--gold-bright);margin-bottom:8px;">🔑 Rotate Admin Password (Current: ${d.isDefaultPassword ? 'Default 1234' : 'Custom'})</h3>
        <div style="display:flex;gap:8px;">
          <input id="inpNewPwd" type="password" placeholder="New admin password (min. 4 characters)" />
          <button id="btnRotatePwd" class="primary">Rotate Password</button>
        </div>
      </div>
    `;
    main.querySelector('#btnTogglePause').onclick = async () => {
      await api('/api/admin/pause', { method: 'POST', body: JSON.stringify({}) });
      statusMsg = '⏸️ Global world pause toggled!';
      loadOverview();
    };
    main.querySelectorAll('[data-adm-bots]').forEach((b) => {
      b.onclick = async () => {
        await api('/api/admin/bots', { method: 'POST', body: JSON.stringify({ count: Number(b.dataset.admBots) }) });
        statusMsg = `🤖 MMO bot swarm set to ${b.dataset.admBots}!`;
        loadOverview();
      };
    });
    main.querySelector('#btnSendAnnounce').onclick = async () => {
      const text = main.querySelector('#inpAnnounce').value.trim();
      if (!text) return;
      await api('/api/admin/announce', { method: 'POST', body: JSON.stringify({ text }) });
      statusMsg = '📢 Global announcement sent to all connected players!';
      loadOverview();
    };
    main.querySelector('#btnRotatePwd').onclick = async () => {
      const newPassword = main.querySelector('#inpNewPwd').value;
      const r = await api('/api/admin/rotate-password', { method: 'POST', body: JSON.stringify({ newPassword }) });
      statusMsg = r.ok ? '🔑 Admin password rotated successfully!' : `❌ ${r.error}`;
      loadOverview();
    };
  } else if (activeMod === 'audit') {
    main.innerHTML = `
      <div class="card">
        <h2>📋 Immutable Audit Logs (Latest ${d.auditLogs.length} Entries)</h2>
        <table>
          <thead><tr><th>Timestamp</th><th>Actor</th><th>Role</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
          <tbody>
            ${d.auditLogs.map((l) => `
              <tr>
                <td>${new Date(l.ts).toLocaleString('en-US')}</td>
                <td><strong>${escapeHtml(l.actor)}</strong></td>
                <td>${escapeHtml(l.role)}</td>
                <td><code>${escapeHtml(l.action)}</code></td>
                <td>${escapeHtml(l.target || '—')}</td>
                <td class="muted">${l.details ? escapeHtml(JSON.stringify(l.details)) : '—'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }
}

document.getElementById('btnAdminLogin').onclick = async () => {
  const password = document.getElementById('inpAdminPassword').value;
  const actor = document.getElementById('inpAdminActor').value || 'Admin';
  const r = await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ password, actor }) });
  const errBox = document.getElementById('loginError');
  if (r.ok) {
    adminToken = r.token;
    errBox.classList.add('hidden');
    showDashboard();
  } else {
    errBox.textContent = r.error || 'Sign-in failed.';
    errBox.classList.remove('hidden');
  }
};

document.getElementById('inpAdminPassword').onkeydown = (e) => {
  if (e.key === 'Enter') document.getElementById('btnAdminLogin').click();
};
document.getElementById('btnRefreshAdm').onclick = () => loadOverview();
document.getElementById('btnLogoutAdm').onclick = async () => {
  await api('/api/admin/logout', { method: 'POST' });
  adminToken = '';
  showLogin();
};
document.querySelectorAll('#admNav button').forEach((b) => {
  b.onclick = () => {
    activeMod = b.dataset.mod;
    renderModule();
  };
});

// Auto-check existing cookie session on page load
api('/api/admin/me').then((r) => {
  if (r.authenticated) showDashboard();
  else showLogin();
});

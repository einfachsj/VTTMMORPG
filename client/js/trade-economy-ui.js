/**
 * VTTMMORPG // Pathfinder 2E Economy, Auction House OHLC Price Charts,
 * NPC Merchant, Live P2P Atomic Escrow Trading, Earn Income & Remaster Crafting UI
 */

import { apiBridge } from './api-bridge.js';
import { formatCp, coinsToCp } from '../shared/pf2e/economy-engine.js';
import { ALL_ITEMS } from '../shared/pf2e/equipment.js';

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderEconomyModal({ character, allCharacters, container, tabsEl, onCharacterUpdated }) {
  let activeTab = 'auction';
  let marketData = null;
  let npcData = null;
  let selectedStatItem = 'minor-healing-potion';
  let activeP2P = null;
  let statusBanner = '';

  const tabs = [
    { id: 'auction', label: '📈 Auction House & Price Stats' },
    { id: 'npc', label: '🏪 NPC Merchant' },
    { id: 'p2p', label: '🤝 P2P Escrow Trade' },
    { id: 'downtime', label: '⚒️ Earn Income & Crafting' },
  ];

  async function refresh() {
    const [m, n] = await Promise.all([
      apiBridge.apiFetch('/api/economy/market'),
      apiBridge.apiFetch('/api/economy/npc?settlementLevel=8'),
    ]);
    marketData = m;
    npcData = n;
    draw();
  }

  function drawPriceChart(canvas, stat) {
    if (!canvas || !stat) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090d18';
    ctx.fillRect(0, 0, w, h);

    const candles = stat.candles || [];
    if (candles.length === 0) {
      ctx.fillStyle = '#93a1bc';
      ctx.font = '12px Inter, sans-serif';
      ctx.fillText('No trade data yet — click "Simulate +30 Market Trades"!', 20, h / 2);
      return;
    }

    const allPrices = [...candles.flatMap((c) => [c.high, c.low]), stat.basePriceCp];
    const minP = Math.min(...allPrices) * 0.94;
    const maxP = Math.max(...allPrices) * 1.06;
    const range = Math.max(1, maxP - minP);
    const padL = 56;
    const padR = 16;
    const padT = 18;
    const padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const yOf = (p) => padT + plotH - ((p - minP) / range) * plotH;

    // PF2e Canonical Base Price dashed line
    const baseY = yOf(stat.basePriceCp);
    ctx.strokeStyle = 'rgba(212, 166, 74, 0.7)';
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, baseY);
    ctx.lineTo(w - padR, baseY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#f5cf7b';
    ctx.font = '10px Inter, sans-serif';
    ctx.fillText(`PF2e Base: ${formatCp(stat.basePriceCp)}`, padL + 4, baseY - 4);

    // Candles + Volume Bars
    const stepX = plotW / Math.max(1, candles.length);
    const maxVol = Math.max(1, ...candles.map((c) => c.volume));
    candles.forEach((c, idx) => {
      const cx = padL + idx * stepX + stepX / 2;
      const up = c.close >= c.open;
      // Volume bar at bottom
      const vh = (c.volume / maxVol) * (plotH * 0.22);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.18)';
      ctx.fillRect(cx - stepX * 0.3, padT + plotH - vh, stepX * 0.6, vh);

      // Wick
      ctx.strokeStyle = up ? '#22c55e' : '#ef4444';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, yOf(c.high));
      ctx.lineTo(cx, yOf(c.low));
      ctx.stroke();

      // Body
      const topY = yOf(Math.max(c.open, c.close));
      const botY = yOf(Math.min(c.open, c.close));
      ctx.fillStyle = up ? '#22c55e' : '#ef4444';
      ctx.fillRect(cx - stepX * 0.28, topY, Math.max(4, stepX * 0.56), Math.max(3, botY - topY));
    });

    // Y axis labels
    ctx.fillStyle = '#93a1bc';
    ctx.font = '10px Inter, sans-serif';
    ctx.fillText(formatCp(Math.round(maxP)), 4, padT + 8);
    ctx.fillText(formatCp(Math.round(minP)), 4, padT + plotH);
  }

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

    const charCp = coinsToCp(character?.coins || {});
    const banner = statusBanner ? `<div class="issue-item tip" style="margin-bottom:10px;">${statusBanner}</div>` : '';

    if (activeTab === 'auction') {
      const stats = marketData?.priceStats || [];
      const curStat = stats.find((s) => s.itemId === selectedStatItem) || stats[0];
      container.innerHTML = `
        ${banner}
        <div class="grid-2" style="margin-bottom:12px;">
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
              <h3 style="margin:0;">PF2e OHLC Price Statistics</h3>
              <select id="selChartItem">
                ${stats.map((s) => `<option value="${s.itemId}" ${s.itemId === curStat?.itemId ? 'selected' : ''}>${escapeHtml(s.name)} (Vol: ${s.totalVolume})</option>`).join('')}
              </select>
            </div>
            <canvas id="marketChart" width="510" height="200" style="width:100%;border-radius:8px;border:1px solid var(--border-soft);"></canvas>
            ${curStat ? `
              <div class="grid-4" style="margin-top:8px;">
                <div class="pill gold">Last: ${formatCp(curStat.lastCp)}</div>
                <div class="pill">VWAP: ${formatCp(curStat.vwapCp)}</div>
                <div class="pill ${curStat.vsBasePct >= 0 ? 'green' : 'red'}">vs Base: ${curStat.vsBasePct >= 0 ? '+' : ''}${curStat.vsBasePct}%</div>
                <div class="pill purple">D/S Ratio: ${curStat.demandSupplyRatio}</div>
              </div>
            ` : ''}
          </div>

          <div class="card">
            <h3>Market Actions (Your Coin: <span class="gold">${formatCp(charCp)}</span>)</h3>
            <p class="muted" style="font-size:0.78rem;margin-bottom:8px;">Market Tax: ${marketData?.taxRatePct ?? 5}% · Listing Fee: 2% (Gold Sink)</p>
            <div style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap;">
              <select id="selSellItem" style="flex:1;">
                ${(character?.inventory || []).map((i) => `<option value="${i.itemId}">${escapeHtml(ALL_ITEMS[i.itemId]?.name || i.itemId)} (×${i.qty || 1})</option>`).join('') || '<option value="">No items in inventory</option>'}
              </select>
              <input id="inpSellPrice" type="number" min="1" value="120" style="width:96px;" title="Unit price in cp" placeholder="Price (cp)" />
              <button id="btnPlaceSell" class="primary">List for Sale</button>
            </div>
            <button id="btnSimMarket" style="width:100%;">📊 Simulate +30 Market Trades (Refresh Charts)</button>
          </div>
        </div>

        <div class="card">
          <h3>Active Auction House Listings (${(marketData?.openOrders || []).length})</h3>
          <table class="data-table">
            <thead>
              <tr><th>Side</th><th>Item</th><th>Qty</th><th>Unit Price</th><th>Seller</th><th>Action</th></tr>
            </thead>
            <tbody>
              ${(marketData?.openOrders || []).slice(0, 18).map((o) => `
                <tr>
                  <td><span class="pill ${o.side === 'sell' ? 'gold' : 'green'}">${escapeHtml(o.side.toUpperCase())}</span></td>
                  <td><strong>${escapeHtml(o.itemName)}</strong></td>
                  <td>${o.qty}</td>
                  <td>${formatCp(o.unitPriceCp)}</td>
                  <td class="muted">${escapeHtml(o.sellerName)}</td>
                  <td>${o.side === 'sell' ? `<button class="success" data-buyout="${o.id}">Buyout</button>` : '—'}</td>
                </tr>
              `).join('') || '<tr><td colspan="6" class="muted">No active listings right now.</td></tr>'}
            </tbody>
          </table>
        </div>
      `;

      drawPriceChart(container.querySelector('#marketChart'), curStat);
      const sel = container.querySelector('#selChartItem');
      if (sel) {
        sel.onchange = (e) => {
          selectedStatItem = e.target.value;
          draw();
        };
      }
      container.querySelector('#btnSimMarket').onclick = async () => {
        await apiBridge.apiFetch('/api/economy/simulate', { method: 'POST', body: JSON.stringify({ count: 30 }) });
        statusBanner = '📈 Simulated 30 PF2e market trades and refreshed OHLC candles.';
        await refresh();
      };
      container.querySelector('#btnPlaceSell').onclick = async () => {
        const itemId = container.querySelector('#selSellItem')?.value;
        if (!itemId) {
          statusBanner = '❌ Select an item from your inventory to list.';
          draw();
          return;
        }
        const unitPriceCp = Number(container.querySelector('#inpSellPrice')?.value || 100);
        const r = await apiBridge.apiFetch('/api/economy/orders', {
          method: 'POST',
          body: JSON.stringify({ charId: character.id, side: 'sell', itemId, qty: 1, unitPriceCp }),
        });
        statusBanner = r.ok ? '✅ Sell order listed on the Auction House!' : `❌ ${escapeHtml(r.error || 'Could not post listing.')}`;
        if (r.character) onCharacterUpdated?.(r.character);
        await refresh();
      };
      container.querySelectorAll('[data-buyout]').forEach((b) => {
        b.onclick = async () => {
          const r = await apiBridge.apiFetch(`/api/economy/orders/${b.dataset.buyout}/buyout`, {
            method: 'POST',
            body: JSON.stringify({ buyerCharId: character.id }),
          });
          statusBanner = r.ok
            ? `✅ Buyout complete (${formatCp(r.totalCost)})!`
            : `❌ ${escapeHtml(r.error || 'Buyout failed.')}`;
          if (r.buyer) onCharacterUpdated?.(r.buyer);
          await refresh();
        };
      });
    } else if (activeTab === 'npc') {
      const items = npcData?.items || [];
      container.innerHTML = `
        ${banner}
        <div class="card">
          <h3>🏪 Wayfarer Bazaar NPC Merchant (Settlement Level 8) — Your Coin: <span class="gold">${formatCp(charCp)}</span></h3>
          <p class="muted" style="font-size:0.78rem;margin-bottom:8px;">Standard items sell back at 50% value; <strong>Trade Goods</strong> sell at 100% value.</p>
          <table class="data-table">
            <thead>
              <tr><th>Item</th><th>Lvl</th><th>Buy Price</th><th>Sell (NPC)</th><th>Action</th></tr>
            </thead>
            <tbody>
              ${items.slice(0, 24).map((i) => `
                <tr>
                  <td><strong>${escapeHtml(i.name)}</strong> ${i.tradeGood ? '<span class="pill gold">100% Trade Good</span>' : ''}</td>
                  <td>L${i.level}</td>
                  <td>${formatCp(i.quote.buyPriceCp)}</td>
                  <td>${formatCp(i.quote.sellPriceCp)}</td>
                  <td style="display:flex;gap:6px;">
                    <button class="primary" data-npc-buy="${i.id}" ${i.availability.available ? '' : 'disabled'}>Buy</button>
                    <button data-npc-sell="${i.id}">Sell</button>
                  </td>
                </tr>
              `).join('') || '<tr><td colspan="5" class="muted">Loading merchant inventory...</td></tr>'}
            </tbody>
          </table>
        </div>
      `;
      container.querySelectorAll('[data-npc-buy]').forEach((b) => {
        b.onclick = async () => {
          const r = await apiBridge.apiFetch('/api/economy/npc/buy', {
            method: 'POST',
            body: JSON.stringify({ charId: character.id, itemId: b.dataset.npcBuy, qty: 1, settlementLevel: 8 }),
          });
          statusBanner = r.ok
            ? `✅ Purchased for ${formatCp(r.paidCp)}!`
            : `❌ ${escapeHtml(r.error || 'Purchase failed.')}`;
          if (r.character) onCharacterUpdated?.(r.character);
          draw();
        };
      });
      container.querySelectorAll('[data-npc-sell]').forEach((b) => {
        b.onclick = async () => {
          const r = await apiBridge.apiFetch('/api/economy/npc/sell', {
            method: 'POST',
            body: JSON.stringify({ charId: character.id, itemId: b.dataset.npcSell, qty: 1 }),
          });
          statusBanner = r.ok
            ? `✅ Sold for ${formatCp(r.gainedCp)}!`
            : `❌ ${escapeHtml(r.error || 'Sale failed.')}`;
          if (r.character) onCharacterUpdated?.(r.character);
          draw();
        };
      });
    } else if (activeTab === 'p2p') {
      const others = (allCharacters || []).filter((c) => c.id !== character.id);
      container.innerHTML = `
        ${banner}
        <div class="card" style="margin-bottom:12px;">
          <h3>🤝 Atomic P2P Live Escrow Trade (Dual-Lock + Anti-Dupe)</h3>
          ${!activeP2P ? `
            ${others.length ? `
              <div style="display:flex;gap:8px;align-items:center;">
                <select id="selPartner" style="flex:1;">
                  ${others.map((c) => `<option value="${c.id}">${escapeHtml(c.name)} (${formatCp(coinsToCp(c.coins || {}))})</option>`).join('')}
                </select>
                <button id="btnOpenTrade" class="primary">Open Trade Window</button>
              </div>
            ` : '<p class="muted">Create or load a second character to test live P2P escrow trading.</p>'}
          ` : `
            <div class="pill purple" style="margin-bottom:10px;">Offer Hash: ${escapeHtml(activeP2P.offerHash)} · Status: ${escapeHtml(activeP2P.status.toUpperCase())}</div>
            <div class="grid-2">
              <div class="card">
                <h3>You: ${escapeHtml(activeP2P.partyA.name)} (${activeP2P.partyA.locked ? '🔒 Locked' : '🔓 Open'})</h3>
                <label>Offer Coin (cp): <input id="inpOfferCpA" type="number" min="0" value="${activeP2P.partyA.cp}" style="width:110px;" /></label>
                <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
                  <button id="btnUpdateA">Set Offer</button>
                  <button id="btnLockA" class="primary">🔒 Lock</button>
                  <button id="btnConfirmA" class="success" ${activeP2P.partyA.locked && activeP2P.partyB.locked ? '' : 'disabled'}>✅ Confirm</button>
                </div>
              </div>
              <div class="card">
                <h3>Partner: ${escapeHtml(activeP2P.partyB.name)} (${activeP2P.partyB.locked ? '🔒 Locked' : '🔓 Open'})</h3>
                <div class="muted" style="margin-bottom:8px;">Offering: ${formatCp(activeP2P.partyB.cp)} · Items: ${activeP2P.partyB.items.map((i) => `${i.qty}× ${escapeHtml(i.itemId)}`).join(', ') || 'None'}</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button id="btnSimPartnerOffer">Partner Offers 100 cp + Locks</button>
                  <button id="btnConfirmB" class="success" ${activeP2P.partyA.locked && activeP2P.partyB.locked ? '' : 'disabled'}>Partner Confirms</button>
                </div>
              </div>
            </div>
            <button id="btnCancelTrade" class="danger" style="margin-top:10px;">Cancel Trade</button>
          `}
        </div>
      `;

      const openBtn = container.querySelector('#btnOpenTrade');
      if (openBtn) {
        openBtn.onclick = async () => {
          const partnerId = container.querySelector('#selPartner')?.value;
          const r = await apiBridge.apiFetch('/api/economy/p2p/open', {
            method: 'POST',
            body: JSON.stringify({ charIdA: character.id, charIdB: partnerId }),
          });
          if (r.ok) activeP2P = r.trade;
          else statusBanner = `❌ ${escapeHtml(r.error || 'Could not open trade.')}`;
          draw();
        };
      }
      if (activeP2P) {
        container.querySelector('#btnUpdateA').onclick = async () => {
          const cp = Number(container.querySelector('#inpOfferCpA').value || 0);
          const r = await apiBridge.apiFetch(`/api/economy/p2p/${activeP2P.id}/offer`, {
            method: 'POST',
            body: JSON.stringify({ charId: activeP2P.partyA.charId, cp, items: [] }),
          });
          if (r.ok) {
            activeP2P = r.trade;
            statusBanner = '🔓 Offer updated — dual-lock automatically reset (anti-bait-and-switch protection).';
          } else {
            statusBanner = `❌ ${escapeHtml(r.error || 'Offer update failed.')}`;
          }
          draw();
        };
        container.querySelector('#btnLockA').onclick = async () => {
          const r = await apiBridge.apiFetch(`/api/economy/p2p/${activeP2P.id}/lock`, {
            method: 'POST',
            body: JSON.stringify({ charId: activeP2P.partyA.charId }),
          });
          if (r.ok) activeP2P = r.trade;
          draw();
        };
        container.querySelector('#btnSimPartnerOffer').onclick = async () => {
          await apiBridge.apiFetch(`/api/economy/p2p/${activeP2P.id}/offer`, {
            method: 'POST',
            body: JSON.stringify({ charId: activeP2P.partyB.charId, cp: 100, items: [] }),
          });
          const r = await apiBridge.apiFetch(`/api/economy/p2p/${activeP2P.id}/lock`, {
            method: 'POST',
            body: JSON.stringify({ charId: activeP2P.partyB.charId }),
          });
          if (r.ok) activeP2P = r.trade;
          draw();
        };
        const doConfirm = async (cid) => {
          const r = await apiBridge.apiFetch(`/api/economy/p2p/${activeP2P.id}/confirm`, {
            method: 'POST',
            body: JSON.stringify({ charId: cid, offerHash: activeP2P.offerHash }),
          });
          if (r.ok && r.committed) {
            statusBanner = '✅ Atomic P2P trade completed and recorded in the trade ledger!';
            if (r.charA) onCharacterUpdated?.(r.charA);
            activeP2P = null;
          } else if (r.ok) {
            activeP2P = r.trade;
            statusBanner = '⏳ One party confirmed — awaiting second confirmation.';
          } else {
            statusBanner = `❌ ${escapeHtml(r.error || 'Confirmation failed.')}`;
          }
          draw();
        };
        container.querySelector('#btnConfirmA').onclick = () => doConfirm(activeP2P.partyA.charId);
        container.querySelector('#btnConfirmB').onclick = () => doConfirm(activeP2P.partyB.charId);
        container.querySelector('#btnCancelTrade').onclick = async () => {
          await apiBridge.apiFetch(`/api/economy/p2p/${activeP2P.id}/cancel`, { method: 'POST' });
          activeP2P = null;
          draw();
        };
      }
    } else if (activeTab === 'downtime') {
      container.innerHTML = `
        ${banner}
        <div class="grid-2">
          <div class="card">
            <h3>💰 PF2e Earn Income (L0–20 Table)</h3>
            <div style="display:flex;flex-direction:column;gap:8px;">
              <label>Task Level: <input id="inpEiLevel" type="number" min="0" max="20" value="${character.level || 1}" style="width:80px;" /></label>
              <label>Days: <input id="inpEiDays" type="number" min="1" max="14" value="4" style="width:80px;" /></label>
              <button id="btnRunEi" class="primary">🎲 Roll Earn Income</button>
            </div>
          </div>
          <div class="card">
            <h3>⚒️ PF2e Remaster Crafting</h3>
            <div style="display:flex;flex-direction:column;gap:8px;">
              <label>Item to Craft:
                <select id="selCraftItem" style="width:100%;margin-top:4px;">
                  <option value="minor-healing-potion">Healing Potion (Minor, L1 — Batch of 4 eligible)</option>
                  <option value="lesser-alchemists-fire">Alchemist's Fire (Lesser, L1)</option>
                  <option value="steel-shield">Steel Shield (L0)</option>
                  <option value="longsword">Longsword (L0)</option>
                </select>
              </label>
              <label style="cursor:pointer;"><input type="checkbox" id="chkBatch" checked /> Batch of 4 (Consumables)</label>
              <button id="btnRunCraft" class="primary">⚒️ Roll Craft Check</button>
            </div>
          </div>
        </div>
      `;
      container.querySelector('#btnRunEi').onclick = async () => {
        const r = await apiBridge.apiFetch('/api/economy/earn-income', {
          method: 'POST',
          body: JSON.stringify({
            charId: character.id,
            taskLevel: Number(container.querySelector('#inpEiLevel').value),
            days: Number(container.querySelector('#inpEiDays').value),
            proficiencyRank: 1,
            skillModifier: 7,
            settlementLevel: 8,
          }),
        });
        if (r.ok && r.result) {
          const outcomeLabel = r.result.check?.labelEn || r.result.check?.label || r.result.check?.key || 'Result';
          statusBanner = `💰 Earn Income (${escapeHtml(outcomeLabel)}, d20=${r.result.check.dieRoll}): earned <strong>+${escapeHtml(r.result.formatted)}</strong>!`;
          if (r.character) onCharacterUpdated?.(r.character);
        } else {
          statusBanner = `❌ ${escapeHtml(r.error || 'Earn Income check failed.')}`;
        }
        draw();
      };
      container.querySelector('#btnRunCraft').onclick = async () => {
        const r = await apiBridge.apiFetch('/api/economy/craft', {
          method: 'POST',
          body: JSON.stringify({
            charId: character.id,
            itemId: container.querySelector('#selCraftItem').value,
            crafterLevel: Math.max(1, character.level || 1),
            craftingRank: 1,
            craftingModifier: 8,
            batchConsumable: container.querySelector('#chkBatch').checked,
          }),
        });
        statusBanner = r.ok
          ? `⚒️ ${escapeHtml(r.result.summaryEn || r.result.summary || 'Crafting check completed!')}`
          : `❌ ${escapeHtml(r.error || 'Crafting check failed.')}`;
        if (r.character) onCharacterUpdated?.(r.character);
        draw();
      };
    }
  }

  refresh();
}

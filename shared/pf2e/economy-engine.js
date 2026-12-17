/**
 * AETHERFALL // Pathfinder 2E (Remaster) Economy, Trading & Price Statistics Engine
 * Strict integer cp arithmetic (1 pp = 1000 cp, 1 gp = 100 cp, 1 sp = 10 cp).
 * Includes PF2e Settlement Availability, 50%/100% Sell Quotes, Earn Income L0-20,
 * Remaster Crafting, Supply/Demand Price Stats (OHLC/Volume/VWAP) & P2P Offer Hashing!
 */

import {
  COIN_VALUES_CP,
  EARN_INCOME_TABLE_CP,
  DEGREE_OF_SUCCESS,
  PROFICIENCY as P,
  getLevelBasedDC,
} from './constants.js';
import { performCheck, createDefaultRng } from './math.js';
import { getItemById } from './equipment.js';

// =============================================================================
// 1. Canonical Integer-cp Currency Helpers
// =============================================================================

export function coinsToCp(coins = {}) {
  return Math.max(0, Math.trunc(Number(coins.cp) || 0))
    + Math.max(0, Math.trunc(Number(coins.sp) || 0)) * COIN_VALUES_CP.sp
    + Math.max(0, Math.trunc(Number(coins.gp) || 0)) * COIN_VALUES_CP.gp
    + Math.max(0, Math.trunc(Number(coins.pp) || 0)) * COIN_VALUES_CP.pp;
}

export function cpToCoins(totalCp = 0) {
  let rem = Math.max(0, Math.trunc(Number(totalCp) || 0));
  const pp = Math.floor(rem / 1000); rem %= 1000;
  const gp = Math.floor(rem / 100);  rem %= 100;
  const sp = Math.floor(rem / 10);   rem %= 10;
  return { pp, gp, sp, cp: rem };
}

export function formatCp(totalCp = 0) {
  const c = cpToCoins(totalCp);
  const parts = [];
  if (c.pp) parts.push(`${c.pp} pp`);
  if (c.gp) parts.push(`${c.gp} gp`);
  if (c.sp) parts.push(`${c.sp} sp`);
  if (c.cp || parts.length === 0) parts.push(`${c.cp} cp`);
  return parts.join(' ');
}

// =============================================================================
// 2. PF2e Settlement Availability & Buy/Sell Quotes (Zero-Arbitrage Protected)
// =============================================================================

export function evaluateMarketAvailability(itemId, settlementLevel = 4) {
  const item = getItemById(itemId);
  if (!item) return { available: false, reason: 'Unbekanntes Item.' };
  if ((item.level || 0) > settlementLevel) {
    return {
      available: false,
      reason: `Item-Level ${item.level} übersteigt Settlement-Level ${settlementLevel}.`,
    };
  }
  return { available: true, reason: null };
}

/**
 * Computes NPC buy & sell quotes with PF2e 50% standard / 100% trade-good rule
 * and strict zero-arbitrage guard (sellPrice <= buyPrice always!).
 */
export function calculateNpcQuote(itemId, { settlementFactor = 1.0, overstockCount = 0 } = {}) {
  const item = getItemById(itemId);
  if (!item) throw new Error(`Unknown item: ${itemId}`);
  const baseCp = Math.max(1, item.priceCp || 1);
  const clampedFactor = Math.max(0.85, Math.min(1.15, Number(settlementFactor) || 1.0));
  const buyPriceCp = Math.max(1, Math.round(baseCp * clampedFactor));

  const baseSellRatio = item.tradeGood ? 1.0 : 0.5;
  const saturationDecay = Math.max(0.65, 1 - overstockCount * 0.03);
  const rawSell = Math.floor(baseCp * baseSellRatio * saturationDecay);
  const sellPriceCp = Math.min(buyPriceCp, Math.max(1, rawSell));

  return {
    itemId,
    name: item.name,
    basePriceCp: baseCp,
    buyPriceCp,
    sellPriceCp,
    isTradeGood: Boolean(item.tradeGood),
  };
}

// =============================================================================
// 3. PF2e Earn Income (Task Level 0..20 × Proficiency × Degree of Success)
// =============================================================================

export function resolveEarnIncome({
  taskLevel = 1,
  proficiencyRank = P.TRAINED,
  skillModifier = 5,
  days = 1,
  settlementLevel = 4,
  rng = createDefaultRng(),
} = {}) {
  const cappedTask = Math.max(0, Math.min(20, Math.min(taskLevel, settlementLevel)));
  const dc = getLevelBasedDC(cappedTask);
  const check = performCheck({ baseModifier: skillModifier, dc, rng });
  const rankKey = ['', 'trained', 'expert', 'master', 'legendary'][Math.max(1, Math.min(4, proficiencyRank))] || 'trained';

  let dailyCp = 0;
  if (check.degree === DEGREE_OF_SUCCESS.CRITICAL_SUCCESS) {
    const critRow = EARN_INCOME_TABLE_CP[Math.min(20, cappedTask + 1)];
    dailyCp = critRow[rankKey];
  } else if (check.degree === DEGREE_OF_SUCCESS.SUCCESS) {
    dailyCp = EARN_INCOME_TABLE_CP[cappedTask][rankKey];
  } else if (check.degree === DEGREE_OF_SUCCESS.FAILURE) {
    dailyCp = EARN_INCOME_TABLE_CP[cappedTask].fail;
  } else {
    dailyCp = 0;
  }

  const totalEarnedCp = dailyCp * Math.max(1, Math.floor(days));
  return {
    taskLevel: cappedTask,
    dc,
    check,
    dailyCp,
    days: Math.max(1, Math.floor(days)),
    totalEarnedCp,
    formatted: formatCp(totalEarnedCp),
  };
}

// =============================================================================
// 4. PF2e Remaster Crafting (1 day with formula, 2 days without; 50% upfront)
// =============================================================================

export function resolveRemasterCraft({
  itemId,
  crafterLevel = 1,
  craftingRank = P.TRAINED,
  craftingModifier = 6,
  hasFormula = true,
  extraWorkDays = 0,
  batchConsumable = false,
  rng = createDefaultRng(),
} = {}) {
  const item = getItemById(itemId);
  if (!item) return { ok: false, error: 'Unbekanntes Item.' };
  const itemLevel = item.level || 0;

  if (craftingRank < P.TRAINED) return { ok: false, error: 'Benötigt mindestens Trained in Crafting.' };
  if (itemLevel > crafterLevel) return { ok: false, error: `Item-Level ${itemLevel} übersteigt Charakterstufe ${crafterLevel}.` };
  if (itemLevel >= 9 && craftingRank < P.MASTER) return { ok: false, error: 'Remaster-Regel: Items ab Level 9 benötigen Master in Crafting.' };
  if (itemLevel >= 17 && craftingRank < P.LEGENDARY) return { ok: false, error: 'Remaster-Regel: Items ab Level 17 benötigen Legendary in Crafting.' };

  const quantity = batchConsumable && item.kind === 'consumable' ? 4 : 1;
  const totalValueCp = (item.priceCp || 100) * quantity;
  const upfrontMaterialsCp = Math.ceil(totalValueCp * 0.5);
  const setupDays = hasFormula ? 1 : 2;
  const dc = getLevelBasedDC(itemLevel);
  const check = performCheck({ baseModifier: craftingModifier, dc, rng });

  if (check.degree === DEGREE_OF_SUCCESS.CRITICAL_FAILURE) {
    const lostCp = Math.floor(upfrontMaterialsCp * 0.1);
    return { ok: true, succeeded: false, check, quantity: 0, materialsLostCp: lostCp, setupDays, summary: `Kritischer Fehlschlag — 10% Rohmaterial (${formatCp(lostCp)}) verloren.` };
  }
  if (check.degree === DEGREE_OF_SUCCESS.FAILURE) {
    return { ok: true, succeeded: false, check, quantity: 0, materialsLostCp: 0, setupDays, summary: 'Fehlschlag — Rohmaterial bleibt vollständig erhalten.' };
  }

  const rankKey = ['', 'trained', 'expert', 'master', 'legendary'][Math.min(4, craftingRank)];
  const discountLvl = check.degree === DEGREE_OF_SUCCESS.CRITICAL_SUCCESS ? Math.min(20, crafterLevel + 1) : crafterLevel;
  const dailyDiscountCp = EARN_INCOME_TABLE_CP[Math.min(20, discountLvl)][rankKey];
  const discountCp = Math.min(totalValueCp - upfrontMaterialsCp, dailyDiscountCp * Math.max(0, Math.floor(extraWorkDays)));
  const remainingCostCp = Math.max(0, totalValueCp - upfrontMaterialsCp - discountCp);

  return {
    ok: true,
    succeeded: true,
    check,
    itemId,
    quantity,
    setupDays,
    extraWorkDays,
    upfrontMaterialsCp,
    discountCp,
    remainingCostCp,
    totalPaidCp: upfrontMaterialsCp + remainingCostCp,
    summary: `Erfolgreich ${quantity}× ${item.name} hergestellt (Gesamtkosten: ${formatCp(upfrontMaterialsCp + remainingCostCp)}, Ersparnis: ${formatCp(discountCp)})!`,
  };
}

// =============================================================================
// 5. Auction House Price Statistics (OHLC, VWAP, Spread, Supply/Demand Index)
// =============================================================================

export function computeMarketPriceStats(itemId, trades = [], activeSellOrders = [], activeBuyOrders = []) {
  const item = getItemById(itemId);
  const basePriceCp = item?.priceCp || 100;

  const prices = trades.map((t) => t.unitPriceCp).filter((p) => Number.isFinite(p) && p > 0);
  const totalVolume = trades.reduce((s, t) => s + (t.qty || 1), 0);
  const weightedSum = trades.reduce((s, t) => s + t.unitPriceCp * (t.qty || 1), 0);
  const vwapCp = totalVolume > 0 ? Math.round(weightedSum / totalVolume) : basePriceCp;

  const sortedPrices = [...prices].sort((a, b) => a - b);
  const medianCp = sortedPrices.length
    ? sortedPrices[Math.floor(sortedPrices.length / 2)]
    : basePriceCp;

  const minCp = sortedPrices.length ? sortedPrices[0] : basePriceCp;
  const maxCp = sortedPrices.length ? sortedPrices[sortedPrices.length - 1] : basePriceCp;
  const lastCp = prices.length ? prices[prices.length - 1] : basePriceCp;

  const bestAskCp = activeSellOrders.length ? Math.min(...activeSellOrders.map((o) => o.unitPriceCp)) : null;
  const bestBidCp = activeBuyOrders.length ? Math.max(...activeBuyOrders.map((o) => o.unitPriceCp)) : null;
  const spreadCp = bestAskCp !== null && bestBidCp !== null ? Math.max(0, bestAskCp - bestBidCp) : null;

  const supplyQty = activeSellOrders.reduce((s, o) => s + (o.qty || 1), 0);
  const demandQty = activeBuyOrders.reduce((s, o) => s + (o.qty || 1), 0);
  const demandSupplyRatio = Number(((demandQty + 1) / (supplyQty + 1)).toFixed(2));
  const vsBasePct = Number((((lastCp - basePriceCp) / Math.max(1, basePriceCp)) * 100).toFixed(1));

  // Build simple OHLC candles (group up to 16 recent buckets)
  const candles = [];
  const bucketSize = Math.max(1, Math.ceil(trades.length / 16));
  for (let i = 0; i < trades.length; i += bucketSize) {
    const slice = trades.slice(i, i + bucketSize);
    if (!slice.length) continue;
    candles.push({
      ts: slice[slice.length - 1].ts || Date.now(),
      open: slice[0].unitPriceCp,
      high: Math.max(...slice.map((x) => x.unitPriceCp)),
      low: Math.min(...slice.map((x) => x.unitPriceCp)),
      close: slice[slice.length - 1].unitPriceCp,
      volume: slice.reduce((s, x) => s + (x.qty || 1), 0),
    });
  }

  return {
    itemId,
    name: item?.name || itemId,
    basePriceCp,
    lastCp,
    vwapCp,
    medianCp,
    minCp,
    maxCp,
    bestAskCp,
    bestBidCp,
    spreadCp,
    totalVolume,
    supplyQty,
    demandQty,
    demandSupplyRatio,
    vsBasePct,
    candles,
  };
}

/** Deterministic isomorphic offer fingerprint for P2P Dual-Lock Anti-Bait-and-Switch */
export function computeTradeOfferFingerprint(offerA, offerB) {
  const canonical = JSON.stringify({
    a: {
      cp: Math.trunc(offerA?.cp || 0),
      items: (offerA?.items || []).map((i) => ({ itemId: i.itemId, qty: Math.trunc(i.qty || 1) })).sort((x, y) => x.itemId.localeCompare(y.itemId)),
    },
    b: {
      cp: Math.trunc(offerB?.cp || 0),
      items: (offerB?.items || []).map((i) => ({ itemId: i.itemId, qty: Math.trunc(i.qty || 1) })).sort((x, y) => x.itemId.localeCompare(y.itemId)),
    },
  });
  // Fast FNV-1a 64-bit hex digest (isomorphic, zero Node builtins)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

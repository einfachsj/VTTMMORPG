/**
 * AETHERFALL // Authoritative P2P Trade Escrow, Regional Auction House & Price Stats Service
 * Implements strict Dual-Lock P2P Anti-Bait-and-Switch, Atomic SQLite Transactions (Anti-Dupe),
 * Order Book Matching, Dynamic Price Statistics & NPC Merchant Quotes.
 */

import { ALL_ITEMS, getItemById } from '../../shared/pf2e/equipment.js';
import {
  coinsToCp,
  cpToCoins,
  computeMarketPriceStats,
  computeTradeOfferFingerprint,
  calculateNpcQuote,
  evaluateMarketAvailability,
  resolveEarnIncome,
  resolveRemasterCraft,
} from '../../shared/pf2e/economy-engine.js';

export class TradeMarketService {
  constructor(store, config) {
    this.store = store;
    this.config = config;
    /** @type {Map<string, object>} active P2P trades in memory */
    this.activeTrades = new Map();
    this.taxRatePct = config.marketTaxPct ?? 5;
  }

  // ===========================================================================
  // 1. Atomic P2P Live Trade Escrow (Dual-Lock + Fingerprint + Anti-Dupe!)
  // ===========================================================================

  openP2PTrade(charIdA, charIdB) {
    if (!charIdA || !charIdB || charIdA === charIdB) {
      return { ok: false, error: 'Zwei unterschiedliche Charaktere für Handel erforderlich.' };
    }
    const charA = this.store.getCharacter(charIdA);
    const charB = this.store.getCharacter(charIdB);
    if (!charA || !charB) return { ok: false, error: 'Charakter nicht gefunden.' };

    const id = `trade-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const session = {
      id,
      status: 'open',
      partyA: { charId: charA.id, name: charA.name, cp: 0, items: [], locked: false, confirmed: false },
      partyB: { charId: charB.id, name: charB.name, cp: 0, items: [], locked: false, confirmed: false },
      offerHash: '',
      createdAt: Date.now(),
    };
    session.offerHash = computeTradeOfferFingerprint(session.partyA, session.partyB);
    this.activeTrades.set(id, session);
    return { ok: true, trade: session };
  }

  updateP2POffer(tradeId, charId, { cp = 0, items = [] }) {
    const trade = this.activeTrades.get(tradeId);
    if (!trade || trade.status !== 'open') return { ok: false, error: 'Handel nicht mehr offen.' };
    const side = trade.partyA.charId === charId ? trade.partyA : (trade.partyB.charId === charId ? trade.partyB : null);
    if (!side) return { ok: false, error: 'Kein Teilnehmer dieses Handels.' };

    const cleanCp = Math.max(0, Math.trunc(Number(cp) || 0));
    const char = this.store.getCharacter(charId);
    if (!char) return { ok: false, error: 'Charakter nicht gefunden.' };
    if (cleanCp > coinsToCp(char.coins || {})) {
      return { ok: false, error: `Nicht genug Münzen (verfügbar: ${coinsToCp(char.coins || {})} cp).` };
    }

    // Verify ownership of offered items
    const cleanItems = [];
    for (const offer of (items || [])) {
      const qty = Math.max(1, Math.trunc(Number(offer.qty) || 1));
      const invItem = (char.inventory || []).find((i) => (i.itemId || i.id) === offer.itemId);
      if (!invItem || (invItem.qty || 1) < qty) {
        return { ok: false, error: `Du besitzt nicht genügend "${offer.itemId}".` };
      }
      cleanItems.push({ itemId: offer.itemId, qty });
    }

    side.cp = cleanCp;
    side.items = cleanItems;
    // CRITICAL ANTI-BAIT-AND-SWITCH: Any edit unlocks & unconfirms BOTH sides!
    trade.partyA.locked = false;
    trade.partyB.locked = false;
    trade.partyA.confirmed = false;
    trade.partyB.confirmed = false;
    trade.offerHash = computeTradeOfferFingerprint(trade.partyA, trade.partyB);
    return { ok: true, trade };
  }

  lockP2POffer(tradeId, charId) {
    const trade = this.activeTrades.get(tradeId);
    if (!trade || trade.status !== 'open') return { ok: false, error: 'Handel nicht offen.' };
    const side = trade.partyA.charId === charId ? trade.partyA : (trade.partyB.charId === charId ? trade.partyB : null);
    if (!side) return { ok: false, error: 'Kein Teilnehmer.' };
    side.locked = true;
    return { ok: true, trade };
  }

  /** Atomic Anti-Dupe Trade Commit inside SQLite BEGIN IMMEDIATE transaction! */
  confirmP2PTrade(tradeId, charId, expectedHash = null) {
    const trade = this.activeTrades.get(tradeId);
    if (!trade || trade.status !== 'open') return { ok: false, error: 'Handel nicht offen.' };
    if (!trade.partyA.locked || !trade.partyB.locked) {
      return { ok: false, error: 'Beide Seiten müssen zuerst ihr Angebot sperren (Dual-Lock)!' };
    }
    if (expectedHash && expectedHash !== trade.offerHash) {
      return { ok: false, error: 'Offer-Hash weicht ab (Angebot wurde verändert) — bitte neu prüfen!' };
    }
    const side = trade.partyA.charId === charId ? trade.partyA : (trade.partyB.charId === charId ? trade.partyB : null);
    if (!side) return { ok: false, error: 'Kein Teilnehmer.' };
    side.confirmed = true;

    if (!trade.partyA.confirmed || !trade.partyB.confirmed) {
      return { ok: true, committed: false, trade };
    }

    // ATOMIC SQLITE TRANSACTION — guarantees ZERO item/coin duplication!
    const db = this.store.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      const charA = this.store.getCharacter(trade.partyA.charId);
      const charB = this.store.getCharacter(trade.partyB.charId);
      if (!charA || !charB) throw new Error('Charakter existiert nicht mehr.');

      const cpA = coinsToCp(charA.coins || {});
      const cpB = coinsToCp(charB.coins || {});
      if (trade.partyA.cp > cpA) throw new Error(`${charA.name} hat nicht mehr genügend Münzen!`);
      if (trade.partyB.cp > cpB) throw new Error(`${charB.name} hat nicht mehr genügend Münzen!`);

      // Helper to transfer items strictly
      const takeItems = (char, offers) => {
        const inv = structuredClone(char.inventory || []);
        for (const o of offers) {
          const found = inv.find((i) => (i.itemId || i.id) === o.itemId);
          if (!found || (found.qty || 1) < o.qty) throw new Error(`Anti-Dupe-Abbruch: ${char.name} fehlt ${o.itemId}!`);
          found.qty = (found.qty || 1) - o.qty;
        }
        return inv.filter((i) => (i.qty || 1) > 0);
      };

      const giveItems = (inv, offers) => {
        for (const o of offers) {
          const existing = inv.find((i) => (i.itemId || i.id) === o.itemId);
          if (existing) existing.qty = (existing.qty || 1) + o.qty;
          else inv.push({ itemId: o.itemId, qty: o.qty, equipped: false });
        }
        return inv;
      };

      const nextInvA = giveItems(takeItems(charA, trade.partyA.items), trade.partyB.items);
      const nextInvB = giveItems(takeItems(charB, trade.partyB.items), trade.partyA.items);

      charA.inventory = nextInvA;
      charB.inventory = nextInvB;
      charA.coins = cpToCoins(cpA - trade.partyA.cp + trade.partyB.cp);
      charB.coins = cpToCoins(cpB - trade.partyB.cp + trade.partyA.cp);

      this.store.saveCharacter(charA, charA.ownerId);
      this.store.saveCharacter(charB, charB.ownerId);

      db.prepare('INSERT INTO trade_ledger (id, party_a, party_b, offer_hash, payload_json, ts) VALUES (?, ?, ?, ?, ?, ?)').run(
        trade.id, charA.id, charB.id, trade.offerHash, JSON.stringify({ partyA: trade.partyA, partyB: trade.partyB }), Date.now()
      );

      db.exec('COMMIT');
      trade.status = 'completed';
      this.activeTrades.delete(trade.id);
      return { ok: true, committed: true, trade, charA, charB };
    } catch (err) {
      db.exec('ROLLBACK');
      trade.status = 'cancelled';
      this.activeTrades.delete(trade.id);
      return { ok: false, error: err.message };
    }
  }

  cancelP2PTrade(tradeId) {
    const t = this.activeTrades.get(tradeId);
    if (!t) return false;
    t.status = 'cancelled';
    this.activeTrades.delete(tradeId);
    return true;
  }

  // ===========================================================================
  // 2. Regional Auction House, Order Book & PF2e Price Statistics
  // ===========================================================================

  listMarketOverview(settlementId = 'grand_bazaar') {
    const openOrders = this.store.db.prepare('SELECT * FROM market_orders WHERE status = "open" ORDER BY created_at DESC LIMIT 300').all();
    const recentTrades = this.store.db.prepare('SELECT * FROM price_history ORDER BY ts ASC LIMIT 1200').all();

    const byItemTrades = new Map();
    for (const r of recentTrades) {
      if (!byItemTrades.has(r.item_id)) byItemTrades.set(r.item_id, []);
      byItemTrades.get(r.item_id).push({ unitPriceCp: r.unit_price_cp, qty: r.qty, ts: r.ts });
    }

    const stats = [];
    const trackedIds = new Set([...byItemTrades.keys(), ...openOrders.map((o) => o.item_id)]);
    for (const itemId of trackedIds) {
      const sells = openOrders.filter((o) => o.item_id === itemId && o.side === 'sell').map((o) => ({ id: o.id, unitPriceCp: o.unit_price_cp, qty: o.qty, sellerName: o.seller_name }));
      const buys = openOrders.filter((o) => o.item_id === itemId && o.side === 'buy').map((o) => ({ id: o.id, unitPriceCp: o.unit_price_cp, qty: o.qty, sellerName: o.seller_name }));
      stats.push(computeMarketPriceStats(itemId, byItemTrades.get(itemId) || [], sells, buys));
    }

    return {
      settlementId,
      taxRatePct: this.taxRatePct,
      openOrders: openOrders.map((o) => ({
        id: o.id, side: o.side, itemId: o.item_id, itemName: getItemById(o.item_id)?.name || o.item_id,
        qty: o.qty, unitPriceCp: o.unit_price_cp, sellerId: o.seller_id, sellerName: o.seller_name,
        settlementId: o.settlement_id, createdAt: o.created_at,
      })),
      priceStats: stats.sort((a, b) => b.totalVolume - a.totalVolume),
    };
  }

  placeMarketOrder({ charId, side = 'sell', itemId, qty = 1, unitPriceCp, settlementId = 'grand_bazaar' }) {
    const def = getItemById(itemId);
    if (!def) return { ok: false, error: 'Unbekanntes Item.' };
    const cleanQty = Math.max(1, Math.min(99, Math.trunc(Number(qty) || 1)));
    const cleanPrice = Math.max(1, Math.trunc(Number(unitPriceCp) || def.priceCp || 100));
    const char = this.store.getCharacter(charId);
    if (!char) return { ok: false, error: 'Charakter nicht gefunden.' };

    const db = this.store.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      if (side === 'sell') {
        const inv = structuredClone(char.inventory || []);
        const found = inv.find((i) => (i.itemId || i.id) === itemId);
        if (!found || (found.qty || 1) < cleanQty) throw new Error(`Nicht genug ${def.name} im Inventar.`);
        found.qty = (found.qty || 1) - cleanQty;
        char.inventory = inv.filter((i) => (i.qty || 1) > 0);
        // 2% Listing Fee Gold Sink!
        const fee = Math.max(1, Math.floor(cleanPrice * cleanQty * 0.02));
        const curCp = coinsToCp(char.coins || {});
        if (curCp >= fee) char.coins = cpToCoins(curCp - fee);
        this.store.saveCharacter(char, char.ownerId);
      } else {
        const totalEscrow = cleanPrice * cleanQty;
        const curCp = coinsToCp(char.coins || {});
        if (curCp < totalEscrow) throw new Error('Nicht genug Gold für diese Buy-Order.');
        char.coins = cpToCoins(curCp - totalEscrow);
        this.store.saveCharacter(char, char.ownerId);
      }

      const orderId = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      db.prepare('INSERT INTO market_orders (id, side, item_id, qty, unit_price_cp, seller_id, seller_name, settlement_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, "open", ?)').run(
        orderId, side, itemId, cleanQty, cleanPrice, char.id, char.name, settlementId, Date.now()
      );
      db.exec('COMMIT');
      return { ok: true, orderId, character: char };
    } catch (err) {
      db.exec('ROLLBACK');
      return { ok: false, error: err.message };
    }
  }

  buyoutOrder({ orderId, buyerCharId }) {
    const db = this.store.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      const order = db.prepare('SELECT * FROM market_orders WHERE id = ? AND status = "open"').get(orderId);
      if (!order) throw new Error('Angebot nicht mehr verfügbar.');
      if (order.side !== 'sell') throw new Error('Nur Sell-Orders können direkt gekauft werden.');

      const buyer = this.store.getCharacter(buyerCharId);
      if (!buyer) throw new Error('Käufer-Charakter nicht gefunden.');

      const totalCost = order.unit_price_cp * order.qty;
      const buyerCp = coinsToCp(buyer.coins || {});
      if (buyerCp < totalCost) throw new Error(`Nicht genug Gold (${totalCost} cp benötigt, ${buyerCp} cp vorhanden).`);

      buyer.coins = cpToCoins(buyerCp - totalCost);
      const inv = structuredClone(buyer.inventory || []);
      const existing = inv.find((i) => (i.itemId || i.id) === order.item_id);
      if (existing) existing.qty = (existing.qty || 1) + order.qty;
      else inv.push({ itemId: order.item_id, qty: order.qty, equipped: false });
      buyer.inventory = inv;
      this.store.saveCharacter(buyer, buyer.ownerId);

      // Pay seller minus market tax sink!
      const seller = this.store.getCharacter(order.seller_id);
      const payout = Math.floor(totalCost * (1 - this.taxRatePct / 100));
      if (seller) {
        seller.coins = cpToCoins(coinsToCp(seller.coins || {}) + payout);
        this.store.saveCharacter(seller, seller.ownerId);
      }

      db.prepare('UPDATE market_orders SET status = "filled" WHERE id = ?').run(orderId);
      db.prepare('INSERT INTO price_history (item_id, unit_price_cp, qty, settlement_id, ts) VALUES (?, ?, ?, ?, ?)').run(
        order.item_id, order.unit_price_cp, order.qty, order.settlement_id, Date.now()
      );

      db.exec('COMMIT');
      return { ok: true, buyer, totalCost, payout };
    } catch (err) {
      db.exec('ROLLBACK');
      return { ok: false, error: err.message };
    }
  }

  // ===========================================================================
  // 3. NPC Merchant Buy / Sell, Earn Income, Crafting & F3 Market Simulation
  // ===========================================================================

  listNpcCatalog(settlementLevel = 4, priceFactor = 1.0) {
    return Object.values(ALL_ITEMS)
      .filter((i) => i.priceCp > 0)
      .map((i) => ({
        ...i,
        availability: evaluateMarketAvailability(i.id, settlementLevel),
        quote: calculateNpcQuote(i.id, { settlementFactor: priceFactor }),
      }))
      .sort((a, b) => (a.level - b.level) || (a.priceCp - b.priceCp));
  }

  npcBuy({ charId, itemId, qty = 1, settlementLevel = 8, priceFactor = 1.0 }) {
    const avail = evaluateMarketAvailability(itemId, settlementLevel);
    if (!avail.available) return { ok: false, error: avail.reason };
    const char = this.store.getCharacter(charId);
    if (!char) return { ok: false, error: 'Charakter nicht gefunden.' };
    const cleanQty = Math.max(1, Math.min(50, Math.trunc(Number(qty) || 1)));
    const quote = calculateNpcQuote(itemId, { settlementFactor: priceFactor });
    const cost = quote.buyPriceCp * cleanQty;
    const curCp = coinsToCp(char.coins || {});
    if (curCp < cost) return { ok: false, error: `Nicht genug Gold (${cost} cp benötigt).` };

    char.coins = cpToCoins(curCp - cost);
    const inv = structuredClone(char.inventory || []);
    const existing = inv.find((i) => (i.itemId || i.id) === itemId);
    if (existing) existing.qty = (existing.qty || 1) + cleanQty;
    else inv.push({ itemId, qty: cleanQty, equipped: false });
    char.inventory = inv;
    this.store.saveCharacter(char, char.ownerId);

    this.store.db.prepare('INSERT INTO price_history (item_id, unit_price_cp, qty, settlement_id, ts) VALUES (?, ?, ?, ?, ?)').run(
      itemId, quote.buyPriceCp, cleanQty, 'npc_shop', Date.now()
    );
    return { ok: true, character: char, paidCp: cost };
  }

  npcSell({ charId, itemId, qty = 1 }) {
    const char = this.store.getCharacter(charId);
    if (!char) return { ok: false, error: 'Charakter nicht gefunden.' };
    const cleanQty = Math.max(1, Math.min(50, Math.trunc(Number(qty) || 1)));
    const inv = structuredClone(char.inventory || []);
    const found = inv.find((i) => (i.itemId || i.id) === itemId);
    if (!found || (found.qty || 1) < cleanQty) return { ok: false, error: 'Nicht genug Exemplare im Inventar.' };

    const quote = calculateNpcQuote(itemId);
    const gain = quote.sellPriceCp * cleanQty;
    found.qty = (found.qty || 1) - cleanQty;
    char.inventory = inv.filter((i) => (i.qty || 1) > 0);
    char.coins = cpToCoins(coinsToCp(char.coins || {}) + gain);
    this.store.saveCharacter(char, char.ownerId);
    return { ok: true, character: char, gainedCp: gain, quote };
  }

  /** F3 Debug Sandbox: generates N synthetic realistic market trades to stress-test Price Stats Charts */
  simulateMarketActivity(count = 30) {
    const items = ['minor-healing-potion', 'weapon-potency-1', 'striking', 'trade-silk-bolt', 'trade-mithral-ore', 'trade-ruby-gem'];
    const ins = this.store.db.prepare('INSERT INTO price_history (item_id, unit_price_cp, qty, settlement_id, ts) VALUES (?, ?, ?, ?, ?)');
    const now = Date.now();
    for (let i = 0; i < Math.min(200, count); i++) {
      const id = items[i % items.length];
      const base = getItemById(id)?.priceCp || 100;
      const mult = 0.88 + Math.random() * 0.26;
      ins.run(id, Math.max(1, Math.round(base * mult)), 1 + (i % 4), 'grand_bazaar', now + i * 1000);
    }
    return { simulated: Math.min(200, count) };
  }

  runEarnIncome(charId, params) {
    const char = this.store.getCharacter(charId);
    const res = resolveEarnIncome(params);
    if (char && res.totalEarnedCp > 0) {
      char.coins = cpToCoins(coinsToCp(char.coins || {}) + res.totalEarnedCp);
      this.store.saveCharacter(char, char.ownerId);
    }
    return { ok: true, result: res, character: char };
  }

  runCraft(charId, params) {
    const char = this.store.getCharacter(charId);
    const res = resolveRemasterCraft(params);
    if (!res.ok) return res;
    if (char) {
      const curCp = coinsToCp(char.coins || {});
      if (res.succeeded) {
        if (curCp < res.totalPaidCp) return { ok: false, error: `Nicht genug Gold (${res.totalPaidCp} cp benötigt).` };
        char.coins = cpToCoins(curCp - res.totalPaidCp);
        const inv = structuredClone(char.inventory || []);
        const existing = inv.find((i) => (i.itemId || i.id) === res.itemId);
        if (existing) existing.qty = (existing.qty || 1) + res.quantity;
        else inv.push({ itemId: res.itemId, qty: res.quantity, equipped: false });
        char.inventory = inv;
      } else if (res.materialsLostCp > 0) {
        char.coins = cpToCoins(Math.max(0, curCp - res.materialsLostCp));
      }
      this.store.saveCharacter(char, char.ownerId);
    }
    return { ok: true, result: res, character: char };
  }
}

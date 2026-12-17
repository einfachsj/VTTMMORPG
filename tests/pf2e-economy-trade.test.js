import test from 'node:test';
import assert from 'node:assert/strict';

import {
  coinsToCp,
  cpToCoins,
  formatCp,
  evaluateMarketAvailability,
  calculateNpcQuote,
  resolveEarnIncome,
  resolveRemasterCraft,
  computeMarketPriceStats,
  computeTradeOfferFingerprint,
} from '../shared/pf2e/economy-engine.js';
import { calculateBulk } from '../shared/pf2e/equipment.js';
import { createFixedRng } from '../shared/pf2e/math.js';
import { PROFICIENCY as P } from '../shared/pf2e/constants.js';

test('PF2e Currency integer cp arithmetic & Coin Bulk (1000 coins = 1 Bulk)', () => {
  assert.equal(coinsToCp({ pp: 1, gp: 5, sp: 2, cp: 3 }), 1523);
  assert.deepEqual(cpToCoins(1523), { pp: 1, gp: 5, sp: 2, cp: 3 });
  assert.equal(formatCp(1500), '1 pp 5 gp');

  const bulk = calculateBulk(
    [{ itemId: 'backpack', qty: 1 }, { itemId: 'breastplate', qty: 1 }],
    { cp: 2500, sp: 0, gp: 0, pp: 0 },
    0
  );
  // Breastplate 2B reduced by Backpack (-2B) = 0B + 2500 coins = 2B!
  assert.equal(bulk.coinBulk, 2);
  assert.equal(bulk.totalBulk, 2);
});

test('PF2e Settlement Level Caps & 50% Standard vs 100% Trade Good Sell Quotes (Zero Arbitrage)', () => {
  assert.equal(evaluateMarketAvailability('weapon-potency-2', 4).available, false); // L10 > L4
  assert.equal(evaluateMarketAvailability('weapon-potency-2', 10).available, true);

  const sword = calculateNpcQuote('longsword');
  assert.equal(sword.buyPriceCp, 100);
  assert.equal(sword.sellPriceCp, 50);

  const silk = calculateNpcQuote('trade-silk-bolt');
  assert.equal(silk.isTradeGood, true);
  assert.equal(silk.sellPriceCp, 1000);
  assert.ok(silk.sellPriceCp <= silk.buyPriceCp);
});

test('PF2e Earn Income L0-20, Remaster Crafting & Market Price Stats OHLC', () => {
  const ei = resolveEarnIncome({ taskLevel: 2, proficiencyRank: P.TRAINED, skillModifier: 10, days: 4, settlementLevel: 4, rng: createFixedRng([15]) });
  // Level 2 DC 16, roll 15+10=25 -> Success (30 cp/day * 4 = 120 cp)
  assert.equal(ei.totalEarnedCp, 120);

  const craft = resolveRemasterCraft({ itemId: 'minor-healing-potion', crafterLevel: 1, craftingRank: P.TRAINED, craftingModifier: 10, batchConsumable: true, rng: createFixedRng([15]) });
  assert.equal(craft.ok, true);
  assert.equal(craft.succeeded, true);
  assert.equal(craft.quantity, 4);

  const stats = computeMarketPriceStats(
    'minor-healing-potion',
    [{ unitPriceCp: 380, qty: 2, ts: 1 }, { unitPriceCp: 420, qty: 3, ts: 2 }, { unitPriceCp: 410, qty: 1, ts: 3 }],
    [{ unitPriceCp: 430, qty: 2 }],
    [{ unitPriceCp: 390, qty: 4 }]
  );
  assert.equal(stats.totalVolume, 6);
  assert.equal(stats.spreadCp, 40);
  assert.ok(stats.candles.length >= 1);

  const h1 = computeTradeOfferFingerprint({ cp: 100, items: [] }, { cp: 50, items: [] });
  const h2 = computeTradeOfferFingerprint({ cp: 101, items: [] }, { cp: 50, items: [] });
  assert.notEqual(h1, h2);
});

/**
 * VTTMMORPG // Unified REST API Router
 * All routes run cleanly under / and configured subpath prefixes after proxy-strip middleware.
 */

import express from 'express';
import { validateCharacter, runRuleCoachTortureSuite } from '../../shared/pf2e/validator.js';
import { computeCharacterStats } from '../../shared/pf2e/character-engine.js';
import { generateWorld } from '../../shared/world/world-generator.js';
import { validateWorldPack } from '../../shared/world/battle-maps.js';
import {
  createSimulationPreset,
  performCombatAction,
  stepAiAction,
  endCurrentTurn,
  runMonteCarloBatch,
} from '../../shared/pf2e/combat-engine.js';
import { coinsToCp, cpToCoins } from '../../shared/pf2e/economy-engine.js';
import { MSG } from '../../shared/protocol/messages.js';

export function createApiRouter(ctx) {
  const {
    config,
    store,
    adminAuth,
    shardManager,
    tradeMarket,
    combatState,
    broadcastAll,
    broadcastScene,
    serializeEntityForClient = (e) => e,
    getConnectionsSummary,
  } = ctx;
  const router = express.Router();

  function syncLiveEntitiesForCharacter(charDoc) {
    if (!charDoc?.id) return;
    for (const shard of shardManager.shards.values()) {
      for (const ent of shard.entities.values()) {
        if (ent.kind === 'player' && ent.charId === charDoc.id) {
          const synced = shardManager.syncPlayerCharacterStats(ent.id, charDoc);
          if (synced) {
            broadcastScene(synced.shard.id, MSG.WORLD_DELTA, {
              sceneId: synced.shard.id,
              entities: [serializeEntityForClient(synced.entity)],
              telegraphs: shardManager.getTelegraphs(synced.shard.id),
            });
          }
        }
      }
    }
  }

  // ===========================================================================
  // 1. HEALTH & GUEST AUTH
  // ===========================================================================
  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: config.gameId,
      title: config.gameTitle,
      version: ctx.version,
      startMapId: config.startMapId,
      tickRateHz: config.tickRateHz,
      uptimeSec: Math.floor(process.uptime()),
      telemetry: shardManager.getTelemetry(),
      storyDirector: ctx.storyDirector ? ctx.storyDirector.getStatus() : null,
      ts: Date.now(),
    });
  });

  router.get('/config', (_req, res) => {
    res.json({
      ok: true,
      version: ctx.version,
      startMapId: config.startMapId,
      basePaths: config.basePaths,
      config: config.gameConfig,
      storyDirector: ctx.storyDirector ? ctx.storyDirector.getStatus() : null,
    });
  });

  router.post('/auth/guest', (req, res) => {
    const rawName = String(req.body?.username || 'Adventurer').trim().slice(0, 32) || 'Adventurer';
    const id = String(req.body?.userId || `guest-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    const user = store.upsertUser({ id, username: rawName });
    res.json({ ok: true, user });
  });

  // ===========================================================================
  // 2. CHARACTERS & AUTHORITATIVE PF2e RULE COACH GATE (HTTP 422 on rule violation!)
  // ===========================================================================
  router.get('/characters', (req, res) => {
    const ownerId = req.query.ownerId ? String(req.query.ownerId) : null;
    const list = store.listCharacters(ownerId).map((c) => ({
      ...c,
      computed: computeCharacterStats(c),
    }));
    res.json({ ok: true, characters: list });
  });

  router.get('/characters/:id', (req, res) => {
    const char = store.getCharacter(req.params.id);
    if (!char) return res.status(404).json({ ok: false, error: 'Character not found.' });
    res.json({ ok: true, character: char, computed: computeCharacterStats(char) });
  });

  router.post('/characters/validate', (req, res) => {
    const report = validateCharacter(req.body?.character || req.body, req.body?.options || {});
    res.json({ ok: true, report });
  });

  router.get('/characters/debug/torture-suite', (_req, res) => {
    res.json({ ok: true, suite: runRuleCoachTortureSuite() });
  });

  router.post('/characters', (req, res) => {
    const char = req.body?.character || req.body;
    const ownerId = String(req.body?.ownerId || char?.ownerId || 'guest');
    const enforceStartingBudget = Boolean(req.body?.enforceStartingBudget);
    const report = validateCharacter(char, { enforceStartingBudget });

    if (!report.valid) {
      if (report.errors.some((e) => e.tamperLikely)) {
        store.appendAudit({
          actor: ownerId, role: 'player', action: 'PF2E_RULE_VIOLATION_BLOCKED',
          target: char?.name || 'unnamed', details: { codes: report.errors.map((e) => e.code) },
        });
      }
      return res.status(422).json({
        ok: false,
        error: 'VTTMMORPG Rule Coach detected rule violations — character could not be saved.',
        report,
      });
    }

    const saved = store.saveCharacter(char, ownerId);
    syncLiveEntitiesForCharacter(saved);
    res.status(201).json({ ok: true, character: saved, computed: computeCharacterStats(saved), report });
  });

  router.delete('/characters/:id', (req, res) => {
    const deleted = store.deleteCharacter(req.params.id);
    res.json({ ok: deleted });
  });

  // ===========================================================================
  // 3. WORLD, SEED GLOBE, BATTLE MAPS, EDITOR & CUSTOM WORLD PACK SWAPPER
  // ===========================================================================
  router.get('/world', (req, res) => {
    const isAdmin = Boolean(adminAuth.extractSessionFromRequest(req));
    res.json({
      ok: true,
      world: ctx.getActiveWorld(),
      scenes: store.listScenes(),
      packs: store.listWorldPacks(),
      journals: store.listJournals(isAdmin),
    });
  });

  router.post('/world/seed', (req, res) => {
    const seed = Number(req.body?.seed || Date.now());
    const scale = String(req.body?.scale || config.worldScale || 'standard');
    const pack = store.saveWorldPack({
      id: `seed-${seed}-${scale}`,
      name: `VTTMMORPG Seed #${seed} (${scale})`,
      mode: 'procedural-seed',
      seed,
      scale,
    }, true);
    const world = ctx.rebuildWorldFromPack(pack);
    broadcastAll(MSG.WORLD_SWAPPED, { world });
    res.json({ ok: true, world });
  });

  router.put('/world/scenes/:id', (req, res) => {
    const scene = { ...req.body, id: req.params.id };
    if (!scene.widthFt || !scene.heightFt) {
      return res.status(400).json({ ok: false, error: 'Scene requires widthFt and heightFt.' });
    }
    const saved = store.saveScene(scene);
    shardManager.reloadScenes();
    broadcastScene(saved.id, MSG.SCENE_PATCH, { scene: saved });
    store.appendAudit({ actor: adminAuth.extractSessionFromRequest(req)?.actor || 'editor', role: 'gm', action: 'SCENE_UPDATED', target: saved.id });
    res.json({ ok: true, scene: saved });
  });

  router.post('/world/packs', (req, res) => {
    const pack = req.body?.pack || req.body;
    const check = validateWorldPack(pack);
    if (!check.valid) return res.status(400).json({ ok: false, errors: check.errors });
    const saved = store.saveWorldPack(pack, Boolean(req.body?.activate !== false));
    // If custom battle maps are bundled inside the WorldPack, register them too!
    if (Array.isArray(pack.battleMaps)) {
      for (const bm of pack.battleMaps) {
        if (bm?.id) store.saveScene(bm);
      }
      shardManager.reloadScenes();
    }
    const world = ctx.rebuildWorldFromPack(saved);
    // Safe anti-stuck migration of online players to safe spawn!
    for (const s of shardManager.shards.values()) {
      for (const e of s.entities.values()) {
        if (e.kind === 'player') shardManager.unstuckEntity(e.id, true);
      }
    }
    broadcastAll(MSG.WORLD_SWAPPED, { world, scenes: store.listScenes() });
    store.appendAudit({ actor: adminAuth.extractSessionFromRequest(req)?.actor || 'gm', role: 'admin', action: 'WORLD_PACK_SWAPPED', target: saved.name });
    res.json({ ok: true, pack: saved, world });
  });

  router.post('/world/packs/:id/activate', (req, res) => {
    const pack = store.activateWorldPack(req.params.id);
    if (!pack) return res.status(404).json({ ok: false, error: 'World pack not found.' });
    const world = ctx.rebuildWorldFromPack(pack);
    broadcastAll(MSG.WORLD_SWAPPED, { world });
    res.json({ ok: true, world });
  });

  router.post('/world/journals', (req, res) => {
    const j = store.saveJournal(req.body || {});
    res.json({ ok: true, journal: j });
  });

  // ===========================================================================
  // 4. PF2e ECONOMY, AUCTION HOUSE, PRICE STATS, P2P ESCROW, CRAFT & EARN INCOME
  // ===========================================================================
  router.get('/economy/market', (req, res) => {
    res.json({ ok: true, ...tradeMarket.listMarketOverview(String(req.query.settlementId || 'grand_bazaar')) });
  });

  router.post('/economy/orders', (req, res) => {
    const result = tradeMarket.placeMarketOrder(req.body || {});
    if (!result.ok) return res.status(400).json(result);
    broadcastAll(MSG.MARKET_TICK, tradeMarket.listMarketOverview());
    res.json(result);
  });

  router.post('/economy/orders/:id/buyout', (req, res) => {
    const result = tradeMarket.buyoutOrder({ orderId: req.params.id, buyerCharId: req.body?.buyerCharId });
    if (!result.ok) return res.status(400).json(result);
    broadcastAll(MSG.MARKET_TICK, tradeMarket.listMarketOverview());
    res.json(result);
  });

  router.get('/economy/npc', (req, res) => {
    const lvl = Number(req.query.settlementLevel || 8);
    const factor = Number(req.query.priceFactor || 1.0);
    res.json({ ok: true, settlementLevel: lvl, items: tradeMarket.listNpcCatalog(lvl, factor) });
  });

  router.post('/economy/npc/buy', (req, res) => {
    const result = tradeMarket.npcBuy(req.body || {});
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  });

  router.post('/economy/npc/sell', (req, res) => {
    const result = tradeMarket.npcSell(req.body || {});
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  });

  router.post('/economy/earn-income', (req, res) => {
    res.json(tradeMarket.runEarnIncome(req.body?.charId, req.body || {}));
  });

  router.post('/economy/craft', (req, res) => {
    const result = tradeMarket.runCraft(req.body?.charId, req.body || {});
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  });

  router.post('/economy/simulate', (req, res) => {
    const r = tradeMarket.simulateMarketActivity(Number(req.body?.count || 30));
    const overview = tradeMarket.listMarketOverview();
    broadcastAll(MSG.MARKET_TICK, overview);
    res.json({ ok: true, ...r, ...overview });
  });

  // P2P Escrow REST routes (for both Browser UI & F3 automated testing!)
  router.post('/economy/p2p/open', (req, res) => {
    const r = tradeMarket.openP2PTrade(req.body?.charIdA, req.body?.charIdB);
    res.status(r.ok ? 200 : 400).json(r);
  });
  router.post('/economy/p2p/:id/offer', (req, res) => {
    const r = tradeMarket.updateP2POffer(req.params.id, req.body?.charId, req.body || {});
    res.status(r.ok ? 200 : 400).json(r);
  });
  router.post('/economy/p2p/:id/lock', (req, res) => {
    const r = tradeMarket.lockP2POffer(req.params.id, req.body?.charId);
    res.status(r.ok ? 200 : 400).json(r);
  });
  router.post('/economy/p2p/:id/confirm', (req, res) => {
    const r = tradeMarket.confirmP2PTrade(req.params.id, req.body?.charId, req.body?.offerHash);
    res.status(r.ok ? 200 : 400).json(r);
  });
  router.post('/economy/p2p/:id/cancel', (req, res) => {
    res.json({ ok: tradeMarket.cancelP2PTrade(req.params.id) });
  });

  // ===========================================================================
  // 5. AUTHORITATIVE PF2e COMBAT SIMULATOR API
  // ===========================================================================
  router.get('/combat/active', (_req, res) => {
    res.json({ ok: true, encounter: combatState.encounter });
  });

  router.post('/combat/start', (req, res) => {
    const preset = String(req.body?.preset || 'goblin-ambush');
    const seed = Number(req.body?.seed || Date.now());
    const { encounter, rng } = createSimulationPreset(preset, seed);
    combatState.encounter = encounter;
    combatState.rng = rng;
    broadcastAll(MSG.COMBAT_STATE, { encounter });
    res.json({ ok: true, encounter });
  });

  router.post('/combat/action', (req, res) => {
    if (!combatState.encounter) return res.status(400).json({ ok: false, error: 'No active simulation.' });
    if (req.body?.forcedDie) combatState.encounter.forcedNextDie = Number(req.body.forcedDie);
    const result = performCombatAction(combatState.encounter, req.body || {}, combatState.rng);
    broadcastAll(MSG.COMBAT_STATE, { encounter: combatState.encounter });
    res.status(result.ok ? 200 : 400).json({ ...result, encounter: combatState.encounter });
  });

  router.post('/combat/step-ai', (_req, res) => {
    if (!combatState.encounter) return res.status(400).json({ ok: false, error: 'No active simulation.' });
    const step = stepAiAction(combatState.encounter, combatState.rng);
    broadcastAll(MSG.COMBAT_STATE, { encounter: combatState.encounter });
    res.json({ ok: true, step, encounter: combatState.encounter });
  });

  router.post('/combat/end-turn', (_req, res) => {
    if (!combatState.encounter) return res.status(400).json({ ok: false, error: 'No active simulation.' });
    endCurrentTurn(combatState.encounter, combatState.rng);
    broadcastAll(MSG.COMBAT_STATE, { encounter: combatState.encounter });
    res.json({ ok: true, encounter: combatState.encounter });
  });

  router.post('/combat/monte-carlo', (req, res) => {
    const preset = String(req.body?.preset || 'goblin-ambush');
    const runs = Math.max(5, Math.min(200, Number(req.body?.runs || 50)));
    const report = runMonteCarloBatch(preset, runs, Number(req.body?.seed || 2026));
    res.json({ ok: true, report });
  });

  // ===========================================================================
  // 6. ADMIN AUTH ('1234') & FULL ADMIN / MODERATOR CONTROL API
  // ===========================================================================
  router.post('/admin/login', (req, res) => {
    const password = String(req.body?.password || '');
    const actor = String(req.body?.actor || 'Admin');
    const result = adminAuth.login(password, req.ip || '127.0.0.1', actor);
    if (!result.ok) return res.status(result.status || 401).json(result);
    res.cookie('aetherfall_admin', result.token, { httpOnly: true, sameSite: 'lax', path: '/' });
    res.json(result);
  });

  router.post('/admin/logout', (_req, res) => {
    res.clearCookie('aetherfall_admin', { path: '/' });
    res.json({ ok: true });
  });

  router.get('/admin/me', (req, res) => {
    const sess = adminAuth.extractSessionFromRequest(req);
    res.json({
      ok: Boolean(sess),
      authenticated: Boolean(sess),
      session: sess,
      isDefaultPassword: adminAuth.isDefaultPasswordActive(),
    });
  });

  /** Loopback status endpoint used by local console monitoring */
  router.get('/admin/status', (req, res) => {
    const isLocal = req.ip === '127.0.0.1' || req.ip === '::1' || req.ip === '::ffff:127.0.0.1';
    const sess = adminAuth.extractSessionFromRequest(req);
    if (!isLocal && !sess) return res.status(401).json({ ok: false, error: 'Unauthorized' });
    const conns = getConnectionsSummary();
    res.json({
      ok: true,
      gameId: config.gameId,
      version: ctx.version,
      playerCount: conns.length,
      rooms: [{ id: config.gameId || 'vttmmorpg', players: conns }],
      telemetry: shardManager.getTelemetry(),
      uptimeSec: Math.floor(process.uptime()),
      memoryMb: Number((process.memoryUsage().rss / 1048576).toFixed(1)),
    });
  });

  const guard = adminAuth.requireAdmin('moderator');

  router.post('/admin/rotate-password', adminAuth.requireAdmin('admin'), (req, res) => {
    const r = adminAuth.rotatePassword(req.body?.newPassword, req.adminSession.actor);
    res.status(r.ok ? 200 : 400).json(r);
  });

  router.get('/admin/overview', guard, (_req, res) => {
    const conns = getConnectionsSummary();
    const chars = store.listCharacters();
    const market = tradeMarket.listMarketOverview();
    const totalGoldCp = chars.reduce((sum, c) => sum + coinsToCp(c.coins || {}), 0);
    res.json({
      ok: true,
      version: ctx.version,
      isDefaultPassword: adminAuth.isDefaultPasswordActive(),
      uptimeSec: Math.floor(process.uptime()),
      memoryMb: Number((process.memoryUsage().rss / 1048576).toFixed(1)),
      connections: conns,
      telemetry: shardManager.getTelemetry(),
      world: ctx.getActiveWorld(),
      packs: store.listWorldPacks(),
      scenes: store.listScenes(),
      characters: chars,
      users: store.listUsers(),
      economy: { totalGoldCp, openOrdersCount: market.openOrders.length, taxRatePct: tradeMarket.taxRatePct, priceStats: market.priceStats.slice(0, 12) },
      combatActive: Boolean(combatState.encounter && combatState.encounter.status === 'active'),
      auditLogs: store.listAuditLogs(80),
    });
  });

  router.post('/admin/unstuck', guard, (req, res) => {
    const entityId = String(req.body?.entityId || '');
    const forceToSpawn = Boolean(req.body?.forceToSpawn);
    const result = shardManager.unstuckEntity(entityId, forceToSpawn);
    if (!result) return res.status(404).json({ ok: false, error: 'Player or entity not found in active scene.' });
    broadcastScene(result.shard.id, MSG.TOKEN_TELEPORT, { entityId: result.entity.id, x: result.entity.x, y: result.entity.y, reason: 'admin_unstuck' });
    store.appendAudit({ actor: req.adminSession.actor, role: req.adminSession.role, action: 'MOD_UNSTUCK_PLAYER', target: entityId, details: result.dest });
    res.json({ ok: true, entity: result.entity, prev: result.prev, dest: result.dest });
  });

  router.post('/admin/teleport', guard, (req, res) => {
    const { entityId, sceneId, x, y } = req.body || {};
    const found = shardManager.findEntity(entityId);
    if (!found) return res.status(404).json({ ok: false, error: 'Entity is not online.' });
    const targetScene = sceneId || found.shard.id;
    const joined = shardManager.joinEntity(targetScene, { ...found.entity, x: Number(x), y: Number(y) });
    broadcastScene(targetScene, MSG.TOKEN_TELEPORT, { entityId: joined.entity.id, sceneId: targetScene, x: joined.entity.x, y: joined.entity.y, reason: 'admin_teleport' });
    store.appendAudit({ actor: req.adminSession.actor, role: req.adminSession.role, action: 'MOD_TELEPORT', target: entityId, details: { targetScene, x, y } });
    res.json({ ok: true, entity: joined.entity });
  });

  router.post('/admin/grant', guard, (req, res) => {
    const { charId, addCp = 0, itemId = null, qty = 1, healFull = false } = req.body || {};
    const char = store.getCharacter(charId);
    if (!char) return res.status(404).json({ ok: false, error: 'Character not found.' });
    if (addCp) {
      char.coins = cpToCoins(Math.max(0, coinsToCp(char.coins || {}) + Math.trunc(Number(addCp))));
    }
    if (itemId) {
      const inv = structuredClone(char.inventory || []);
      const ex = inv.find((i) => (i.itemId || i.id) === itemId);
      if (ex) ex.qty = (ex.qty || 1) + Math.max(1, Math.trunc(qty));
      else inv.push({ itemId, qty: Math.max(1, Math.trunc(qty)), equipped: false });
      char.inventory = inv;
    }
    if (healFull) {
      const st = computeCharacterStats(char);
      char.hp = st.maxHp;
      char.conditions = [];
    }
    const saved = store.saveCharacter(char, char.ownerId);
    syncLiveEntitiesForCharacter(saved);
    store.appendAudit({ actor: req.adminSession.actor, role: req.adminSession.role, action: 'ADMIN_GRANT_OR_HEAL', target: charId, details: { addCp, itemId, qty, healFull } });
    res.json({ ok: true, character: saved });
  });

  router.post('/admin/pause', guard, (req, res) => {
    shardManager.worldPaused = req.body?.paused !== undefined ? Boolean(req.body.paused) : !shardManager.worldPaused;
    broadcastAll(MSG.ADMIN_PAUSE_WORLD, { paused: shardManager.worldPaused });
    store.appendAudit({ actor: req.adminSession.actor, role: req.adminSession.role, action: 'WORLD_PAUSE_TOGGLED', details: { paused: shardManager.worldPaused } });
    res.json({ ok: true, paused: shardManager.worldPaused });
  });

  router.post('/admin/announce', guard, (req, res) => {
    const text = String(req.body?.text || '').trim().slice(0, 500);
    if (!text) return res.status(400).json({ ok: false, error: 'Announcement text cannot be empty.' });
    const msg = store.addChatMessage({ sceneId: 'global', senderId: 'admin', senderName: `📢 ${req.adminSession.actor}`, channel: 'announcement', kind: 'announcement', text });
    broadcastAll(MSG.CHAT_MESSAGE, msg);
    store.appendAudit({ actor: req.adminSession.actor, role: req.adminSession.role, action: 'ADMIN_ANNOUNCE', details: { text } });
    res.json({ ok: true, message: msg });
  });

  router.post('/admin/bots', guard, (req, res) => {
    const count = Number(req.body?.count ?? 0);
    const sceneId = String(req.body?.sceneId || 'oakhaven_square');
    const r = shardManager.setBotSwarm(count, sceneId);
    store.appendAudit({ actor: req.adminSession.actor, role: req.adminSession.role, action: 'BOT_SWARM_UPDATED', details: r });
    res.json({ ok: true, ...r });
  });

  router.post('/admin/economy/tax', guard, (req, res) => {
    const rate = Math.max(0, Math.min(25, Number(req.body?.taxRatePct ?? 5)));
    tradeMarket.taxRatePct = rate;
    store.appendAudit({ actor: req.adminSession.actor, role: req.adminSession.role, action: 'MARKET_TAX_UPDATED', details: { rate } });
    res.json({ ok: true, taxRatePct: rate });
  });

  router.get('/admin/audit', guard, (req, res) => {
    res.json({ ok: true, logs: store.listAuditLogs(Number(req.query.limit || 100)) });
  });

  // Expose world generator helper for testing
  router.get('/world/preview-seed', (req, res) => {
    const seed = Number(req.query.seed || config.worldSeed);
    const scale = String(req.query.scale || 'standard');
    res.json({ ok: true, world: generateWorld(seed, scale) });
  });

  return router;
}

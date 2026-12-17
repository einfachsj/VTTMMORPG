/**
 * VTTMMORPG // Persistence Layer (StorageAdapter + Node 22+ native node:sqlite WAL)
 * Clean repository abstraction ready for Tier-2 PostgreSQL 16 + Redis 7 horizontal scaling.
 */

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ICONIC_PRESETS } from '../../shared/pf2e/character-engine.js';
import { TEST_BATTLE_MAPS, DEFAULT_JOURNALS } from '../../shared/world/battle-maps.js';
import { TAVERN_BATTLE_MAP, TAVERN_MAP_ID } from '../../shared/world/tavern-map.js';
import { ALL_ITEMS } from '../../shared/pf2e/equipment.js';

export class SqliteStorageAdapter {
  constructor(dbPath = ':memory:') {
    this.dbPath = dbPath;
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.initPragmas();
    this.runMigrations();
    this.seedDefaults();
  }

  initPragmas() {
    if (this.dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
      this.db.exec('PRAGMA synchronous = NORMAL;');
    }
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
  }

  runMigrations() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        external_id TEXT,
        avatar TEXT,
        role TEXT NOT NULL DEFAULT 'player',
        coins_cp INTEGER NOT NULL DEFAULT 1500,
        banned INTEGER NOT NULL DEFAULT 0,
        muted INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        last_seen INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS characters (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        name TEXT NOT NULL,
        class_id TEXT NOT NULL,
        level INTEGER NOT NULL DEFAULT 1,
        scene_id TEXT NOT NULL DEFAULT 'tavern_unterwegs',
        x REAL NOT NULL DEFAULT 49.5,
        y REAL NOT NULL DEFAULT 51.5,
        data_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS world_packs (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        mode TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 0,
        data_json TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS scenes (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        data_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS journals (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Story',
        gm_only INTEGER NOT NULL DEFAULT 0,
        content TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS market_orders (
        id TEXT PRIMARY KEY,
        side TEXT NOT NULL, -- 'sell' | 'buy'
        item_id TEXT NOT NULL,
        qty INTEGER NOT NULL,
        unit_price_cp INTEGER NOT NULL,
        seller_id TEXT NOT NULL,
        seller_name TEXT NOT NULL,
        settlement_id TEXT NOT NULL DEFAULT 'grand_bazaar',
        status TEXT NOT NULL DEFAULT 'open',
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS price_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id TEXT NOT NULL,
        unit_price_cp INTEGER NOT NULL,
        qty INTEGER NOT NULL DEFAULT 1,
        settlement_id TEXT NOT NULL DEFAULT 'grand_bazaar',
        ts INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS trade_ledger (
        id TEXT PRIMARY KEY,
        party_a TEXT NOT NULL,
        party_b TEXT NOT NULL,
        offer_hash TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        ts INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS chat_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        scene_id TEXT NOT NULL,
        sender_id TEXT NOT NULL,
        sender_name TEXT NOT NULL,
        channel TEXT NOT NULL DEFAULT 'global',
        kind TEXT NOT NULL DEFAULT 'text',
        text TEXT NOT NULL,
        meta_json TEXT,
        ts INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor TEXT NOT NULL,
        role TEXT NOT NULL,
        action TEXT NOT NULL,
        target TEXT,
        details_json TEXT,
        ts INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS server_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_chars_owner ON characters(owner_id);
      CREATE INDEX IF NOT EXISTS idx_price_item_ts ON price_history(item_id, ts);
      CREATE INDEX IF NOT EXISTS idx_orders_item_status ON market_orders(item_id, status);
      CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_logs(ts DESC);
    `);
  }

  seedDefaults() {
    const now = Date.now();
    // Always ensure the calibrated Start Tavern Battle Map exists and stays up-to-date!
    const upsertScene = this.db.prepare(`
      INSERT INTO scenes (id, name, data_json, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, data_json = excluded.data_json, updated_at = excluded.updated_at
    `);
    upsertScene.run(TAVERN_BATTLE_MAP.id, TAVERN_BATTLE_MAP.name, JSON.stringify(TAVERN_BATTLE_MAP), now);

    // Seed additional Battle Maps if scenes table has only the tavern so far
    const sceneCount = this.db.prepare('SELECT COUNT(*) AS c FROM scenes').get().c;
    if (sceneCount <= 1) {
      const ins = this.db.prepare('INSERT OR IGNORE INTO scenes (id, name, data_json, updated_at) VALUES (?, ?, ?, ?)');
      for (const map of Object.values(TEST_BATTLE_MAPS)) {
        ins.run(map.id, map.name, JSON.stringify(map), now);
      }
    }

    // Seed default Story Journals if empty
    const journalCount = this.db.prepare('SELECT COUNT(*) AS c FROM journals').get().c;
    if (journalCount === 0) {
      const ins = this.db.prepare('INSERT INTO journals (id, title, category, gm_only, content, updated_at) VALUES (?, ?, ?, ?, ?, ?)');
      for (const j of Object.values(DEFAULT_JOURNALS)) {
        ins.run(j.id, j.title, j.category, j.gmOnly ? 1 : 0, j.content, now);
      }
    }

    // Remove any outdated system-iconic rows and ensure our 6 original VTTMMORPG presets exist!
    this.db.exec(`DELETE FROM characters WHERE owner_id = 'system-iconic' AND id NOT IN ('preset-bram', 'preset-aelia', 'preset-thorin', 'preset-vexa', 'preset-korrak', 'preset-grok');`);
    const insChar = this.db.prepare(`
      INSERT OR IGNORE INTO characters (id, owner_id, name, class_id, level, scene_id, x, y, data_json, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    let idx = 0;
    for (const preset of Object.values(ICONIC_PRESETS)) {
      insChar.run(preset.id, 'system-iconic', preset.name, preset.classId, preset.level, TAVERN_MAP_ID, 47 + (idx % 3) * 4, 49 + Math.floor(idx / 3) * 4, JSON.stringify(preset), now);
      idx += 1;
    }

    // Seed initial PF2e Market Price History & Sample Orders so charts are rich from second 1!
    const histCount = this.db.prepare('SELECT COUNT(*) AS c FROM price_history').get().c;
    if (histCount === 0) {
      const insHist = this.db.prepare('INSERT INTO price_history (item_id, unit_price_cp, qty, settlement_id, ts) VALUES (?, ?, ?, ?, ?)');
      const insOrder = this.db.prepare('INSERT INTO market_orders (id, side, item_id, qty, unit_price_cp, seller_id, seller_name, settlement_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      const featured = ['minor-healing-potion', 'lesser-healing-potion', 'weapon-potency-1', 'striking', 'longsword', 'breastplate', 'steel-shield', 'trade-silk-bolt', 'trade-mithral-ore', 'trade-ruby-gem', 'scroll-fireball-3'];
      let seq = 1;
      for (const itemId of featured) {
        const def = ALL_ITEMS[itemId];
        if (!def) continue;
        const base = def.priceCp || 100;
        for (let h = 14; h >= 1; h--) {
          const drift = Math.sin(h * 0.7 + seq) * 0.09 + Math.cos(h * 0.35) * 0.04;
          const price = Math.max(1, Math.round(base * (1 + drift)));
          insHist.run(itemId, price, (h % 4) + 1, 'grand_bazaar', now - h * 3600_000);
        }
        insOrder.run(`seed-sell-${seq}`, 'sell', itemId, 3, Math.round(base * 1.03), 'npc-guild', 'Caravan Guild', 'grand_bazaar', 'open', now - 1800_000);
        insOrder.run(`seed-buy-${seq}`, 'buy', itemId, 2, Math.round(base * 0.94), 'npc-guild', 'Merchant Consortium', 'grand_bazaar', 'open', now - 1200_000);
        seq += 1;
      }
    }
  }

  // --- Users ---
  upsertUser({ id, username, externalId = null, avatar = null, role = 'player' }) {
    const now = Date.now();
    const existing = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (existing) {
      this.db.prepare('UPDATE users SET username = ?, last_seen = ? WHERE id = ?').run(username || existing.username, now, id);
      return this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    }
    this.db.prepare('INSERT INTO users (id, username, external_id, avatar, role, coins_cp, created_at, last_seen) VALUES (?, ?, ?, ?, ?, 1500, ?, ?)').run(id, username, externalId, avatar, role, now, now);
    return this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  }

  listUsers() {
    return this.db.prepare('SELECT * FROM users ORDER BY last_seen DESC LIMIT 200').all();
  }

  updateUserFlags(id, { role, banned, muted, coinsCp }) {
    const u = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!u) return null;
    this.db.prepare('UPDATE users SET role = ?, banned = ?, muted = ?, coins_cp = ? WHERE id = ?').run(
      role ?? u.role,
      banned !== undefined ? (banned ? 1 : 0) : u.banned,
      muted !== undefined ? (muted ? 1 : 0) : u.muted,
      coinsCp !== undefined ? Math.max(0, Math.trunc(coinsCp)) : u.coins_cp,
      id
    );
    return this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  }

  // --- Characters ---
  listCharacters(ownerId = null) {
    const rows = ownerId
      ? this.db.prepare('SELECT * FROM characters WHERE owner_id = ? OR owner_id = "system-iconic" ORDER BY updated_at DESC').all(ownerId)
      : this.db.prepare('SELECT * FROM characters ORDER BY updated_at DESC LIMIT 300').all();
    return rows.map((r) => ({ ...JSON.parse(r.data_json), id: r.id, ownerId: r.owner_id, sceneId: r.scene_id, x: r.x, y: r.y, updatedAt: r.updated_at }));
  }

  getCharacter(id) {
    const r = this.db.prepare('SELECT * FROM characters WHERE id = ?').get(id);
    if (!r) return null;
    return { ...JSON.parse(r.data_json), id: r.id, ownerId: r.owner_id, sceneId: r.scene_id, x: r.x, y: r.y, updatedAt: r.updated_at };
  }

  saveCharacter(char, ownerId = 'guest') {
    const now = Date.now();
    const id = char.id || `char-${now}-${Math.random().toString(36).slice(2, 7)}`;
    const existing = this.db.prepare('SELECT owner_id, scene_id, x, y FROM characters WHERE id = ?').get(id);
    const effOwner = existing?.owner_id || char.ownerId || ownerId;
    const sceneId = char.sceneId || existing?.scene_id || TAVERN_MAP_ID;
    const x = Number.isFinite(char.x) ? char.x : (existing?.x ?? 49.5);
    const y = Number.isFinite(char.y) ? char.y : (existing?.y ?? 51.5);
    const payload = { ...char, id, ownerId: effOwner, sceneId, x, y };

    this.db.prepare(`
      INSERT INTO characters (id, owner_id, name, class_id, level, scene_id, x, y, data_json, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name, class_id = excluded.class_id, level = excluded.level,
        scene_id = excluded.scene_id, x = excluded.x, y = excluded.y,
        data_json = excluded.data_json, updated_at = excluded.updated_at
    `).run(id, effOwner, payload.name, payload.classId || 'fighter', payload.level || 1, sceneId, x, y, JSON.stringify(payload), now);
    return payload;
  }

  deleteCharacter(id) {
    return this.db.prepare('DELETE FROM characters WHERE id = ?').run(id).changes > 0;
  }

  // --- Scenes & World Packs ---
  listScenes() {
    const all = this.db.prepare('SELECT * FROM scenes ORDER BY id ASC').all().map((r) => JSON.parse(r.data_json));
    return all.sort((a, b) => (a.id === TAVERN_MAP_ID ? -1 : b.id === TAVERN_MAP_ID ? 1 : a.id.localeCompare(b.id)));
  }

  getScene(id) {
    const r = this.db.prepare('SELECT data_json FROM scenes WHERE id = ?').get(id);
    return r ? JSON.parse(r.data_json) : null;
  }

  saveScene(scene) {
    const now = Date.now();
    this.db.prepare(`
      INSERT INTO scenes (id, name, data_json, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, data_json = excluded.data_json, updated_at = excluded.updated_at
    `).run(scene.id, scene.name || scene.id, JSON.stringify(scene), now);
    return scene;
  }

  saveWorldPack(pack, activate = true) {
    const now = Date.now();
    const id = pack.id || `wp-${now}`;
    const full = { ...pack, id };
    if (activate) this.db.exec('UPDATE world_packs SET active = 0');
    this.db.prepare(`
      INSERT INTO world_packs (id, name, mode, active, data_json, created_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, mode = excluded.mode, active = excluded.active, data_json = excluded.data_json
    `).run(id, full.name, full.mode, activate ? 1 : 0, JSON.stringify(full), now);
    return full;
  }

  getActiveWorldPack() {
    const r = this.db.prepare('SELECT data_json FROM world_packs WHERE active = 1 ORDER BY created_at DESC LIMIT 1').get();
    return r ? JSON.parse(r.data_json) : null;
  }

  listWorldPacks() {
    return this.db.prepare('SELECT id, name, mode, active, created_at FROM world_packs ORDER BY created_at DESC').all();
  }

  activateWorldPack(id) {
    const r = this.db.prepare('SELECT data_json FROM world_packs WHERE id = ?').get(id);
    if (!r) return null;
    this.db.exec('UPDATE world_packs SET active = 0');
    this.db.prepare('UPDATE world_packs SET active = 1 WHERE id = ?').run(id);
    return JSON.parse(r.data_json);
  }

  // --- Journals ---
  listJournals(includeGm = false) {
    const rows = includeGm
      ? this.db.prepare('SELECT * FROM journals ORDER BY updated_at DESC').all()
      : this.db.prepare('SELECT * FROM journals WHERE gm_only = 0 ORDER BY updated_at DESC').all();
    return rows.map((r) => ({ id: r.id, title: r.title, category: r.category, gmOnly: Boolean(r.gm_only), content: r.content, updatedAt: r.updated_at }));
  }

  saveJournal(j) {
    const now = Date.now();
    const id = j.id || `journal-${now}`;
    this.db.prepare(`
      INSERT INTO journals (id, title, category, gm_only, content, updated_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET title=excluded.title, category=excluded.category, gm_only=excluded.gm_only, content=excluded.content, updated_at=excluded.updated_at
    `).run(id, j.title, j.category || 'Story', j.gmOnly ? 1 : 0, j.content || '', now);
    return { ...j, id, updatedAt: now };
  }

  // --- Chat & Audit ---
  addChatMessage({ sceneId = 'oakhaven_square', senderId, senderName, channel = 'global', kind = 'text', text, meta = null }) {
    const ts = Date.now();
    const res = this.db.prepare('INSERT INTO chat_messages (scene_id, sender_id, sender_name, channel, kind, text, meta_json, ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      sceneId, senderId, senderName, channel, kind, text, meta ? JSON.stringify(meta) : null, ts
    );
    return { id: Number(res.lastInsertRowid), sceneId, senderId, senderName, channel, kind, text, meta, ts };
  }

  listChatMessages(limit = 60) {
    return this.db.prepare('SELECT * FROM chat_messages ORDER BY id DESC LIMIT ?').all(limit).reverse().map((r) => ({
      id: r.id, sceneId: r.scene_id, senderId: r.sender_id, senderName: r.sender_name,
      channel: r.channel, kind: r.kind, text: r.text, meta: r.meta_json ? JSON.parse(r.meta_json) : null, ts: r.ts,
    }));
  }

  appendAudit({ actor, role = 'admin', action, target = null, details = null }) {
    const ts = Date.now();
    this.db.prepare('INSERT INTO audit_logs (actor, role, action, target, details_json, ts) VALUES (?, ?, ?, ?, ?, ?)').run(
      actor, role, action, target, details ? JSON.stringify(details) : null, ts
    );
    return { actor, role, action, target, details, ts };
  }

  listAuditLogs(limit = 100) {
    return this.db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?').all(limit).map((r) => ({
      id: r.id, actor: r.actor, role: r.role, action: r.action, target: r.target,
      details: r.details_json ? JSON.parse(r.details_json) : null, ts: r.ts,
    }));
  }

  // --- Settings ---
  getSetting(key, fallback = null) {
    const r = this.db.prepare('SELECT value_json FROM server_settings WHERE key = ?').get(key);
    return r ? JSON.parse(r.value_json) : fallback;
  }

  setSetting(key, value) {
    this.db.prepare(`
      INSERT INTO server_settings (key, value_json, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
    `).run(key, JSON.stringify(value), Date.now());
  }

  close() {
    try { this.db.close(); } catch { /* noop */ }
  }
}

/**
 * VTTMMORPG // Server Configuration Loader (.env + Safe Defaults)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

export function loadGameConfigFile() {
  const cfgPath = path.join(PROJECT_ROOT, 'config', 'game.config.json');
  try {
    if (fs.existsSync(cfgPath)) {
      return JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    }
  } catch { /* fallback to safe defaults */ }
  return {
    schemaVersion: '1.0.0',
    branding: {
      title: 'VTTMMORPG',
      subtitle: 'Gridless Real-Time Tactical MMO-RPG',
      fontFamily: 'Cinzel',
      fallbackFontStack: "'Cinzel', 'Palatino Linotype', Georgia, serif",
    },
    features: {
      startMenuEnabled: true,
      characterCreatorOnStart: true,
      fogOfWarEnabled: true,
      windowAngleSight: true,
      realtimeMmoCombat: true,
      speechBubbleChat: true,
      aiStoryHookEnabled: false,
      worldGlobeEnabled: true,
      economyEnabled: true,
      f3DebugHudEnabled: true,
      adminDashboardEnabled: true,
    },
    server: {
      defaultPort: 3010,
      basePaths: ['/'],
      startMapId: 'tavern_unterwegs',
      tickRateHz: 20,
      maxPlayersPerShard: 250,
      aoiRadiusFt: 115,
    },
    gameplay: {
      gridlessMovement: true,
      unitScaleFtPerGrid: 5,
      defaultVisionRangeFt: 60,
      windowSightRayCount: 180,
      speechBubbleDurationMs: 6500,
      marketTaxPct: 5,
    },
    aiStoryDirector: {
      provider: 'passthrough',
      timeoutMs: 8000,
      maxContextMessages: 20,
      allowStoryPatches: true,
      allowNpcSpeech: true,
    },
  };
}

export function loadConfig(overrides = {}) {
  const gameConfig = loadGameConfigFile();
  const port = overrides.port !== undefined
    ? Number(overrides.port)
    : Number(process.env.GAME_PORT || process.env.PORT || gameConfig.server?.defaultPort || 3010);
  const adminPassword = String(overrides.adminPassword ?? process.env.ADMIN_PASSWORD ?? '1234');
  const gameBase = String(overrides.gameBase ?? process.env.GAME_BASE ?? '').replace(/\/$/, '');
  const basePaths = Array.from(new Set([
    ...(gameConfig.server?.basePaths || ['/']),
    gameBase,
  ].filter((p) => p && p !== '/')));

  return {
    port,
    bindHost: String(overrides.bindHost ?? process.env.BIND_HOST ?? '127.0.0.1'),
    gameId: String(overrides.gameId ?? process.env.GAME_ID ?? 'vttmmorpg'),
    gameTitle: String(overrides.gameTitle ?? process.env.GAME_TITLE ?? gameConfig.branding?.title ?? 'VTTMMORPG'),
    gameBase,
    basePaths,
    startMapId: String(overrides.startMapId ?? process.env.START_MAP_ID ?? gameConfig.server?.startMapId ?? 'tavern_unterwegs'),
    tickRateHz: Number(overrides.tickRateHz ?? process.env.TICK_RATE_HZ ?? gameConfig.server?.tickRateHz ?? 20),
    publicHost: String(overrides.publicHost ?? process.env.PUBLIC_HOST ?? 'localhost'),
    adminPassword,
    isDefaultAdminPassword: adminPassword === '1234',
    sessionSecret: String(overrides.sessionSecret ?? process.env.SESSION_SECRET ?? 'vttmmorpg-dev-session-secret-change-in-production'),
    worldSeed: Number(overrides.worldSeed ?? process.env.WORLD_SEED ?? 20261217),
    worldScale: String(overrides.worldScale ?? process.env.WORLD_SCALE ?? 'standard'),
    maxPlayersPerShard: Number(overrides.maxPlayersPerShard ?? process.env.MAX_PLAYERS_PER_SHARD ?? gameConfig.server?.maxPlayersPerShard ?? 250),
    sqlitePath: overrides.sqlitePath ?? process.env.SQLITE_PATH ?? path.join(PROJECT_ROOT, 'data', 'vttmmorpg.db'),
    marketTaxPct: Number(overrides.marketTaxPct ?? gameConfig.gameplay?.marketTaxPct ?? 5),
    gameConfig,
  };
}

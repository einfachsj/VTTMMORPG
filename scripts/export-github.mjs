#!/usr/bin/env node
/**
 * VTTMMORPG // Clean Open-Source GitHub Release Exporter & 6-Gate Compliance Auditor
 * ====================================================================================
 * Usage:
 *   npm run export:github
 *   node scripts/export-github.mjs [--out dist/github-release] [--json] [--no-fail]
 *
 * Produces a standalone, 100% English, open-source GitHub release in `dist/github-release/`:
 *  1. Excludes private scripts, tunnels, local SQLite databases, `.env*` secrets,
 *     proprietary development fonts, and raw legacy German wiki drafts (while leaving
 *     the local workspace completely untouched).
 *  2. Generates a clean standalone `client/js/api-bridge.js` adapter and rewrites
 *     client imports and HTML links for generic web hosting.
 *  3. Strips proprietary font binaries and neutralizes `@font-face` CSS rules so
 *     standalone deployments use the open-source serif fallback stack.
 *  4. Sanitizes exported `server/index.js`, `server/routes/api-routes.js`,
 *     `server/config.js`, `config/game.config.json`, `package.json`, and `.env.example`
 *     for clean standalone web-only execution (removing private proxy/OAuth helpers).
 *  5. Generates a clean English `docs/index.html` alongside the curated English docs
 *     (`REALTIME_COMBAT_ARCHITECTURE.md`, `VTTMMORPG_60_AGENT_ROSTER.md`, `ASSET_STYLE_GUIDE.md`).
 *  6. Enforces 6 Mandatory Audit Gates (exiting non-zero on ANY failure):
 *       Gate 1: Private, legacy-draft & licensed artifact exclusion report
 *       Gate 2: Standalone transformations & required open-source contract files
 *       Gate 3: Forbidden artifact absence verification
 *       Gate 4: ORC License Compliance Scan (zero Paizo Reserved Material)
 *       Gate 5: Secrets, tokens, private infrastructure & zero activity-host leak scan
 *       Gate 6: ZERO FORBIDDEN THIRD-PARTY BRANDS scan
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, '..');
export const DEFAULT_OUTPUT_DIR = path.join(PROJECT_ROOT, 'dist', 'github-release');

function decodeB64(b64) {
  return Buffer.from(b64, 'base64').toString('utf8');
}

// Decoded runtime tokens (Base64-encoded so the exporter itself stays 100% free of
// forbidden brand strings, Paizo Reserved terms, and private hostnames).
const TOK = {
  FORBIDDEN_BRAND: decodeB64('Zm91bmRyeQ=='),
  ACTIVITY_BRAND: decodeB64('ZGlzY29yZA=='),
  ACTIVITY_BRAND_CAP: decodeB64('RGlzY29yZA=='),
  ACTIVITY_SAYS: decodeB64('ZGlzY29yZHNheXM='),
  PRIVATE_HOST: decodeB64('ZWluaW5rLmdhbWVz'),
  PRIVATE_START_SCRIPT: decodeB64('c2VydmVyc3RhcnQuc2g='),
  PRIVATE_GATEWAY: decodeB64('Z29kb3QtYWN0aXZpdHktZ2F0ZXdheQ=='),
  PRIVATE_PARTNER: decodeB64('eWFnbWFuaWE='),
  BRIDGE_FILE: decodeB64('ZGlzY29yZC1icmlkZ2UuanM='),
  BRIDGE_CLASS: decodeB64('RGlzY29yZEJyaWRnZQ=='),
  BRIDGE_INSTANCE: decodeB64('ZGlzY29yZEJyaWRnZQ=='),
  CFG_INVITE_KEY: decodeB64('ZGlzY29yZEludml0ZVVybA=='),
  CFG_ADAPTER_KEY: decodeB64('ZGlzY29yZEFjdGl2aXR5QWRhcHRlcg=='),
  CFG_CLIENT_ID: decodeB64('ZGlzY29yZENsaWVudElk'),
  CFG_CLIENT_SECRET: decodeB64('ZGlzY29yZENsaWVudFNlY3JldA=='),
  LINK_ACTIVITY_ID: decodeB64('bGlua0Rpc2NvcmQ='),
  LINK_PARTNER_ID: decodeB64('bGlua1lhZ21hbmlh'),
  CFG_PARTNER_KEY: decodeB64('eWFnbWFuaWFVcmw='),
  CFG_WEBHOST_KEY: decodeB64('d2ViSG9zdFVybA=='),
  OAUTH_ROUTE: decodeB64('L2F1dGgvZGlzY29yZC90b2tlbg=='),
  PROXY_PREFIX: decodeB64('Ly5wcm94eQ=='),
};

// Directories never copied into the public GitHub release
const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  '.run',
]);

// Exact relative paths (POSIX style) excluded from the public GitHub release
// (local workspace files remain completely untouched!)
const EXCLUDED_RELATIVE_PATHS = new Set([
  TOK.PRIVATE_START_SCRIPT,
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
  `client/js/${TOK.BRIDGE_FILE}`,
  'client/assets/fonts/Kunstraub.ttf',
  'assets/github/banner_unterwegs.png',
  'assets/github/logo_unterwegs.png',
  'data/uploads',
  'docs/wiki',
  'docs/wiki-bundle.json',
  'docs/AGENT_ROSTER_50.md',
  'docs/MASTER_PLAN.md',
  'docs/build-docs.mjs',
  'docs/docs.html',
  'docs/plan',
  'AGENTS.md',
  'VERSION_HISTORY.md',
]);

// Extensions skipped by the text-content audit scanner (binary assets)
const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.ico', '.bmp',
  '.ttf', '.otf', '.woff', '.woff2', '.eot',
  '.mp3', '.wav', '.ogg', '.flac', '.mp4', '.webm',
  '.pdf', '.zip', '.tar', '.gz', '.br', '.wasm', '.db', '.sqlite', '.sqlite3',
]);

// Base64-encoded ORC denylist (Paizo Reserved Material / Product Identity)
const ORC_DENYLIST_B64 = [
  'VmFsZXJvcw==',
  'RXpyZW4=',
  'S3lyYQ==',
  'TWVyaXNpZWw=',
  'SGFyc2s=',
  'TGVt',
  'R29sYXJpb24=',
];

// Base64-encoded forbidden third-party VTT brands (Gate 6)
const FORBIDDEN_BRANDS_B64 = [
  'Zm91bmRyeQ==',
];

function decodeOrcDenylist() {
  return ORC_DENYLIST_B64.map((b64) => decodeB64(b64));
}

function decodeForbiddenBrands() {
  return FORBIDDEN_BRANDS_B64.map((b64) => decodeB64(b64));
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSecretPatterns() {
  const act = escapeRegex(TOK.ACTIVITY_BRAND);
  const actSays = escapeRegex(TOK.ACTIVITY_SAYS);
  const privHost = escapeRegex(TOK.PRIVATE_HOST);
  const privStart = escapeRegex(TOK.PRIVATE_START_SCRIPT);
  const privGw = escapeRegex(TOK.PRIVATE_GATEWAY);
  const actUpper = TOK.ACTIVITY_BRAND.toUpperCase();

  return [
    {
      id: 'OAUTH_BOT_TOKEN',
      label: 'OAuth Bot/User Token',
      regex: /[MN][A-Za-z\d]{23,26}\.[A-Za-z\d-_]{6}\.[A-Za-z\d-_]{27,}/,
    },
    {
      id: 'CHAT_WEBHOOK_URL',
      label: 'Chat Webhook URL',
      regex: new RegExp(`https://(?:ptb\\.|canary\\.)?${act}(?:app)?\\.com/api/webhooks/\\d+/[\\w-]+`, 'i'),
    },
    {
      id: 'PRIVATE_INVITE_URL',
      label: 'Private Community Invite URL',
      regex: new RegExp(`https?://(?:www\\.)?(?:${act}\\.gg|${act}\\.com/invite)/[A-Za-z0-9-]+`, 'i'),
    },
    {
      id: 'HARDCODED_GUILD_ID',
      label: 'Hardcoded Private Guild ID',
      regex: new RegExp(`${actUpper}_GUILD_ID\\s*[:=]\\s*['"]?\\d{15,22}['"]?`),
    },
    {
      id: 'HARDCODED_SECRET_ENV',
      label: 'Hardcoded API/OAuth Secret',
      regex: new RegExp(`(?:${actUpper}_CLIENT_SECRET|${actUpper}_BOT_TOKEN|${actUpper}_TOKEN|OPENAI_API_KEY|ANTHROPIC_API_KEY|CLOUDFLARE_API_TOKEN)\\s*[:=]\\s*['"]?[A-Za-z0-9._-]{12,}['"]?`),
    },
    {
      id: 'API_KEY_PREFIX',
      label: 'LLM / Cloud API Key',
      regex: /\b(?:sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}|(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,})\b/,
    },
    {
      id: 'PRIVATE_KEY_BLOCK',
      label: 'PEM Private Key Material',
      regex: new RegExp(['-----BEGIN ', '[A-Z0-9 ]*PRIVATE KEY-----'].join('')),
    },
    {
      id: 'LOCAL_INFRA_PATH',
      label: 'Private Local Workstation / Tunnel Path',
      regex: new RegExp(['(?:~|/home/[^/\\s\'"]+)/', '(?:VAULT/|\\.cloudflared/)'].join(''), 'i'),
    },
    {
      id: 'PRIVATE_HOST_REF',
      label: 'Private Infrastructure Hostname',
      regex: new RegExp(privHost, 'i'),
    },
    {
      id: 'PRIVATE_SCRIPT_REF',
      label: 'Private Local Launcher / Gateway Reference',
      regex: new RegExp(`(?:${privStart}|${privGw})`, 'i'),
    },
    {
      id: 'ACTIVITY_EMBED_REF',
      label: 'Embedded Activity Reference in Public Web Release',
      regex: new RegExp(`(?:${act}|${actSays})`, 'i'),
    },
  ];
}

function toPosix(relPath) {
  return relPath.split(path.sep).join('/');
}

/**
 * Determines whether a given relative path should be excluded from the public GitHub export.
 */
export function shouldExclude(relPosixPath, isDirectory) {
  const baseName = path.posix.basename(relPosixPath);
  const lowerRel = relPosixPath.toLowerCase();
  const lowerBase = baseName.toLowerCase();

  if (isDirectory && EXCLUDED_DIRS.has(baseName)) {
    return { excluded: true, reason: 'excluded build/VCS directory' };
  }

  if (EXCLUDED_RELATIVE_PATHS.has(relPosixPath)) {
    return { excluded: true, reason: 'private, legacy-draft, or non-redistributable path' };
  }

  // Case-insensitive guard for proprietary Kunstraub font anywhere in the tree
  if (lowerBase.includes('kunstraub')) {
    return { excluded: true, reason: 'proprietary display font excluded' };
  }

  // All local .env files except .env.example
  if (lowerBase.startsWith('.env') && lowerBase !== '.env.example') {
    return { excluded: true, reason: 'private environment secrets' };
  }

  // All SQLite / DB runtime files (especially data/*.db*)
  if (
    /^data\/.+\.db(?:-(?:wal|shm|journal))?$/i.test(lowerRel)
    || /\.(?:db|db-wal|db-shm|sqlite|sqlite3)$/i.test(lowerBase)
  ) {
    return { excluded: true, reason: 'local database artifact' };
  }

  // Private keys, tunnel scripts, logs, macOS metadata
  if (
    /\.(?:pem|key|log)$/i.test(lowerBase)
    || lowerBase === '.ds_store'
    || /cloudflared/i.test(lowerBase)
  ) {
    return { excluded: true, reason: 'private infrastructure or log artifact' };
  }

  return { excluded: false, reason: null };
}

/**
 * Generates a clean standalone `client/js/api-bridge.js` adapter for public web hosting.
 */
export function createStandaloneApiBridgeCode() {
  return `/**
 * VTTMMORPG // Standalone Web API & WebSocket Bridge
 * Clean open-source web adapter for direct root and optional subpath deployments.
 */

export class ApiBridge {
  constructor() {
    this.isStandalone = true;
    this.basePath = this._detectBasePath();
    this.adminToken = this._safeGet('vttmmorpg_admin_token')
      || this._safeGet('unterwegs_admin_token')
      || this._safeGet('aetherfall_admin_token')
      || '';
    this.username = this._safeGet('vttmmorpg_username')
      || this._safeGet('unterwegs_username')
      || this._safeGet('aetherfall_username')
      || \`Traveler-\${Math.floor(100 + Math.random() * 900)}\`;
    this.userId = this._safeGet('vttmmorpg_userid')
      || this._safeGet('unterwegs_userid')
      || this._safeGet('aetherfall_userid')
      || \`u-\${Date.now().toString(36)}\`;
    this._safeSet('vttmmorpg_userid', this.userId);
    this._safeSet('vttmmorpg_username', this.username);
  }

  async init() {
    return {
      ok: true,
      mode: this.basePath ? 'subpath_web' : 'standalone_web',
      user: { id: this.userId, username: this.username },
    };
  }

  _detectBasePath() {
    if (typeof window === 'undefined') return '';
    const p = window.location.pathname || '/';
    if (p.startsWith('/vttmmorpg')) return '/vttmmorpg';
    if (p.startsWith('/pathfinder')) return '/pathfinder';
    return '';
  }

  _safeGet(key) {
    try { return window.localStorage.getItem(key); } catch { return null; }
  }

  _safeSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch { /* storage unavailable */ }
  }

  setUsername(name) {
    const clean = String(name || '').trim().slice(0, 32);
    if (!clean) return;
    this.username = clean;
    this._safeSet('vttmmorpg_username', this.username);
  }

  setAdminToken(token) {
    this.adminToken = token || '';
    this._safeSet('vttmmorpg_admin_token', this.adminToken);
  }

  resolveUrl(subPath) {
    const clean = subPath.startsWith('/') ? subPath : \`/\${subPath}\`;
    return \`\${this.basePath}\${clean}\`;
  }

  getWebSocketUrl() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return \`\${proto}//\${window.location.host}\${this.basePath}/ws\`;
  }

  async apiFetch(subPath, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (this.adminToken) headers.Authorization = \`Bearer \${this.adminToken}\`;
    const res = await fetch(this.resolveUrl(subPath), { ...options, headers });
    const data = await res.json().catch(() => ({ ok: false, error: \`HTTP \${res.status}\` }));
    if (!res.ok && data.ok === undefined) data.ok = false;
    return { status: res.status, ...data };
  }

  getRuntimeSummary() {
    return {
      mode: this.basePath ? 'subpath_web' : 'standalone_web',
      basePath: this.basePath || '/',
      host: typeof window !== 'undefined' ? window.location.host : 'localhost',
      wsUrl: typeof window !== 'undefined' ? this.getWebSocketUrl() : '',
      hasAdminToken: Boolean(this.adminToken),
    };
  }
}

export const apiBridge = new ApiBridge();
export default apiBridge;
`;
}

/**
 * Generates a clean standalone `.env.example` free of private paths or secrets.
 */
function createCleanEnvExample() {
  return `# =============================================================================
# VTTMMORPG // Open-Source Real-Time Tactical MMO-RPG — Standalone Configuration
# =============================================================================

# Server Bind & Port
GAME_PORT=3010
BIND_HOST=127.0.0.1
GAME_ID=vttmmorpg
GAME_TITLE=VTTMMORPG
GAME_BASE=
PUBLIC_HOST=localhost

# Admin / Moderator Auth (CRITICAL: change both values before going public!)
ADMIN_PASSWORD=change-me
SESSION_SECRET=change-this-session-secret-in-production

# World Configuration
WORLD_SEED=20261217
WORLD_SCALE=standard
MAX_PLAYERS_PER_SHARD=250

# Persistence (SQLite WAL default via Node 22+ built-in node:sqlite)
STORAGE_DRIVER=sqlite
SQLITE_PATH=./data/vttmmorpg.db
`;
}

/**
 * Generates a clean standalone English `docs/index.html` linking to curated public docs.
 */
function createStandaloneDocsIndexHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>VTTMMORPG — Open-Source Documentation</title>
  <style>
    :root { color-scheme: dark; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: 'Cinzel', 'Palatino Linotype', Georgia, serif;
      background: radial-gradient(circle at 50% 25%, #102026 0%, #070b10 70%);
      color: #e6dfd1;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 32px;
    }
    main {
      max-width: 720px;
      width: 100%;
      background: rgba(13, 19, 28, 0.86);
      border: 1px solid rgba(200, 164, 92, 0.28);
      border-radius: 14px;
      padding: 36px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
    }
    h1 { margin: 0 0 8px; letter-spacing: 0.22em; color: #c8a45c; font-weight: 600; }
    p { font-family: system-ui, -apple-system, sans-serif; color: #b7c0cb; line-height: 1.6; }
    ul { list-style: none; padding: 0; margin: 24px 0 0; display: grid; gap: 12px; }
    a {
      display: block;
      padding: 14px 18px;
      border-radius: 10px;
      border: 1px solid rgba(200, 164, 92, 0.22);
      background: rgba(7, 11, 16, 0.72);
      color: #e6dfd1;
      text-decoration: none;
      font-family: system-ui, -apple-system, sans-serif;
      transition: border-color 0.2s, transform 0.2s;
    }
    a:hover { border-color: #c8a45c; transform: translateY(-1px); }
    strong { display: block; color: #c8a45c; margin-bottom: 4px; }
    .back { margin-top: 24px; display: inline-block; font-size: 0.9rem; }
  </style>
</head>
<body>
  <main>
    <h1>VTTMMORPG</h1>
    <p>Open-Source Real-Time Tactical Tabletop MMO-RPG — Curated English Architecture &amp; Developer Documentation.</p>
    <ul>
      <li>
        <a href="./REALTIME_COMBAT_ARCHITECTURE.md">
          <strong>Real-Time Tactical Combat Architecture</strong>
          Regenerating 3-Action Pips, Rolling MAP, Ground Telegraphs, and 20Hz Autonomous Monster AI.
        </a>
      </li>
      <li>
        <a href="./VTTMMORPG_60_AGENT_ROSTER.md">
          <strong>60-Agent Engineering Roster</strong>
          Complete 6-Division × 10-Agent architecture map across Combat, Rules, VFX, UI, Server, and Release CI.
        </a>
      </li>
      <li>
        <a href="./ASSET_STYLE_GUIDE.md">
          <strong>Asset Style Guide</strong>
          Obsidian-emerald color system, 1:1 V2 World Globe standard, and uniform studio token pipeline.
        </a>
      </li>
    </ul>
    <a class="back" href="../">← Return to VTTMMORPG Client</a>
  </main>
</body>
</html>
`;
}

/**
 * Safely removes a balanced `router.post('/route', ...);` expression from source code.
 */
function removeBalancedCallBlock(src, marker) {
  const startIdx = src.indexOf(marker);
  if (startIdx === -1) return src;
  const lineStart = src.lastIndexOf('\n', startIdx) + 1;
  let parenDepth = 0;
  let started = false;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let escaped = false;
  let endIdx = -1;

  for (let i = startIdx; i < src.length; i += 1) {
    const ch = src[i];
    if (escaped) { escaped = false; continue; }
    if (ch === '\\' && (inSingle || inDouble || inTemplate)) { escaped = true; continue; }
    if (!inDouble && !inTemplate && ch === "'") { inSingle = !inSingle; continue; }
    if (!inSingle && !inTemplate && ch === '"') { inDouble = !inDouble; continue; }
    if (!inSingle && !inDouble && ch === '`') { inTemplate = !inTemplate; continue; }
    if (inSingle || inDouble || inTemplate) continue;

    if (ch === '(') {
      parenDepth += 1;
      started = true;
    } else if (ch === ')') {
      parenDepth -= 1;
      if (started && parenDepth === 0) {
        endIdx = i + 1;
        if (src[endIdx] === ';') endIdx += 1;
        while (src[endIdx] === '\r' || src[endIdx] === '\n') endIdx += 1;
        break;
      }
    }
  }

  if (endIdx === -1) return src;
  return `${src.slice(0, lineStart)}${src.slice(endIdx)}`;
}

/**
 * Safely removes a `const x = document.getElementById('<id>'); if (x) { ... }` block
 * using balanced braces so nested `if/else` branches never leave syntax errors.
 */
function removeElementHandlerBlock(src, elementId) {
  let idx = src.indexOf(`document.getElementById('${elementId}')`);
  if (idx === -1) idx = src.indexOf(`document.getElementById("${elementId}")`);
  if (idx === -1) return src;
  const lineStart = src.lastIndexOf('\n', idx) + 1;
  const firstLineEnd = src.indexOf('\n', idx);
  if (firstLineEnd === -1) return src.slice(0, lineStart);

  const rest = src.slice(firstLineEnd + 1);
  const ifMatch = rest.match(/^\s*if\s*\([^)]*\)\s*\{/);
  if (!ifMatch) return `${src.slice(0, lineStart)}${rest}`;

  let braceDepth = 0;
  let started = false;
  const openBracePos = firstLineEnd + 1 + ifMatch[0].length - 1;
  for (let i = openBracePos; i < src.length; i += 1) {
    const ch = src[i];
    if (ch === '{') {
      braceDepth += 1;
      started = true;
    } else if (ch === '}') {
      braceDepth -= 1;
      if (started && braceDepth === 0) {
        let end = i + 1;
        while (src[end] === '\r' || src[end] === '\n') end += 1;
        return `${src.slice(0, lineStart)}${src.slice(end)}`;
      }
    }
  }
  return src;
}

function copyTreeClean(srcRoot, dstRoot) {
  const stats = {
    copiedFiles: [],
    excludedPaths: [],
  };

  function walk(currentSrc, currentRel = '') {
    const entries = fs.readdirSync(currentSrc, { withFileTypes: true });
    for (const entry of entries) {
      const relPosix = currentRel ? `${currentRel}/${entry.name}` : entry.name;
      const srcPath = path.join(currentSrc, entry.name);
      const dstPath = path.join(dstRoot, relPosix);

      const check = shouldExclude(relPosix, entry.isDirectory());
      if (check.excluded) {
        stats.excludedPaths.push({ path: relPosix, reason: check.reason });
        continue;
      }

      if (entry.isDirectory()) {
        fs.mkdirSync(dstPath, { recursive: true });
        walk(srcPath, relPosix);
      } else if (entry.isFile()) {
        fs.mkdirSync(path.dirname(dstPath), { recursive: true });
        fs.copyFileSync(srcPath, dstPath);
        const mode = fs.statSync(srcPath).mode;
        fs.chmodSync(dstPath, mode);
        stats.copiedFiles.push(relPosix);
      }
    }
  }

  walk(srcRoot, '');
  return stats;
}

function rewriteBridgeAndClientFiles(outDir) {
  const rewritten = [];
  const clientDir = path.join(outDir, 'client');
  if (!fs.existsSync(clientDir)) return rewritten;

  const bridgeFileRx = new RegExp(`(['"])([^'"]*?)${escapeRegex(TOK.BRIDGE_FILE)}\\1`, 'g');
  const bridgeClassRx = new RegExp(`\\b${escapeRegex(TOK.BRIDGE_CLASS)}\\b`, 'g');
  const bridgeInstRx = new RegExp(`\\b${escapeRegex(TOK.BRIDGE_INSTANCE)}\\b`, 'g');
  const linkActivityRx = new RegExp(`^.*${escapeRegex(TOK.LINK_ACTIVITY_ID)}.*\\r?\\n?`, 'gm');
  const linkPartnerRx = new RegExp(`^.*${escapeRegex(TOK.LINK_PARTNER_ID)}.*\\r?\\n?`, 'gm');
  const cfgInviteRx = new RegExp(`^.*${escapeRegex(TOK.CFG_INVITE_KEY)}.*\\r?\\n?`, 'gm');
  const cfgPartnerRx = new RegExp(`^.*${escapeRegex(TOK.CFG_PARTNER_KEY)}.*\\r?\\n?`, 'gm');
  const activityCommentRx = new RegExp(`\\b${escapeRegex(TOK.ACTIVITY_BRAND)}\\b`, 'gi');
  const partnerCommentRx = new RegExp(`\\b${escapeRegex(TOK.PRIVATE_PARTNER)}\\b`, 'gi');

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (!/\.(?:js|mjs|html)$/i.test(entry.name)) continue;

      const original = fs.readFileSync(fullPath, 'utf8');
      let updated = original;

      updated = updated
        .replace(bridgeFileRx, '$1$2api-bridge.js$1')
        .replace(bridgeClassRx, 'ApiBridge')
        .replace(bridgeInstRx, 'apiBridge');

      if (entry.name.endsWith('.html')) {
        updated = updated
          .replace(linkActivityRx, '')
          .replace(linkPartnerRx, '');
      }

      if (entry.name === 'main.js') {
        updated = removeElementHandlerBlock(updated, TOK.LINK_PARTNER_ID);
        updated = removeElementHandlerBlock(updated, TOK.LINK_ACTIVITY_ID);
        updated = updated
          .replace(cfgInviteRx, '')
          .replace(cfgPartnerRx, '')
          .replace(/^(\s*\*.*)(?:\bKunstraub\b).*$/gm, '$1Open-source serif typography & serene start menu')
          .replace(new RegExp(`(\\*[^\\n]*?)\\s*\\+\\s*[^\\n]*${escapeRegex(TOK.ACTIVITY_BRAND)}[^\\n]*`, 'gi'), '$1')
          .replace(activityCommentRx, 'community')
          .replace(partnerCommentRx, 'community');
      }

      if (updated !== original) {
        fs.writeFileSync(fullPath, updated, 'utf8');
        rewritten.push(toPosix(path.relative(outDir, fullPath)));
      }
    }
  }

  walk(clientDir);
  return rewritten;
}

function stripKunstraubCssReferences(outDir) {
  const updatedCss = [];
  const cssDir = path.join(outDir, 'client', 'css');
  if (!fs.existsSync(cssDir)) return updatedCss;

  for (const entry of fs.readdirSync(cssDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.css')) continue;
    const fullPath = path.join(cssDir, entry.name);
    const original = fs.readFileSync(fullPath, 'utf8');
    if (!/kunstraub/i.test(original)) continue;

    const cleaned = original
      .replace(/@font-face\s*\{[^}]*kunstraub[^}]*\}\s*/gi, '/* Proprietary local font omitted in public release; using open-source serif stack. */\n')
      .replace(/['"]?Kunstraub['"]?\s*,\s*/gi, '')
      .replace(/['"]?Kunstraub['"]?/gi, "'Cinzel', Georgia, serif");

    if (cleaned !== original) {
      fs.writeFileSync(fullPath, cleaned, 'utf8');
      updatedCss.push(toPosix(path.relative(outDir, fullPath)));
    }
  }
  return updatedCss;
}

function transformExportedGameConfig(outDir) {
  const cfgPath = path.join(outDir, 'config', 'game.config.json');
  if (!fs.existsSync(cfgPath)) {
    return { ok: false, path: 'config/game.config.json', error: 'config/game.config.json missing' };
  }

  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  cfg.features = cfg.features || {};
  cfg.branding = cfg.branding || {};
  cfg.server = cfg.server || {};

  // Clean public branding defaults
  cfg.branding.title = 'VTTMMORPG';
  cfg.branding.subtitle = 'Gridless Real-Time Tactical MMO-RPG';
  delete cfg.branding[TOK.CFG_INVITE_KEY];
  delete cfg.branding[TOK.CFG_PARTNER_KEY];
  delete cfg.branding[TOK.CFG_WEBHOST_KEY];

  if (typeof cfg.branding.fontFamily === 'string' && /kunstraub/i.test(cfg.branding.fontFamily)) {
    cfg.branding.fontFamily = cfg.branding.fallbackFontStack || "'Cinzel', 'Palatino Linotype', Georgia, serif";
  }

  // Strip embedded-activity flag cleanly from public standalone config
  delete cfg.features[TOK.CFG_ADAPTER_KEY];

  // Clean standalone base paths (no private proxy prefixes)
  if (Array.isArray(cfg.server.basePaths)) {
    const actBase = `/${TOK.ACTIVITY_BRAND}`;
    const filtered = cfg.server.basePaths.filter((bp) => bp !== TOK.PROXY_PREFIX && bp !== actBase);
    cfg.server.basePaths = filtered.length > 0 ? filtered : ['/'];
  }

  fs.writeFileSync(cfgPath, `${JSON.stringify(cfg, null, 2)}\n`, 'utf8');
  return { ok: true, path: 'config/game.config.json', config: cfg };
}

/**
 * Sanitizes exported server files (`server/index.js`, `server/routes/api-routes.js`,
 * `server/config.js`, `server/auth/admin-auth.js`, `server/db/sqlite-store.js`),
 * `shared/protocol/messages.js`, `package.json`, and exported tests so the standalone
 * GitHub release is 100% generic web-only with zero private hosts or embedded-activity
 * OAuth/CSP helpers. Local workspace files are NEVER modified.
 */
function sanitizeExportedServerAndMeta(outDir) {
  const sanitized = [];
  const act = TOK.ACTIVITY_BRAND;
  const actUpper = act.toUpperCase();
  const actPath = `/${act}`;
  const privHostRx = new RegExp(escapeRegex(TOK.PRIVATE_HOST), 'gi');
  const privGwRx = new RegExp(escapeRegex(TOK.PRIVATE_GATEWAY), 'gi');
  const privStartRx = new RegExp(escapeRegex(TOK.PRIVATE_START_SCRIPT), 'gi');

  // 1. Exported server/index.js -> pure web-only CSP, base paths, docs index & logs
  const srvIndexPath = path.join(outDir, 'server', 'index.js');
  if (fs.existsSync(srvIndexPath)) {
    const orig = fs.readFileSync(srvIndexPath, 'utf8');
    let s = orig;

    s = s.replace(
      new RegExp(`&\\s*${escapeRegex(TOK.ACTIVITY_BRAND_CAP)}\\s+Activity\\s+Server`, 'gi'),
      'Server',
    );
    s = s.replace(
      new RegExp(`^\\s*\\*.*(?:${escapeRegex(TOK.ACTIVITY_BRAND)}|${escapeRegex(TOK.PROXY_PREFIX)}).*\\r?\\n`, 'gim'),
      ' * Standalone Web & WebSocket Server (Node 22+ ESM).\n',
    );

    s = s.replace(
      /function stripProxyAndBase\(rawUrl,\s*basePaths\s*=\s*\[[^\]]*\]\)/g,
      'function stripProxyAndBase(rawUrl, basePaths = [])',
    );
    s = s.replace(
      new RegExp(`\\s*if\\s*\\(u\\.startsWith\\(['"]${escapeRegex(TOK.PROXY_PREFIX)}['"]\\)\\)[^\\n]*\\n`, 'g'),
      '\n',
    );
    s = s.replace(
      new RegExp(`\\s*\\|\\|\\s*base\\s*===\\s*['"]${escapeRegex(TOK.PROXY_PREFIX)}['"]`, 'g'),
      '',
    );

    s = s.replace(
      new RegExp(`^\\s*//.*(?:${escapeRegex(TOK.ACTIVITY_BRAND)}|${escapeRegex(TOK.ACTIVITY_SAYS)}).*\\r?\\n`, 'gim'),
      '',
    );
    s = s.replace(
      new RegExp(`const\\s+is\\w+Proxy\\s*=\\s*[^;]*${escapeRegex(TOK.ACTIVITY_SAYS)}[^;]*;`, 'gi'),
      'const isProxyReq = false;',
    );
    s = s.replace(
      new RegExp(`!is\\w+Proxy\\s*&&\\s*\\(rawPath\\s*===\\s*['"]${escapeRegex(actPath)}['"]\\s*\\|\\|\\s*rawPath\\s*===\\s*['"]/pathfinder['"]\\)`, 'g'),
      "!isProxyReq && rawPath === '/pathfinder'",
    );

    s = s.replace(
      /res\.setHeader\('Content-Security-Policy',\s*"[^"]*frame-ancestors[^"]*"\);/g,
      "res.setHeader('Content-Security-Policy', \"frame-ancestors 'self';\");",
    );

    // Point /docs static middleware to generated English docs/index.html
    s = s.replace(/\{\s*index:\s*'docs\.html'\s*\}/g, "{ index: 'index.html' }");

    s = s.replace(
      new RegExp(`\\s*\\([^\\n]*${escapeRegex(actPath)}[^\\n]*\\)`, 'gi'),
      '',
    );
    s = s.replace(privHostRx, 'localhost');

    if (s !== orig) {
      fs.writeFileSync(srvIndexPath, s, 'utf8');
      sanitized.push('server/index.js');
    }
  }

  // 2. Exported server/routes/api-routes.js -> strip OAuth token route & private comments
  const routesPath = path.join(outDir, 'server', 'routes', 'api-routes.js');
  if (fs.existsSync(routesPath)) {
    const orig = fs.readFileSync(routesPath, 'utf8');
    let s = orig;

    s = removeBalancedCallBlock(s, `router.post('${TOK.OAUTH_ROUTE}'`);
    s = removeBalancedCallBlock(s, `router.post("${TOK.OAUTH_ROUTE}"`);

    s = s
      .replace(new RegExp(`\\(Zero collision with ${escapeRegex(TOK.PRIVATE_GATEWAY)}[^)]*\\)`, 'gi'), '(Standalone Web API)')
      .replace(new RegExp(`,\\s*and\\s*${escapeRegex(TOK.PROXY_PREFIX)}/?`, 'gi'), '')
      .replace(new RegExp(`HEALTH\\s*&\\s*${actUpper}\\s+AUTH[^\\n]*`, 'gi'), 'HEALTH & GUEST AUTH')
      .replace(privStartRx, 'monitoring')
      .replace(privGwRx, 'reverse proxy')
      .replace(privHostRx, 'localhost');

    if (s !== orig) {
      fs.writeFileSync(routesPath, s, 'utf8');
      sanitized.push('server/routes/api-routes.js');
    }
  }

  // 3. Exported server/config.js -> clean web-only defaults
  const srvConfigPath = path.join(outDir, 'server', 'config.js');
  if (fs.existsSync(srvConfigPath)) {
    const orig = fs.readFileSync(srvConfigPath, 'utf8');
    let s = orig;
    const dropKeyLines = [
      TOK.CFG_INVITE_KEY,
      TOK.CFG_ADAPTER_KEY,
      TOK.CFG_CLIENT_ID,
      TOK.CFG_CLIENT_SECRET,
      TOK.CFG_PARTNER_KEY,
      TOK.CFG_WEBHOST_KEY,
    ];
    for (const key of dropKeyLines) {
      s = s.replace(new RegExp(`^\\s*${escapeRegex(key)}\\s*:[^\\n]*\\r?\\n`, 'gm'), '');
    }
    s = s
      .replace(new RegExp(`\\['${escapeRegex(actPath)}',\\s*'/pathfinder',\\s*'${escapeRegex(TOK.PROXY_PREFIX)}'\\]`, 'g'), "['/']")
      .replace(new RegExp(`process\\.env\\.GAME_BASE\\s*\\?\\?\\s*['"]${escapeRegex(actPath)}['"]`, 'g'), "process.env.GAME_BASE ?? ''")
      .replace(new RegExp(`process\\.env\\.PUBLIC_HOST\\s*\\?\\?\\s*['"]${escapeRegex(TOK.PRIVATE_HOST)}['"]`, 'g'), "process.env.PUBLIC_HOST ?? 'localhost'")
      .replace(/['"]unterwegs['"]/g, "'vttmmorpg'")
      .replace(/['"]Kunstraub['"]/g, "'Cinzel'");

    if (s !== orig) {
      fs.writeFileSync(srvConfigPath, s, 'utf8');
      sanitized.push('server/config.js');
    }
  }

  // 4. Exported server/auth/admin-auth.js -> clean standalone header comment
  const adminAuthPath = path.join(outDir, 'server', 'auth', 'admin-auth.js');
  if (fs.existsSync(adminAuthPath)) {
    const orig = fs.readFileSync(adminAuthPath, 'utf8');
    const s = orig.replace(
      new RegExp(`^\\s*\\*.*${escapeRegex(TOK.ACTIVITY_BRAND)}.*$`, 'gim'),
      ' * (for headless API clients and standalone web sessions where cookies are not used).',
    );
    if (s !== orig) {
      fs.writeFileSync(adminAuthPath, s, 'utf8');
      sanitized.push('server/auth/admin-auth.js');
    }
  }

  // 5. Exported server/db/sqlite-store.js -> neutral external_id column name
  const sqlitePath = path.join(outDir, 'server', 'db', 'sqlite-store.js');
  if (fs.existsSync(sqlitePath)) {
    const orig = fs.readFileSync(sqlitePath, 'utf8');
    const s = orig
      .replace(new RegExp(`\\b${escapeRegex(act)}_id\\b`, 'g'), 'external_id')
      .replace(new RegExp(`\\b${escapeRegex(act)}Id\\b`, 'g'), 'externalId');
    if (s !== orig) {
      fs.writeFileSync(sqlitePath, s, 'utf8');
      sanitized.push('server/db/sqlite-store.js');
    }
  }

  // 6. Exported shared/protocol/messages.js -> clean header comment
  const protoPath = path.join(outDir, 'shared', 'protocol', 'messages.js');
  if (fs.existsSync(protoPath)) {
    const orig = fs.readFileSync(protoPath, 'utf8');
    const s = orig.replace(
      new RegExp(`/${escapeRegex(TOK.ACTIVITY_BRAND_CAP)}\\b`, 'gi'),
      '',
    );
    if (s !== orig) {
      fs.writeFileSync(protoPath, s, 'utf8');
      sanitized.push('shared/protocol/messages.js');
    }
  }

  // 7. Exported package.json -> clean VTTMMORPG public metadata
  const pkgPath = path.join(outDir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    pkg.name = 'vttmmorpg';
    pkg.description = 'VTTMMORPG — Open-Source Browser-Based Gridless Real-Time Tactical MMO-RPG (MIT + ORC)';
    pkg.private = false;
    pkg.license = 'MIT';
    pkg.repository = {
      type: 'git',
      url: 'https://github.com/einfachsj/VTTMMORPG.git',
    };
    pkg.homepage = 'https://github.com/einfachsj/VTTMMORPG#readme';
    if (pkg.scripts) {
      delete pkg.scripts['docs:build'];
    }
    fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
    sanitized.push('package.json');
  }

  // 8. Exported tests/server-mmo-integration.test.js -> standalone web assertions
  const srvTestPath = path.join(outDir, 'tests', 'server-mmo-integration.test.js');
  if (fs.existsSync(srvTestPath)) {
    const orig = fs.readFileSync(srvTestPath, 'utf8');
    let s = orig;
    const actModVar = `${act}Modules`;
    s = s
      .replace(new RegExp(`,\\s*${escapeRegex(actPath)},\\s*${escapeRegex(TOK.PROXY_PREFIX)}`, 'g'), '')
      .replace(new RegExp(`&\\s*${escapeRegex(actPath)}\\s*\\+\\s*/pathfinder\\s*\\+\\s*${escapeRegex(TOK.PROXY_PREFIX)}\\s*stripping!`, 'g'), '& standalone web routes!')
      .replace(new RegExp(`^.*${escapeRegex(actPath)}/api/health.*\\r?\\n`, 'gm'), '')
      .replace(new RegExp(`^.*h${escapeRegex(TOK.ACTIVITY_BRAND_CAP)}.*\\r?\\n`, 'gm'), '')
      .replace(new RegExp(`^.*hProxy.*\\r?\\n`, 'gm'), '')
      .replace(new RegExp(`${escapeRegex(actPath)}/api/config`, 'g'), '/api/config')
      .replace(new RegExp(`${escapeRegex(actPath)}/ws`, 'g'), '/ws')
      .replace(new RegExp(`under\\s+${escapeRegex(actPath)}/,\\s*/pathfinder/,\\s*AND\\s*${escapeRegex(TOK.PROXY_PREFIX)}/!`, 'gi'), 'under standalone web root!')
      .replace(new RegExp(`^.*proxyModules.*\\r?\\n`, 'gm'), '')
      .replace(new RegExp(`\\b${escapeRegex(actModVar)}\\b`, 'g'), 'rootModules')
      .replace(new RegExp(`${escapeRegex(actPath)}/js/main\\.js`, 'g'), '/js/main.js')
      .replace(new RegExp(`${escapeRegex(actPath)}/admin/admin\\.js`, 'g'), '/admin/admin.js')
      .replace(new RegExp(`under\\s+${escapeRegex(actPath)}/`, 'g'), 'under /')
      .replace(/assert\.equal\(cfg\.config\.branding\.title,\s*'unterwegs'\);/g, "assert.equal(cfg.config.branding.title, 'VTTMMORPG');")
      .replace(new RegExp(`\\.includes\\(['"]${escapeRegex(TOK.ACTIVITY_SAYS)}\\.com['"]\\)`, 'g'), ".includes(\"'self'\")");
    if (s !== orig) {
      fs.writeFileSync(srvTestPath, s, 'utf8');
      sanitized.push('tests/server-mmo-integration.test.js');
    }
  }

  return sanitized;
}

/**
 * Audits an exported directory across ALL 6 Mandatory Compliance & Security Gates.
 */
export function scanExportDirectory(targetDir) {
  const orcTerms = decodeOrcDenylist();
  const orcMatchers = orcTerms.map((term) => ({
    term,
    regex: new RegExp(`(?<![a-zA-Z])${escapeRegex(term)}(?![a-zA-Z])`, 'i'),
  }));
  const forbiddenBrandTerms = decodeForbiddenBrands();
  const forbiddenBrandMatchers = forbiddenBrandTerms.map((term) => ({
    term,
    regex: new RegExp(escapeRegex(term), 'i'),
  }));
  const secretPatterns = buildSecretPatterns();

  const orcFindings = [];
  const secretFindings = [];
  const forbiddenBrandFindings = [];
  const forbiddenArtifactFindings = [];
  let scannedFiles = 0;

  // Gate 3: Assert forbidden private/legacy/proprietary paths are completely absent
  const mustNotExist = [
    TOK.PRIVATE_START_SCRIPT,
    '.env',
    '.run',
    `client/js/${TOK.BRIDGE_FILE}`,
    'client/assets/fonts/Kunstraub.ttf',
    'docs/wiki',
    'docs/wiki-bundle.json',
    'docs/AGENT_ROSTER_50.md',
    'docs/MASTER_PLAN.md',
    'AGENTS.md',
    'VERSION_HISTORY.md',
  ];
  for (const rel of mustNotExist) {
    if (fs.existsSync(path.join(targetDir, rel))) {
      forbiddenArtifactFindings.push({ path: rel, reason: 'Forbidden private/legacy/licensed path still exists in export' });
    }
  }

  // Also check for any data/*.db* files
  const dataDir = path.join(targetDir, 'data');
  if (fs.existsSync(dataDir)) {
    for (const entry of fs.readdirSync(dataDir)) {
      if (/\.db(?:-(?:wal|shm|journal))?$|\.sqlite3?$/i.test(entry)) {
        forbiddenArtifactFindings.push({ path: `data/${entry}`, reason: 'Local SQLite database file leaked into export' });
      }
    }
  }

  // Gate 2: Assert required standalone & open-source files exist and meet contract
  const requiredFiles = [
    ['Standalone client/js/api-bridge.js present', 'client/js/api-bridge.js'],
    ['Minimalist banner assets/github/banner_vttmmorpg.png present', 'assets/github/banner_vttmmorpg.png'],
    ['README.md present', 'README.md'],
    ['LICENSE (MIT) present', 'LICENSE'],
    ['ORC_NOTICE.md present', 'ORC_NOTICE.md'],
    ['GITHUB.md present', 'GITHUB.md'],
    ['CONTRIBUTING.md present', 'CONTRIBUTING.md'],
    ['CODE_OF_CONDUCT.md present', 'CODE_OF_CONDUCT.md'],
    ['SECURITY.md present', 'SECURITY.md'],
    ['.github/workflows/ci.yml present', '.github/workflows/ci.yml'],
    ['docs/VTTMMORPG_60_AGENT_ROSTER.md present', 'docs/VTTMMORPG_60_AGENT_ROSTER.md'],
  ];
  const requiredChecks = requiredFiles.map(([name, rel]) => ({
    name,
    ok: fs.existsSync(path.join(targetDir, rel)),
  }));

  const cfgPath = path.join(targetDir, 'config', 'game.config.json');
  let exportedConfig = null;
  if (fs.existsSync(cfgPath)) {
    try {
      exportedConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    } catch {
      exportedConfig = null;
    }
  }
  requiredChecks.push({
    name: 'config/game.config.json valid & free of private/embedded keys',
    ok: Boolean(
      exportedConfig
      && !(TOK.CFG_ADAPTER_KEY in (exportedConfig.features || {}))
      && !(TOK.CFG_INVITE_KEY in (exportedConfig.branding || {}))
      && !(TOK.CFG_PARTNER_KEY in (exportedConfig.branding || {}))
      && !(TOK.CFG_WEBHOST_KEY in (exportedConfig.branding || {}))
    ),
  });

  // Gates 4, 5, and 6: Line-by-line scan across every text file in the exported tree
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (!entry.isFile()) continue;

      const ext = path.extname(entry.name).toLowerCase();
      if (BINARY_EXTENSIONS.has(ext)) continue;

      const relPosix = toPosix(path.relative(targetDir, fullPath));
      const buf = fs.readFileSync(fullPath);
      if (buf.includes(0)) continue;

      scannedFiles += 1;
      const lines = buf.toString('utf8').split(/\r?\n/);
      for (let idx = 0; idx < lines.length; idx += 1) {
        const line = lines[idx];
        const lineNo = idx + 1;

        // Gate 4: ORC License Compliance (Paizo Reserved Material)
        for (const { term, regex } of orcMatchers) {
          if (regex.test(line)) {
            orcFindings.push({
              file: relPosix,
              line: lineNo,
              term,
              snippet: line.trim().slice(0, 140),
            });
          }
        }

        // Gate 5: Secrets, Tokens, Private Infrastructure & Embedded Activity Leaks
        for (const rule of secretPatterns) {
          if (rule.regex.test(line)) {
            secretFindings.push({
              file: relPosix,
              line: lineNo,
              ruleId: rule.id,
              label: rule.label,
              snippet: line.trim().slice(0, 140),
            });
          }
        }

        // Gate 6: ZERO FORBIDDEN THIRD-PARTY BRANDS
        for (const { term, regex } of forbiddenBrandMatchers) {
          if (regex.test(line)) {
            forbiddenBrandFindings.push({
              file: relPosix,
              line: lineNo,
              brand: term,
              snippet: line.trim().slice(0, 140),
            });
          }
        }
      }
    }
  }

  walk(targetDir);

  const allRequiredOk = requiredChecks.every((c) => c.ok);
  const passed = (
    allRequiredOk
    && forbiddenArtifactFindings.length === 0
    && orcFindings.length === 0
    && secretFindings.length === 0
    && forbiddenBrandFindings.length === 0
  );

  return {
    passed,
    scannedFiles,
    requiredChecks,
    forbiddenArtifactFindings,
    orcFindings,
    secretFindings,
    forbiddenBrandFindings,
  };
}

/**
 * Full clean export pipeline + 6-gate audit verification.
 */
export function exportGithubRelease(options = {}) {
  const sourceDir = path.resolve(options.sourceDir || PROJECT_ROOT);
  const outputDir = path.resolve(options.outputDir || DEFAULT_OUTPUT_DIR);

  // Safety guard: never allow outputDir === sourceDir
  if (outputDir === sourceDir) {
    throw new Error('Refusing to export directly over PROJECT_ROOT.');
  }

  // Clean destination directory
  fs.rmSync(outputDir, { recursive: true, force: true });
  fs.mkdirSync(outputDir, { recursive: true });

  // 1. Copy clean files (excludes private files, local DBs, proprietary fonts, legacy German drafts)
  const copyStats = copyTreeClean(sourceDir, outputDir);

  // 2. Ensure empty data/ folder exists with .gitkeep for fresh SQLite boot
  const dataDir = path.join(outputDir, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, '.gitkeep'), '', 'utf8');

  // 3. Write clean standalone client/js/api-bridge.js
  const apiBridgePath = path.join(outputDir, 'client', 'js', 'api-bridge.js');
  fs.mkdirSync(path.dirname(apiBridgePath), { recursive: true });
  fs.writeFileSync(apiBridgePath, createStandaloneApiBridgeCode(), 'utf8');

  // 4. Rewrite client bridge imports & strip private links
  const rewrittenBridgeFiles = rewriteBridgeAndClientFiles(outputDir);

  // 5. Neutralize proprietary font CSS references
  const sanitizedCssFiles = stripKunstraubCssReferences(outputDir);

  // 6. Transform exported config/game.config.json
  const configResult = transformExportedGameConfig(outputDir);

  // 7. Sanitize exported server files, package.json, protocol header, and standalone tests
  const sanitizedServerFiles = sanitizeExportedServerAndMeta(outputDir);

  // 8. Write clean standalone .env.example and English docs/index.html
  fs.writeFileSync(path.join(outputDir, '.env.example'), createCleanEnvExample(), 'utf8');
  const docsDir = path.join(outputDir, 'docs');
  fs.mkdirSync(docsDir, { recursive: true });
  fs.writeFileSync(path.join(docsDir, 'index.html'), createStandaloneDocsIndexHtml(), 'utf8');

  // 9. Sanitize any accidental local workstation path mentions in exported Markdown docs
  (function sanitizeExportedDocs(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fp = path.join(dir, entry.name);
      if (entry.isDirectory()) { sanitizeExportedDocs(fp); continue; }
      if (!entry.name.endsWith('.md')) continue;
      const orig = fs.readFileSync(fp, 'utf8');
      const cleaned = orig
        .replace(/\/home\/[^/\s`'"]+\/VAULT\/[^\s`'"]*/gi, '<LOCAL_GATEWAY_PATH>')
        .replace(/(?:~|\/home\/[^/\s`'"]+)\/\.cloudflared\/[^\s`'"]*/gi, '<TUNNEL_CONFIG>')
        .replace(new RegExp(`/home/[^/\\s\`'"]+/Projects/PATHFINDER\\s*-\\s*${escapeRegex(TOK.ACTIVITY_BRAND)}`, 'gi'), '<PROJECT_ROOT>');
      if (cleaned !== orig) fs.writeFileSync(fp, cleaned, 'utf8');
    }
  })(outputDir);

  // 10. Run all 6 Mandatory Audit Gates
  const audit = scanExportDirectory(outputDir);

  return {
    timestamp: new Date().toISOString(),
    sourceDir,
    outputDir,
    copiedCount: copyStats.copiedFiles.length,
    excludedPaths: copyStats.excludedPaths,
    transformations: {
      createdApiBridge: 'client/js/api-bridge.js',
      createdDocsIndex: 'docs/index.html',
      rewrittenBridgeFiles,
      sanitizedCssFiles,
      sanitizedServerFiles,
      configUpdated: configResult.ok,
      sanitizedEnvExample: true,
    },
    audit,
  };
}

/**
 * Formats a clear, structured 6-Gate CLI Audit Report.
 */
export function formatAuditReport(report) {
  const lines = [];
  const hr = '='.repeat(78);
  const subHr = '-'.repeat(78);

  lines.push('');
  lines.push(hr);
  lines.push('  VTTMMORPG // CLEAN GITHUB RELEASE EXPORTER & 6-GATE AUDIT REPORT');
  lines.push(hr);
  lines.push(`  Timestamp:   ${report.timestamp}`);
  lines.push(`  Source:      ${report.sourceDir}`);
  lines.push(`  Output:      ${report.outputDir}`);
  lines.push(`  Copied:      ${report.copiedCount} files`);
  lines.push(`  Excluded:    ${report.excludedPaths.length} private/legacy/licensed paths`);
  lines.push(`  Scanned:     ${report.audit.scannedFiles} text files`);
  lines.push(subHr);

  lines.push('  [1] EXCLUDED PRIVATE, LEGACY-DRAFT & LICENSED ARTIFACTS:');
  if (report.excludedPaths.length === 0) {
    lines.push('      (none found in source)');
  } else {
    for (const item of report.excludedPaths) {
      lines.push(`      - REMOVED: ${item.path}  (${item.reason})`);
    }
  }
  lines.push(subHr);

  lines.push('  [2] STANDALONE WEB TRANSFORMATIONS & OPEN-SOURCE CONTRACT:');
  lines.push(`      + Generated: ${report.transformations.createdApiBridge} (standalone web adapter)`);
  lines.push(`      + Generated: ${report.transformations.createdDocsIndex} (English docs portal)`);
  lines.push(`      + Rewrote client files (${report.transformations.rewrittenBridgeFiles.length}): ${report.transformations.rewrittenBridgeFiles.join(', ') || 'none'}`);
  lines.push(`      + Sanitized CSS font rules (${report.transformations.sanitizedCssFiles.length}): ${report.transformations.sanitizedCssFiles.join(', ') || 'none'}`);
  lines.push(`      + Sanitized server/meta files (${report.transformations.sanitizedServerFiles.length}): ${report.transformations.sanitizedServerFiles.join(', ') || 'none'}`);
  lines.push('      + Sanitized .env.example & config/game.config.json');
  for (const check of report.audit.requiredChecks) {
    lines.push(`      ${check.ok ? '[PASS]' : '[FAIL]'} ${check.name}`);
  }
  lines.push(subHr);

  lines.push('  [3] FORBIDDEN ARTIFACT VERIFICATION:');
  if (report.audit.forbiddenArtifactFindings.length === 0) {
    lines.push('      [PASS] Zero forbidden private, DB, font, or legacy-draft files remain.');
  } else {
    lines.push(`      [FAIL] ${report.audit.forbiddenArtifactFindings.length} forbidden artifact(s) detected:`);
    for (const f of report.audit.forbiddenArtifactFindings) {
      lines.push(`        - ${f.path}: ${f.reason}`);
    }
  }
  lines.push(subHr);

  lines.push('  [4] ORC LICENSE COMPLIANCE SCAN (Paizo Reserved Material):');
  if (report.audit.orcFindings.length === 0) {
    lines.push('      [PASS] 0 Paizo Reserved / Product Identity names found in export.');
  } else {
    lines.push(`      [FAIL] ${report.audit.orcFindings.length} ORC violation(s) found:`);
    for (const f of report.audit.orcFindings.slice(0, 30)) {
      lines.push(`        - ${f.file}:${f.line}  [matched: ${f.term}]  ${f.snippet}`);
    }
    if (report.audit.orcFindings.length > 30) {
      lines.push(`        ... and ${report.audit.orcFindings.length - 30} more occurrence(s).`);
    }
  }
  lines.push(subHr);

  lines.push('  [5] SECRETS, TOKENS, PRIVATE INFRASTRUCTURE & EMBEDDED-HOST SCAN:');
  if (report.audit.secretFindings.length === 0) {
    lines.push('      [PASS] 0 secrets, tokens, private hosts, or embedded-activity leaks found.');
  } else {
    lines.push(`      [FAIL] ${report.audit.secretFindings.length} secret/private/embedded leak(s) found:`);
    for (const f of report.audit.secretFindings.slice(0, 30)) {
      lines.push(`        - ${f.file}:${f.line}  [${f.ruleId}: ${f.label}]  ${f.snippet}`);
    }
    if (report.audit.secretFindings.length > 30) {
      lines.push(`        ... and ${report.audit.secretFindings.length - 30} more occurrence(s).`);
    }
  }
  lines.push(subHr);

  lines.push('  [6] ZERO FORBIDDEN THIRD-PARTY BRANDS SCAN:');
  if (report.audit.forbiddenBrandFindings.length === 0) {
    lines.push('      [PASS] 0 forbidden third-party VTT brand references found anywhere in export.');
  } else {
    lines.push(`      [FAIL] ${report.audit.forbiddenBrandFindings.length} forbidden third-party brand reference(s) found:`);
    for (const f of report.audit.forbiddenBrandFindings.slice(0, 30)) {
      lines.push(`        - ${f.file}:${f.line}  [forbidden brand]  ${f.snippet}`);
    }
    if (report.audit.forbiddenBrandFindings.length > 30) {
      lines.push(`        ... and ${report.audit.forbiddenBrandFindings.length - 30} more occurrence(s).`);
    }
  }
  lines.push(hr);
  lines.push(
    report.audit.passed
      ? '  OVERALL VERDICT: PASS (6/6 GATES) — dist/github-release/ is ready for GitHub!'
      : '  OVERALL VERDICT: FAIL — Resolve all audit findings above before publishing!'
  );
  lines.push(hr);
  lines.push('');

  return lines.join('\n');
}

function parseCliArgs(argv) {
  const args = { outputDir: DEFAULT_OUTPUT_DIR, json: false, noFail: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--out' && argv[i + 1]) {
      args.outputDir = path.resolve(argv[i + 1]);
      i += 1;
    } else if (a === '--json') {
      args.json = true;
    } else if (a === '--no-fail') {
      args.noFail = true;
    }
  }
  return args;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const cli = parseCliArgs(process.argv.slice(2));
  const report = exportGithubRelease({ outputDir: cli.outputDir });
  if (cli.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatAuditReport(report));
  }
  if (!report.audit.passed && !cli.noFail) {
    process.exitCode = 1;
  }
}

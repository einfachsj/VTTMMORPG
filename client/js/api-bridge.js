/**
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
      || `Traveler-${Math.floor(100 + Math.random() * 900)}`;
    this.userId = this._safeGet('vttmmorpg_userid')
      || this._safeGet('unterwegs_userid')
      || this._safeGet('aetherfall_userid')
      || `u-${Date.now().toString(36)}`;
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
    const clean = subPath.startsWith('/') ? subPath : `/${subPath}`;
    return `${this.basePath}${clean}`;
  }

  getWebSocketUrl() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}${this.basePath}/ws`;
  }

  async apiFetch(subPath, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (this.adminToken) headers.Authorization = `Bearer ${this.adminToken}`;
    const res = await fetch(this.resolveUrl(subPath), { ...options, headers });
    const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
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

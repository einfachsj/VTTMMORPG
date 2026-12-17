/**
 * AETHERFALL // Admin Authentication & RBAC (Default initial password: 1234)
 * Supports BOTH HttpOnly cookie (for /admin web app) AND Authorization: Bearer token
 * (for headless API clients and standalone web sessions where cookies are not used).
 */

import crypto from 'node:crypto';

export const ROLES = Object.freeze({
  player: 10,
  helper: 20,
  moderator: 30,
  gm: 40,
  admin: 50,
  superadmin: 60,
});

export class AdminAuthService {
  constructor(config, store) {
    this.config = config;
    this.store = store;
    this.secret = config.sessionSecret;
    this.failedAttempts = new Map();
    const persisted = store.getSetting('admin_password_override', null);
    this.currentPassword = persisted || config.adminPassword || '1234';
  }

  isDefaultPasswordActive() {
    return this.currentPassword === '1234';
  }

  timingSafeCompare(a, b) {
    const ba = Buffer.from(String(a || ''), 'utf8');
    const bb = Buffer.from(String(b || ''), 'utf8');
    const maxLen = Math.max(ba.length, bb.length, 1);
    const pa = Buffer.alloc(maxLen);
    const pb = Buffer.alloc(maxLen);
    ba.copy(pa);
    bb.copy(pb);
    return ba.length === bb.length && crypto.timingSafeEqual(pa, pb);
  }

  login(password, ip = '127.0.0.1', actorName = 'Admin') {
    const now = Date.now();
    const rec = this.failedAttempts.get(ip) || { count: 0, resetAt: now + 60_000 };
    if (now > rec.resetAt) { rec.count = 0; rec.resetAt = now + 60_000; }
    if (rec.count >= 15) {
      return { ok: false, status: 429, error: 'Zu viele fehlgeschlagene Login-Versuche. Bitte 60 Sekunden warten.' };
    }

    if (!this.timingSafeCompare(password, this.currentPassword)) {
      rec.count += 1;
      this.failedAttempts.set(ip, rec);
      this.store.appendAudit({ actor: actorName, role: 'guest', action: 'ADMIN_LOGIN_FAILED', target: ip });
      return { ok: false, status: 401, error: 'Falsches Admin-Passwort.' };
    }

    this.failedAttempts.delete(ip);
    const token = this.signToken({ actor: actorName, role: 'superadmin', exp: now + 12 * 3600_000 });
    this.store.appendAudit({ actor: actorName, role: 'superadmin', action: 'ADMIN_LOGIN_SUCCESS', target: ip });
    return {
      ok: true,
      token,
      role: 'superadmin',
      isDefaultPassword: this.isDefaultPasswordActive(),
    };
  }

  rotatePassword(newPassword, actor = 'Admin') {
    const clean = String(newPassword || '').trim();
    if (clean.length < 4) return { ok: false, error: 'Passwort muss mindestens 4 Zeichen lang sein.' };
    this.currentPassword = clean;
    this.store.setSetting('admin_password_override', clean);
    this.store.appendAudit({ actor, role: 'superadmin', action: 'ADMIN_PASSWORD_ROTATED' });
    return { ok: true, isDefaultPassword: this.isDefaultPasswordActive() };
  }

  signToken(payload) {
    const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', this.secret).update(body).digest('base64url');
    return `afadm1.${body}.${sig}`;
  }

  verifyToken(token) {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3 || parts[0] !== 'afadm1') return null;
    const [, body, sig] = parts;
    const expected = crypto.createHmac('sha256', this.secret).update(body).digest('base64url');
    if (!this.timingSafeCompare(sig, expected)) return null;
    try {
      const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      if (!payload.exp || Date.now() > payload.exp) return null;
      return payload;
    } catch {
      return null;
    }
  }

  extractSessionFromRequest(req) {
    const authHeader = req.headers?.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const s = this.verifyToken(authHeader.slice(7).trim());
      if (s) return s;
    }
    const cookieTok = req.cookies?.aetherfall_admin;
    if (cookieTok) return this.verifyToken(cookieTok);
    return null;
  }

  requireAdmin(minRole = 'moderator') {
    return (req, res, next) => {
      const sess = this.extractSessionFromRequest(req);
      if (!sess || (ROLES[sess.role] || 0) < (ROLES[minRole] || 30)) {
        return res.status(401).json({ ok: false, error: 'Admin-Authentifizierung erforderlich (Login mit Passwort).' });
      }
      req.adminSession = sess;
      next();
    };
  }
}

# Security Policy

## Supported Versions

Security fixes are applied directly to the `main` branch of **VTTMMORPG** (`https://github.com/einfachsj/VTTMMORPG`). Self-hosters should run the latest tagged release or the tip of `main` on **Node.js 22 LTS** or newer.

| Version | Supported |
| --- | --- |
| `main` / latest `2.x` | Yes |
| Older pre-release snapshots | No |

---

## Reporting a Vulnerability

If you discover a security vulnerability (such as authentication bypass, P2P escrow duplication, XSS/CSRF in the client or `/admin` dashboard, SQL injection, or server DoS):

1. **Please do NOT open a public GitHub issue** for unpatched security vulnerabilities.
2. Report the issue privately using **GitHub Private Vulnerability Reporting** under the **Security** tab of `https://github.com/einfachsj/VTTMMORPG/security/advisories/new`.
3. Include as much detail as possible:
   - Affected file(s), endpoint(s), or WebSocket packet type
   - Step-by-step reproduction instructions or a minimal proof of concept
   - Impact assessment and any suggested fix
4. Maintainers will acknowledge receipt within **72 hours**, coordinate a fix, and credit reporters (unless anonymity is requested) once the patch is released.

---

## Mandatory Production Hardening for Self-Hosters

Before exposing a **VTTMMORPG** server to the public internet, complete every item below:

1. **Rotate the Default Admin Password (`1234`) Immediately**
   - For zero-friction local onboarding, the initial development fallback password for `/admin` is `1234`.
   - **Never run a public server with `1234`!** Set a strong, unique `ADMIN_PASSWORD` in `.env` (or rotate it immediately inside `/admin` via `/api/admin/rotate-password`).
2. **Set a Cryptographically Strong `SESSION_SECRET`**
   - Generate at least 32 random bytes (e.g., `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`) and store it in `.env` as `SESSION_SECRET`.
3. **Bind to Loopback Behind a TLS Reverse Proxy**
   - Keep `BIND_HOST=127.0.0.1` in `.env` and terminate HTTPS/WSS through **Caddy** or **Nginx** (see [`GITHUB.md`](./GITHUB.md)).
   - Never expose raw unencrypted HTTP/WS admin endpoints over public networks.
4. **Protect `.env` and SQLite Database Backups**
   - Keep `.env`, `data/*.db*`, and backup archives readable only by the server service account (`chmod 600 .env`).
   - Perform regular online SQLite WAL backups before upgrading.
5. **Keep Dependencies & Node.js Updated**
   - Monitor `npm audit` and apply Node.js 22+ security patches promptly.

# Dispensa Kiosk — Staging Environment Configuration

**Required environment variables for staging deployment.**  
Values are **not** included here — operator must supply them securely.

---

## Backend Environment Variables

| Variable | Required | Purpose | Notes |
|----------|----------|---------|-------|
| `DATABASE_URL` | Yes | PostgreSQL connection string | Must point to staging DB |
| `ACCESS_TOKEN_SECRET` | Yes | JWT access token signing | ≥ 32 chars, high entropy |
| `REFRESH_TOKEN_SECRET` | Yes | JWT refresh token signing | ≥ 32 chars, high entropy |
| `KIOSK_ALLOWED_ORIGINS` | Yes | Comma-separated list of allowed kiosk origins | e.g. `https://kiosk1.staging.example.com,https://kiosk2.staging.example.com` |
| `KIOSK_RATE_LIMIT_SECRET` | Yes | HMAC key for pairing rate-limit IP hashing | ≥ 32 chars, high entropy. **Separate from JWT secrets.** |
| `NODE_ENV` | Yes | Runtime environment | Must be `production` for secure cookies |
| `PORT` | No | HTTP server port | Default: 5001 |
| `FRONTEND_URL` | No | Frontend origin for CORS | e.g. `https://staging.example.com` |

### Cookie Security (Enforced by Code)

The kiosk device cookie is set with:
```javascript
res.cookie('kiosk_session', credential, {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',  // Requires NODE_ENV=production
  sameSite: 'strict',
  path: '/api/kiosk/device',
  maxAge: 30 * 24 * 60 * 60 * 1000  // 30 days
});
```

**Staging must use HTTPS** (`secure: true`) or the cookie will be rejected by browsers.

### CORS Configuration

The Express app uses permissive CORS for development:

```javascript
app.use(cors({ credentials: true, origin: true }));  // app.ts:13
```

**Kiosk device endpoints** (`/api/kiosk/device/*`) are protected by the `requireKioskOrigin` middleware which validates the `Origin` header against `KIOSK_ALLOWED_ORIGINS`:

```javascript
const configured = (process.env.KIOSK_ALLOWED_ORIGINS || '')
  .split(',')
  .map(v => v.trim())
  .filter(Boolean);

if (origin && configured.includes(origin)) { next(); return; }
```

- `KIOSK_ALLOWED_ORIGINS` **must** include every kiosk device's origin (scheme + host + port)
- In non-production, same-hostname origins are allowed as fallback
- Dashboard/frontend origin should be in `FRONTEND_URL` or general CORS config
- **The `requireKioskOrigin` middleware is the effective origin guard for kiosk endpoints**; the permissive `cors({ origin: true })` allows the browser to send credentials, but `requireKioskOrigin` rejects unauthorized origins before any handler runs.

### Cookie Domain Considerations

| Scenario | Cookie Domain | `KIOSK_ALLOWED_ORIGINS` |
|----------|---------------|-------------------------|
| Kiosk on same domain as API | Not set (default) | `https://api.staging.example.com` |
| Kiosk on subdomain (e.g., `kiosk.staging.example.com`) | Not set (default works for subdomain) | `https://kiosk.staging.example.com` |
| Kiosk on different domain | Set `domain` in cookie options (code change needed) | Both domains listed |

**Current implementation does not set `domain` attribute** — cookie is host-only. Works for same-host or subdomain deployments.

---

## Frontend Environment Variables

| Variable | Required | Purpose |
|----------|----------|---------|
| `API_BACKEND` | Yes | Backend API base URL for dev proxy | e.g. `http://localhost:5001` (dev) or `https://api.staging.example.com` (staging) |

The frontend build uses `API_BACKEND` only for the dev server proxy. In production/staging, the frontend is served from the same origin as the API (or behind a reverse proxy), so relative `/api` paths work.

---

## Secrets Management Checklist

- [ ] All secrets generated with cryptographically secure random (e.g., `openssl rand -base64 32`)
- [ ] `KIOSK_RATE_LIMIT_SECRET` is **different** from `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET`
- [ ] Secrets stored in staging secrets manager (not in `.env` files in repo)
- [ ] `.env` files are gitignored
- [ ] No secrets in CI/CD logs
- [ ] Staging secrets rotated on schedule

---

## HTTPS / TLS Requirements

| Component | Requirement |
|-----------|-------------|
| Backend API | Valid TLS certificate, HSTS recommended |
| Frontend | Valid TLS certificate |
| Kiosk devices | Valid TLS certificate matching `KIOSK_ALLOWED_ORIGINS` entries |
| Cookie `Secure` flag | Requires HTTPS on kiosk origin |
| `SameSite: strict` | Requires same-site or subdomain navigation |

**Self-signed certificates will not work** for kiosk devices — browsers block `Secure` cookies on untrusted certs.

---

## Example Staging `.env` Template (Backend)

```bash
# Database
DATABASE_URL=postgresql://user:pass@staging-db:5432/dispensa_staging

# JWT
ACCESS_TOKEN_SECRET=<32+ char random>
REFRESH_TOKEN_SECRET=<32+ char random>

# Kiosk
KIOSK_ALLOWED_ORIGINS=https://kiosk1.staging.example.com,https://kiosk2.staging.example.com
KIOSK_RATE_LIMIT_SECRET=<32+ char random, distinct from JWT secrets>

# Runtime
NODE_ENV=production
PORT=5001
FRONTEND_URL=https://staging.example.com
```

---

## Verification Commands (Post-Deploy)

```bash
# 1. Backend health
curl -f https://api.staging.example.com/api/auth/me \
  -H "Authorization: Bearer <valid-staff-token>"

# 2. Kiosk origin check (should 403 without cookie, not 403 origin)
curl -v https://api.staging.example.com/api/kiosk/device/config \
  -H "Origin: https://kiosk1.staging.example.com"

# 3. Pairing endpoint accessible
curl -X POST https://api.staging.example.com/api/kiosk/pair \
  -H "Origin: https://kiosk1.staging.example.com" \
  -H "Content-Type: application/json" \
  -d '{"code":"<valid-pairing-code>","name":"Test Device"}'

# 4. Cookie attributes on pairing response
# Check: HttpOnly, Secure, SameSite=Strict, Path=/api/kiosk/device
```
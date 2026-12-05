# Dispensa Kiosk — Staging Deployment Runbook

**Audience:** Platform/DevOps operator  
**Prerequisite:** Read `STAGING_MIGRATION_PREFLIGHT.md` and `STAGING_ENV_CONFIG.md` first.

---

## 0. Required Infrastructure

| Component | Spec |
|-----------|------|
| PostgreSQL | ≥ 13, `uuid-ossp` extension, staging DB isolated from production |
| Backend host | Node.js 20+, 512MB+ RAM, 1 vCPU+ |
| Frontend host | Static file server (nginx, Cloudflare Pages, Vercel, etc.) |
| TLS | Valid certificates for API domain, frontend domain, all kiosk origins |
| Network | Kiosk origins can reach API on 443; API reaches DB on 5432 |
| Secrets manager | Vault, AWS Secrets Manager, Doppler, or equivalent |

---

## 1. Environment Configuration

1. Provision staging database (isolated from production).
2. Run `STAGING_MIGRATION_PREFLIGHT.md` checks against staging DB.
3. Generate all secrets per `STAGING_ENV_CONFIG.md`.
4. Configure backend environment variables.
5. Configure frontend build with `API_BACKEND` pointing to staging API.
6. Deploy frontend to static host with TLS.

---

## 2. Database Backup (Mandatory Before Migration)

```bash
# 1. Full logical backup
pg_dump -Fc -d "$STAGING_DATABASE_URL" > staging_pre_kiosk_$(date +%Y%m%d_%H%M%S).dump

# 2. Verify backup restorable (on separate test DB)
pg_restore -d "postgresql://user:pass@test-db:5432/dispensa_test" staging_pre_kiosk_*.dump

# 3. Record backup location and timestamp in deployment log
```

**Do not proceed without verified backup.**

---

## 3. Migration Preflight (Run Against Staging DB)

Execute every check in `STAGING_MIGRATION_PREFLIGHT.md`:

```bash
# Quick sanity: all checks in one script
psql "$STAGING_DATABASE_URL" -f staging_preflight_checks.sql
```

Where `staging_preflight_checks.sql` contains all verification queries from the preflight doc.

**All checks must pass.** Document any deviations and resolution.

---

## 4. Migration Application

**Only after explicit approval and verified backup.**

```bash
# 1. Connect to staging DB
psql "$STAGING_DATABASE_URL"

# 2. Apply migration in single transaction (as written)
\i backend/migrations/20261203_self_service_kiosk.sql

# 3. Verify post-migration (see STAGING_MIGRATION_PREFLIGHT.md section 8)
\i backend/migrations/verify_migration.sql
```

**Expected output:** All tables, indexes, FKs, constraints present. No errors.

**Rollback:** If migration fails, transaction aborts automatically. Restore from backup if needed:
```bash
pg_restore --clean --if-exists -d "$STAGING_DATABASE_URL" staging_pre_kiosk_*.dump
```

---

## 5. Backend Deployment

```bash
# 1. Build
cd backend && npm ci && npm run build

# 2. Run database migrations (if any pending non-kiosk migrations)
# npm run migrate  # Only if separate migration system exists

# 3. Start with staging env
NODE_ENV=production \
DATABASE_URL="$STAGING_DATABASE_URL" \
ACCESS_TOKEN_SECRET="$ACCESS_TOKEN_SECRET" \
REFRESH_TOKEN_SECRET="$REFRESH_TOKEN_SECRET" \
KIOSK_ALLOWED_ORIGINS="$KIOSK_ALLOWED_ORIGINS" \
KIOSK_RATE_LIMIT_SECRET="$KIOSK_RATE_LIMIT_SECRET" \
PORT=5001 \
node dist/server.js

# 4. Health check
curl -f http://localhost:5001/health
```

**Process manager:** Use PM2, systemd, or container orchestrator for production-like staging.

---

## 6. Frontend Deployment

```bash
# 1. Build with staging API URL
cd front && npm ci && API_BACKEND=https://api.staging.example.com npm run build

# 2. Deploy dist/ to static host
# nginx example:
#   server { listen 443 ssl; root /var/www/dispensa; try_files $uri /index.html; }
#   ssl_certificate /etc/ssl/certs/staging.example.com.crt;
#   ssl_certificate_key /etc/ssl/private/staging.example.com.key;

# 3. Verify
curl -f https://staging.example.com/
curl -f https://staging.example.com/app.js
```

---

## 7. End-to-End Kiosk Test Checklist

### 7.1 Device Pairing
- [ ] Open `https://kiosk1.staging.example.com/kiosk` on test device
- [ ] Generate pairing code from dashboard (`/dashboard/kiosk` → Devices → Generate)
- [ ] Enter code + device name → "Connect device"
- [ ] Verify: Welcome screen loads, no console errors
- [ ] Verify cookie: `kiosk_session` present, `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/kiosk/device`

### 7.2 Menu & Ordering
- [ ] Menu loads with categories/products
- [ ] Category filtering works
- [ ] Product modal opens, shows modifiers
- [ ] Modifier min/max enforced (cannot add without required, cannot exceed max)
- [ ] Add to cart → cart count updates
- [ ] Cart screen shows lines, quantities, modifier names, line totals
- [ ] Quantity +/- / Remove works
- [ ] Idle timeout returns to welcome, clears cart (configured timeout)

### 7.3 Checkout & Confirmation
- [ ] Click "Place order" → loading state
- [ ] Wait for server response → confirmation screen
- [ ] Confirmation shows: order code, total, "Pay at counter", pickup instructions
- [ ] "Finish" returns to welcome, cart cleared

### 7.4 Cart Persistence (New)
- [ ] Add items to cart
- [ ] Refresh browser (F5)
- [ ] Verify cart restored with same items, quantities, modifiers
- [ ] Wait > 30 min (or temporarily reduce `CART_MAX_AGE_MS` constant in `front/src/features/kiosk/KioskApp.jsx` and rebuild for test) → refresh → cart cleared
- [ ] Place order → refresh → cart empty

### 7.5 Error Handling
- [ ] Invalid pairing code → error shown, can retry
- [ ] Expired pairing code → error shown
- [ ] Revoked device (from dashboard) → 401 on next request → unpaired screen
- [ ] Network offline during checkout → error shown, cart preserved
- [ ] Server 500 during checkout → error shown, cart preserved, retry works

### 7.6 Dashboard Management
- [ ] Login as owner → navigate to Kiosk tab
- [ ] Settings: toggle enabled, save → kiosk menu loads/doesn't load
- [ ] Menu: toggle product visibility, change sort, save → kiosk reflects changes
- [ ] Modifiers: add group/option/ingredient effect, save → kiosk shows modifiers
- [ ] Devices: generate pairing code, rotate credentials, disable/enable, revoke
- [ ] Orders: list shows kiosk orders, fulfillment buttons (queued→ready→completed)

### 7.7 Idempotency & Concurrency
- [ ] Submit same order twice rapidly (simulate double-click) → only 1 sale created
- [ ] Retry after network timeout → returns existing sale, no duplicate

---

## 8. Rollback Procedure

### 8.1 Application Rollback (Code Only)
```bash
# Backend
git checkout <previous-tag> && npm ci && npm run build && restart backend

# Frontend
git checkout <previous-tag> && npm ci && npm run build && redeploy static files
```

### 8.2 Database Rollback (If Migration Applied)
```bash
# 1. Stop backend
# 2. Restore from pre-migration backup
pg_restore --clean --if-exists -d "$STAGING_DATABASE_URL" staging_pre_kiosk_*.dump

# 3. Verify schema reverted
psql "$STAGING_DATABASE_URL" -c "SELECT table_name FROM information_schema.tables WHERE table_name LIKE 'kiosk_%';"
# Should return 0 rows

# 4. Deploy previous code version
```

**RTO target:** < 15 minutes with verified backup.

---

## 9. Sign-Off

| Role | Name | Date | Signature |
|------|------|------|-----------|
| Platform Engineer | | | |
| Backend Developer | | | |
| Frontend Developer | | | |
| QA / Tester | | | |

**Deployment approved for staging:** ☐ Yes  ☐ No (see blockers)

---

## 10. Post-Deployment Monitoring (First 24h)

- [ ] Backend error rate < 0.1%
- [ ] Kiosk pairing success rate > 99%
- [ ] Order submission latency p95 < 2s
- [ ] No duplicate sales from idempotency failures
- [ ] Cart persistence working (check sessionStorage via DevTools on test device)
- [ ] Dashboard kiosk management functional
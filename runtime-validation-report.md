# Runtime Validation Report

**Generated**: 2026-12-02  
**Target**: `/Users/bekkouche/Desktop/dispensa-restaurant-dashboard/backend`

## Summary

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| API startup | PASS | 0 | Integration harness started `createApp()` on an ephemeral loopback port for each test file, after confirming the isolated database was ready. |
| PostgreSQL integration tests | PASS | 0 | 3 test files, 6 tests passed, 0 failed, 0 skipped. |
| Backend type-check | PASS | 0 | `cd backend && npx tsc --noEmit`. |
| Backend build | PASS | 0 | `cd backend && npm run build`. |
| Browser E2E | UNVERIFIED | n/a | Outside this backend/PostgreSQL validation scope; browser rendering and frontend-to-live-API behavior remain gaps. |

**Overall**: PASS for the requested isolated PostgreSQL backend validation; browser E2E and unlisted API workflows remain unverified.

## Environment and isolation

- Docker: available; disposable containers started and were removed successfully.
- Node.js: available; the Node built-in test runner executed the suite.
- PostgreSQL: `postgres:16-alpine`, one disposable container per integration test file.
- Database: `dispensa_test`, random credentials, dynamic loopback-only port, tmpfs-only data mount.
- Schema setup: `backend/migrations/schema.sql`, `backend/migrations/20261201_integration_workflows.sql`, and `backend/migrations/20261202_ingredient_min_qty.sql` were applied inside those test containers. The last migration was also applied separately to the verified local development database for the ingredient fix.
- Existing databases, persistent Docker volumes, `.env`, and unrelated projects were not used or modified.

## Test evidence

Command: `cd backend && npm run test:integration`  
Exit code: `0`

| Test file | Passed | Failed | Scope |
|---|---:|---:|---|
| `tests/integration/auth-tenant-catalog.test.mjs` | 3 | 0 | Authentication/refresh, catalog and recipes, tenant isolation, staff permissions, and `min_qty` API/readback persistence. |
| `tests/integration/stock-purchasing.test.mjs` | 1 | 0 | Opening stock, purchase approval, premature-receipt rejection, partial/final receiving, stock counts. |
| `tests/integration/sales-expenses-approvals.test.mjs` | 2 | 0 | POS stock deduction and rollback, cross-tenant sale/payment checks, correction approvals, payment/settlement consistency, expense CRUD. |

Database assertions verified persisted rows and balances, including exact sale stock deduction and receipt stock addition, payment sums and settlement state, and unchanged sale/line/audit/stock state after an insufficient-stock transaction failed.

## Issues found and fixed

| Severity | Issue | Resolution |
|---|---|---|
| High | Refresh-token rotations could produce identical JWTs within the same signing second. | Added a random JWT ID to refresh tokens. |
| High | Staff access arrays were not encoded as JSONB arrays by `pg`, breaking permission checks for non-empty access lists. | Serialize access values as JSON before insertion. |
| High | Receiving rejected approved purchase orders and partial receipts. | Corrected the eligible order states and verified approval gating plus partial/final receiving. |
| Test-only | PostgreSQL `DATE` values were parsed into JavaScript `Date`, causing timezone shifts in assertions. | Select dates as SQL text and compare date strings directly. |

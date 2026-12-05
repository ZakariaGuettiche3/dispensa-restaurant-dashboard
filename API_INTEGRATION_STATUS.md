# API Integration Status

Updated: 2026-12-02

## Summary

The Express/PostgreSQL API and React workspace integration are implemented across authentication, tenant/resource checks, workspace adapters, and operational workflows. The backend integration suite passes against isolated PostgreSQL 16 databases. Each test file creates a uniquely named disposable container with a random localhost port and a tmpfs-only data mount, applies the schema and migrations there, starts the API on an ephemeral port, and removes only its own container. Separately, a later ingredient-schema fix identified the local Dispensa development database before applying its narrow additive migration; no `.env` contents were recorded.

The current UI build path is `front/`; the root `index.html` still serves an older bundle. The initial source audit is documented in [API_INTEGRATION_MATRIX.md](./API_INTEGRATION_MATRIX.md).

## Verification result

| Check | Result | Evidence |
|---|---|---|
| Isolated PostgreSQL API integration | **PASS** | `cd backend && npm run test:integration`; exit code 0, 6 passed, 0 failed, 0 skipped across 3 test files. |
| PostgreSQL migration application | **PASS** | Integration migrations ran in disposable test databases; `20261202_ingredient_min_qty.sql` was applied to the verified local development database after read-only identity/schema checks. |
| Backend type-check | **PASS** | `cd backend && npx tsc --noEmit`; exit code 0. |
| Backend build | **PASS** | `cd backend && npm run build`; exit code 0. |
| Browser E2E | **UNVERIFIED** | Not part of this backend/database validation task; browser rendering and full frontend-to-live-API behavior remain unverified. |

The runnable test evidence and scope are recorded in [runtime-validation-report.md](./runtime-validation-report.md).

## Development database schema follow-up

The backend's active local development connection was verified as database `dispensa` on the `dispensa-postgres` PostgreSQL 16 container from this repository's Compose project. Before migration, `public.ingredients` had 4 rows and no `min_qty` column. The additive `20261202_ingredient_min_qty.sql` migration added the numeric threshold with default `0` and backfilled NULL threshold values; after migration the table still had the same 4 ingredient rows and no NULL thresholds. A temporary API test tenant and ingredient were created, read back, and removed; all pre-test ingredient IDs remained unchanged.

The broader `20261201_integration_workflows.sql` migration is not applied to the development database. The live schema still lacks workflow columns it defines, including product/snapshot columns on `sale_lines`, cost/discount/settlement columns on `sales`, decision metadata on `requests`, `actor_id` on `adjustments`, and extended expense/rule fields. Its related check-constraint changes are also absent: `stock_moves.type` does not allow `sale`/`correction`, `requests.kind` and `requests.status` omit newer workflow values, and `purchase_orders.status` omits `approved`/`rejected`. Related source paths in `backend/src/services/operations.service.ts` depend on these fields/states. They were not changed or migrated as part of this ingredient fix.

## Implemented and tested against PostgreSQL

| Area | Verified behavior |
|---|---|
| Authentication | Registration, invalid/missing credentials, safe profile response, refresh rotation/replay rejection, and persisted hashed refresh tokens. |
| Tenant boundaries | Restaurant list scoping; cross-tenant catalog and recipe reads/writes; cross-tenant sale reads/updates/line reads/payment creation are denied without changing the sale or creating a payment. |
| Catalog and recipes | Ingredient/product create and update, product deactivation, ingredient deactivation, recipe persistence and product recipe snapshot. |
| Staff and permissions | Staff creation, login, role-based access, area permissions, and denied restricted operations. |
| Stock and purchasing | Opening stock, stock movement persistence, purchase order and approval, rejection of receiving before approval, partial and final receiving, stock/cost updates, and stock-count approval. |
| POS and sale lines | Confirmed sale and line persistence, product/recipe snapshots, calculated totals/costs, and exact ingredient stock deduction. |
| Transactions and rollback | Insufficient-stock sale returns conflict and leaves sale, lines, audit-event counts, and ingredient balance unchanged. Invalid stock/purchase/count/payment operations are also checked for persisted state. |
| Approvals and corrections | Discount request approval, adjustment application, duplicate decision rejection, and persisted sale total/discount changes. |
| Payments and settlement | Partial and final payments, payment tender totals matching `sales.paid`, settlement timestamp only on full payment, and overpayment rejection without an extra payment row. |
| Expenses | Expense create, update and deactivation with persisted values and date. |

Test files:

- `backend/tests/integration/auth-tenant-catalog.test.mjs` — authentication, tenant-scoped catalog/recipes, and staff permissions.
- `backend/tests/integration/stock-purchasing.test.mjs` — stock movements, purchasing/receiving, counts, and invalid-state persistence.
- `backend/tests/integration/sales-expenses-approvals.test.mjs` — POS, tenant boundaries, rollback, approvals, payments/settlement, and expenses.
- `backend/tests/integration/harness.mjs` — disposable PostgreSQL/API lifecycle and helpers.

## Defects found and corrected

- Refresh-token rotation could issue an identical JWT when signing the same payload within one second. Refresh tokens now include a random JWT ID.
- PostgreSQL JSONB staff access values were passed as JavaScript arrays; they are now JSON-serialized before insertion.
- Receiving incorrectly rejected approved purchase orders and did not support the intended partial-receipt flow. It now accepts approved orders and partial receipts while rejecting pending orders.

## Implemented but not verified end-to-end

| Area | Status |
|---|---|
| Workspace API loading, row/unit adapters, and command mapping | Frontend tests pass against a mock API; integration with a live browser session and this PostgreSQL backend is not verified. |
| Corrections and approval paths beyond tested discount adjustments | Source handlers exist, but other correction kinds and all approval combinations are not covered by this suite. |
| Settings, recurring expenses, imports, and remaining operational routes | Implemented in source to varying degrees; not covered by the PostgreSQL workflow suite. |
| File attachments | Metadata/path persistence exists, but frontend base64 attachment behavior is not integrated end-to-end. |
| Full API validation coverage | Zod validation and resource/tenant checks exist on updated paths; the complete API surface has not been exhaustively audited or tested. |

## Environment and test isolation

- The test harness uses `postgres:16-alpine`, random test credentials, a unique container name, a dynamic loopback-only port, and a tmpfs mount at `/var/lib/postgresql/data`.
- The harness verifies that the container's mount is tmpfs-only and asserts `current_database()` is `dispensa_test` before starting the API.
- It sets database and token secrets in the test process only; it does not read or modify `.env`.
- Each test file owns and removes its disposable container. The test command completed successfully, and no `dispensa-it` container remained afterward.
- The integration migration `20261201_integration_workflows.sql` was applied only to disposable test databases. The separate `20261202_ingredient_min_qty.sql` migration was applied only to the verified local Dispensa development database; no pre-existing rows were removed or reset. A temporary API-test tenant and its ingredient were removed after verification, and the original ingredient IDs remained unchanged.

## Remaining risks and known gaps

- Browser rendering and full frontend-to-live-API journeys remain unverified; this task validated backend workflows against PostgreSQL.
- Expense attachments remain metadata-only end-to-end.
- Routes and business workflows outside the listed suite are not proven by these test results.
- Backend ESLint is unavailable because its executable is not declared/installed in the backend dependencies.
- Whole-frontend lint has pre-existing unused-import/variable errors in `Workspace.jsx`, `restaurantSession.js`, and `useRestaurantStore.js`; these were not changed as unrelated.
- The full npm audit previously reported a critical advisory for development dependency `cross-spawn` `7.0.0`–`7.0.6`; the production-only audit reported zero vulnerabilities. The development dependency advisory has not been remediated.
- The root `index.html` remains an older entry point; active development/build commands target `front/`.

## Worktree guard

The tracked `Dispensa_React_Frontend.zip` deletion predates this task. Preserve it as-is. `.env`, `docker-compose.yml`, `front/`, `backend/`, and other untracked files existed in the worktree; do not restore, clean, or overwrite them as part of this task.

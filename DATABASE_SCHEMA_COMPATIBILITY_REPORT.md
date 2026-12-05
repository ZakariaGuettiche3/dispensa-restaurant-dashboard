# Development Database Schema Compatibility Report

**Generated:** 2026-12-02
**Status:** Read-only audit complete; no migrations or data/schema changes were made.

## Scope and evidence

Compared the live PostgreSQL catalog and existing row-value distributions with:

- `backend/migrations/schema.sql`
- `backend/migrations/20261201_integration_workflows.sql`
- `backend/migrations/20261202_ingredient_min_qty.sql`
- SQL in all files under `backend/src/models/` and `backend/src/services/operations.service.ts`
- Backend controllers, route registrations, validation schemas, and tenant/auth middleware

Column types, defaults, nullability, constraints, and indexes were read from PostgreSQL metadata. Existing values for the constrained status/type fields and row counts relevant to new foreign keys/defaults were inspected with read-only queries. No request bodies, passwords, or financial amounts are included here.

## Database identity

| Property | Verified value |
|---|---|
| Database | `dispensa` |
| Schema | `public` |
| Database user | `dispensa` |
| Server address | `192.168.107.2/32` |
| Server port | `5432` |
| PostgreSQL version | `16.15` |

This identifies the connected development database at audit time. Reconfirm this identity immediately before any later approved migration.

## Executive findings

1. The live database contains the 21 tables in `schema.sql`. For columns shared with the base schema, types, defaults, and nullability match; the existing primary keys, unique constraint, and base foreign keys/checks also match.
2. `ingredients.min_qty` is already present as nullable `NUMERIC DEFAULT 0`, consistent with the base schema and the applied `20261202_ingredient_min_qty.sql`. The physical position of the column differs from the base file, but PostgreSQL column order is not a contract and the backend uses named columns.
3. The live database is missing **23 columns** declared by `20261201_integration_workflows.sql`, across six tables.
4. Four existing check constraints are stale relative to current service workflows: `stock_moves.type`, `requests.kind`, `requests.status`, and `purchase_orders.status`.
5. All 19 indexes declared by `schema.sql` are present. The one index declared by the integration migration, `idx_sale_lines_product`, is absent because its indexed column is absent.
6. No existing records conflict with the proposed expanded check-constraint value sets. The current development data is small, but several new fields must remain unknown/null rather than be inferred from unrelated legacy values.

## Base-schema coverage by table

For each table below, every column present in both `schema.sql` and the live database was compared for type, default, and nullability. Primary/unique constraints and declared indexes were compared separately; all base-schema definitions match. The integration-migration omissions and stale checks are detailed in the following matrices.

| Table | Base-schema column/constraint comparison | Integration-migration differences |
|---|---|---|
| `restaurants` | Match | None |
| `staff` | Match | None |
| `refresh_tokens` | Match | None |
| `suppliers` | Match | None |
| `ingredients` | Match | `min_qty` is present and matches; no remaining gap |
| `products` | Match | None |
| `recipes` | Match | None |
| `ingredient_usage` | Match | None |
| `quotes` | Match | None |
| `purchase_orders` | Base columns/FKs match; status check is stale | `purchase_orders_status_check` |
| `receipts` | Match | None |
| `stock_moves` | Base columns/FKs match; type check is stale | `stock_moves_type_check` |
| `sales` | Base columns/FKs match | `settled_at`, `cost_total`, `discount_total` absent |
| `sale_lines` | Base columns/FKs match | Six product/snapshot columns and `idx_sale_lines_product` absent |
| `payments` | Match | None |
| `adjustments` | Base columns/FKs match | `actor_id` absent |
| `expenses` | Base columns/checks/FKs match | Five workflow columns absent |
| `expense_rules` | Base columns/FKs match | Six workflow columns absent |
| `files` | Match | None |
| `requests` | Base columns/FKs match; kind/status checks are stale | `decided_by`, `decided_at`, `requests_kind_check`, `requests_status_check` |
| `audit_events` | Match | None |

## Compatibility matrix — missing columns

“Actual” is the live `public` schema. The expected definitions below are from `20261201_integration_workflows.sql`.

| Table.column | Expected backend definition | Actual database definition | Affected API/workflow | Safe correction and existing-data treatment |
|---|---|---|---|---|
| `sale_lines.product_id` | Nullable `UUID`, FK to `products(id)`, no default | Column and FK absent | `POST /api/sales`, `PUT /api/sales/:id` (confirmation), `POST /api/sales/:saleId/lines`; `confirmSale` joins product lines to products | Add as nullable with the declared FK. There are 0 sale lines now, so no backfill is needed. If a target has legacy ingredient-only lines, do not invent product mappings; require an audited mapping or leave those rows unlinked. |
| `sale_lines.product_name` | Nullable `TEXT`, no default | Absent | Sale-line creation and confirmation snapshots | Add nullable. Current table is empty; do not synthesize historical product names. |
| `sale_lines.unit_price` | Nullable `NUMERIC`, no default | Absent | Sale-line pricing and confirmation | Add nullable. Current table is empty; do not infer historical prices. |
| `sale_lines.line_total` | Nullable `NUMERIC`, no default | Absent | Sale total calculation/line snapshot | Add nullable. Current table is empty; no backfill. |
| `sale_lines.cost_total` | Nullable `NUMERIC`, no default | Absent | Recipe-cost snapshot and sale confirmation | Add nullable. Current table is empty; no backfill. |
| `sale_lines.recipe_snapshot` | `JSONB NOT NULL DEFAULT '[]'::jsonb` | Absent | Sale confirmation uses the recipe snapshot to calculate stock movements/cost | Add with the migration default. Current table is empty. Do not reconstruct historical recipe snapshots if legacy rows exist elsewhere. |
| `sales.settled_at` | Nullable `DATE`, no default | Absent | `POST /api/payments`; `recordPayment` sets/clears settlement date | Add nullable. No backfill is needed to represent existing settlement history; current sales contain no confirmed sale. |
| `sales.cost_total` | `NUMERIC NOT NULL DEFAULT 0` | Absent | Sale confirmation and cost reporting | Add with the declared default. The current database has one `draft` sale and no confirmed sales, so it will receive the default `0`. For any other database with confirmed historical sales, do not present this default as reconstructed historical cost. |
| `sales.discount_total` | `NUMERIC NOT NULL DEFAULT 0` | Absent | Approved discount/refund/cancel adjustments and sale totals | Add with the declared default. The current one-sale dataset is a draft; no confirmed historical sale requires a discount backfill. |
| `adjustments.actor_id` | Nullable `UUID`, FK to `staff(id)`, no default | Column and FK absent | `POST /api/adjustments`; `applyApprovedCorrection` audit/actor attribution | Add nullable with the declared FK. There are 0 adjustment rows; do not infer an actor for legacy rows in another database. |
| `requests.decided_by` | Nullable `UUID`, FK to `staff(id)`, no default | Column and FK absent | `PATCH /api/requests/:id/status`; `decideRequest` and approved corrections | Add nullable with the declared FK. There are 0 requests. Do not use the requester's `actor_id` as a substitute for the decision-maker. |
| `requests.decided_at` | Nullable `TIMESTAMPTZ`, no default | Absent | Request approval/rejection and correction application | Add nullable. There are 0 requests; no backfill. |
| `expenses.title` | Nullable `TEXT`, no default | Absent | `POST/PUT /api/expenses`; `saveExpense` | Add nullable. There is 1 existing expense; leave its title `NULL` rather than derive one from its note/category. |
| `expenses.status` | Nullable `TEXT`, check in `draft`, `paid`, `unpaid`; no default | Column and check absent | Expense creation/update/archive and recurring expense generation | Add nullable with the declared check. The existing expense's paid state cannot be determined from the old columns; leave it `NULL`, not guessed. |
| `expenses.due_date` | Nullable `DATE`, no default | Absent | Expense update and recurring expense workflows | Add nullable. Existing expense has no reliable due-date source; leave `NULL`. |
| `expenses.paid_date` | Nullable `DATE`, no default | Absent | Expense update and payment status/reporting | Add nullable. Existing expense has no reliable paid-date source; leave `NULL`. |
| `expenses.archived` | `BOOLEAN NOT NULL DEFAULT FALSE` | Absent | `DELETE /api/expenses/:id` (archive behavior) and expense listing | Add with the declared default. The existing expense receives `FALSE`; this preserves it as active rather than deleting it. |
| `expense_rules.title` | Nullable `TEXT`, no default | Absent | `POST/PUT /api/expense-rules`; `saveExpenseRule` and `runExpenseRule` | Add nullable. There are 0 rules; no backfill. |
| `expense_rules.category` | Nullable `TEXT`, check against the expense categories in `schema.sql`; no default | Column and check absent | Expense-rule creation/update/run | Add nullable with the declared check. There are 0 rules; no backfill. |
| `expense_rules.frequency` | Nullable `TEXT`, check in `weekly`, `monthly`, `yearly`; no default | Column and check absent | `saveExpenseRule` and `runExpenseRule` | Add nullable with the declared check. There are 0 rules; no backfill. |
| `expense_rules.mode` | Nullable `TEXT`, check in `automatic`, `review`; no default | Column and check absent | Rule creation and generated expense behavior | Add nullable with the declared check. There are 0 rules; no backfill. |
| `expense_rules.next_run` | Nullable `DATE`, no default | Absent | `runExpenseRule` scheduling | Add nullable. There are 0 rules; no backfill. |
| `expense_rules.active` | `BOOLEAN NOT NULL DEFAULT TRUE` | Absent | Expense-rule list, update, and run | Add with the declared default. There are 0 rules; no backfill. |

## Compatibility matrix — stale constraints and missing declared index

| Table.constraint/index | Expected definition | Actual database definition | Affected API/workflow | Safe correction and data compatibility |
|---|---|---|---|---|
| `stock_moves_type_check` | `type IN ('opening','delivery','count','waste','sale','correction')` | Allows only `opening`, `delivery`, `count`, `waste` | `POST /api/stock-moves`; internal sale confirmation (`confirmSale`) and approved correction workflows write `sale`/`correction` movements | Replace with the wider check in one transaction. Current data has only 1 `opening` movement; no rows need rewriting. |
| `requests_kind_check` | `kind IN ('count','price','purchase','correction','discount','refund','cancel')` | Allows only `count`, `price`, `purchase`, `correction` | `POST /api/requests`; discount/refund/cancel approval workflows | Replace with the wider check in one transaction. There are 0 requests; no data backfill. |
| `requests_status_check` | `status IN ('pending','approved','rejected','applied')` | Allows only `pending`, `approved`, `rejected` | Request decisions and `applyApprovedCorrection` set `applied` | Replace with the wider check in one transaction. There are 0 requests; no data backfill. |
| `purchase_orders_status_check` | `status IN ('draft','pending','approved','rejected','partial','received')` | Allows only `draft`, `pending`, `partial`, `received` | `PATCH /api/requests/:id/status` decisions and `receivePurchaseOrder` | Replace with the wider check in one transaction. There are 0 purchase orders; no data backfill. |
| `idx_sale_lines_product` | B-tree index on `sale_lines(product_id)` | Absent | Product-based sale-line joins during confirmation | Create as declared after adding `product_id`. The table currently has 0 rows. |

The existing primary keys, `recipes(product_id, ingredient_id)` unique constraint, base foreign keys, and all other base-schema checks are present and validated. No other index declared in `schema.sql` is missing.

## Data compatibility checks

Read-only counts and constrained-value distributions at audit time:

| Data set | Existing rows/values |
|---|---|
| `sales` | 1 row, status `draft`; no confirmed sales |
| `sale_lines` | 0 rows |
| `stock_moves` | 1 row, type `opening` |
| `requests` | 0 rows |
| `purchase_orders` | 0 rows |
| `adjustments` | 0 rows |
| `expenses` | 1 row, category `electricity` |
| `expense_rules` | 0 rows |

The existing values are all within the expanded check-constraint domains. New nullable FK columns have no existing rows to validate or map. For the current data, the defaults that will affect existing rows are `sales.cost_total = 0`, `sales.discount_total = 0`, and `expenses.archived = FALSE`; the sale is a draft, and the expense remains unarchived. The migration also defaults `sale_lines.recipe_snapshot` to `[]`, but that table is empty. The new expense status/date/title fields must remain `NULL` for the existing expense because the old schema does not establish those facts.

For a different target database, repeat these preflight queries. In particular, do not run the migration if existing confirmed sales, legacy sale lines, or expense records require a business-value backfill decision that has not been approved.

## Migration overlap and proposed ordered plan

### Overlap

- `backend/migrations/schema.sql` defines `ingredients.min_qty NUMERIC DEFAULT 0`.
- `backend/migrations/20261201_integration_workflows.sql` also contains `ADD COLUMN IF NOT EXISTS min_qty NUMERIC`, alongside the workflow changes in the matrix.
- `backend/migrations/20261202_ingredient_min_qty.sql` adds the column if absent, sets its default to `0`, and updates existing `NULL` values to `0`. This is the ingredient migration already applied to the development database.
- The live database already has `min_qty` with default `0`; do **not** rerun `20261202_ingredient_min_qty.sql` or add another `min_qty` definition. The `20261201` `IF NOT EXISTS` clause will skip this column.
- The workflow columns, original check definitions, and product index show that the workflow portion of `20261201_integration_workflows.sql` is not present in this development schema. Isolated-test application of that migration is not evidence that it has been applied to this development database.

### Proposed plan (not executed)

1. **Approval and preflight:** after approval, reconnect and assert `dispensa` / `public` / the expected development server identity. Recheck the constrained-value distributions, row counts, and the specific absent columns/index. Stop if the target differs or any unsupported values/data needing a business decision appear.
2. **Apply the existing workflow migration once:** apply `backend/migrations/20261201_integration_workflows.sql` to this verified development database, rather than creating a second migration that duplicates its definitions. Run it transactionally so the check-constraint replacements cannot be left half-applied. Its `min_qty` addition is guarded with `IF NOT EXISTS`; do not rerun the already-applied `20261202` migration.
3. **Verify catalog and preservation:** confirm all 23 columns and their types/defaults/nullability, the three new foreign keys, the four expanded checks, and `idx_sale_lines_product`. Verify existing row counts and the existing ingredient/sale/expense identifiers remain unchanged; confirm defaults are as expected and the old expense's status/date/title values remain `NULL`.
4. **Validate behavior separately:** run the existing PostgreSQL integration suite against its isolated disposable database, then perform only approved read-only verification against development. The prior isolated PostgreSQL suite passed (6 tests); that validates test-database behavior, not an applied change to this development database.

No migration was run and no source, database, configuration, or application file was changed for this audit.

## Index performance notes (not confirmed compatibility defects)

These are query-backed candidates, not indexes declared by `schema.sql` or the workflow migration. The current development dataset is too small to justify adding them without `EXPLAIN (ANALYZE, BUFFERS)` evidence and a workload need:

- `adjustments(restaurant_id, created_at)` for `GET /api/adjustments`
- `expense_rules(restaurant_id, created_at)` for `GET /api/expense-rules`
- `files(restaurant_id, created_at)` for `GET /api/files`
- `quotes(restaurant_id, date, created_at)` for `GET /api/quotes`
- `receipts(restaurant_id, date, created_at)` for `GET /api/receipts`
- `requests(restaurant_id, created_at)` (and possibly actor-scoped variant) for `GET /api/requests`
- `suppliers(restaurant_id, name)` for `GET /api/suppliers`
- `stock_moves(restaurant_id, date, created_at)` for `GET /api/stock-moves`

These should not be mixed into the compatibility migration absent measured need.

## Source-level drift (not database schema gaps)

`backend/src/models/types.ts` still reflects the earlier schema for several interfaces: `Ingredient` omits `min_qty`; `Sale`/`SaleLine` omit workflow snapshot fields; `StockMove.type` omits `sale`/`correction`; `PurchaseOrder.status` omits `approved`/`rejected`; and `Request` omits the newer kind/status values and decision metadata. These do not change the live database diagnosis, but should be reconciled in a separately approved source-code change if the workflow migration is adopted.

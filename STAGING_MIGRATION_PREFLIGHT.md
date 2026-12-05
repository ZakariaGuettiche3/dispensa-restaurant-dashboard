# Dispensa Kiosk — Staging Migration Preflight Checklist

**Migration file:** `backend/migrations/20261203_self_service_kiosk.sql`
**Target:** Staging database only — DO NOT run against development

---

## 1. PostgreSQL Version & Extension Compatibility

| Check | SQL | Expected |
|-------|-----|----------|
| PostgreSQL version | `SELECT version();` | ≥ 13 (for `GENERATED` identity, `uuid_generate_v4`) |
| `uuid-ossp` extension | `SELECT * FROM pg_extension WHERE extname = 'uuid-ossp';` | Must exist (for `uuid_generate_v4()`) |
| `pgcrypto` extension (optional) | `SELECT * FROM pg_extension WHERE extname = 'pgcrypto';` | Recommended for `gen_random_uuid()` alternative |

**Action if missing:**
```sql
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
```

---

## 2. Existing Composite Unique Constraints (Prerequisites)

The migration adds FK references to composite keys on `products` and `ingredients`. These constraints **must be created first** (lines 3-7).

| Check | SQL | Must Return |
|-------|-----|-------------|
| `products(id, restaurant_id)` unique | `SELECT 1 FROM pg_constraint WHERE conname = 'products_id_restaurant_unique';` | 1 row (after migration) or 0 (before) |
| `ingredients(id, restaurant_id)` unique | `SELECT 1 FROM pg_constraint WHERE conname = 'ingredients_id_restaurant_unique';` | 1 row (after migration) or 0 (before) |

**Pre-migration conflict detection:**
```sql
-- Duplicate (id, restaurant_id) in products would block constraint creation
SELECT id, restaurant_id, COUNT(*)
FROM products
GROUP BY id, restaurant_id
HAVING COUNT(*) > 1;

-- Duplicate (id, restaurant_id) in ingredients would block constraint creation
SELECT id, restaurant_id, COUNT(*)
FROM ingredients
GROUP BY id, restaurant_id
HAVING COUNT(*) > 1;
```
**Must return 0 rows.** If duplicates exist, resolve before migration.

---

## 3. Required Tables & Columns (Referenced by FK)

| Table | Required Columns | Check SQL |
|-------|------------------|-----------|
| `restaurants` | `id` (UUID, PK) | `SELECT 1 FROM information_schema.columns WHERE table_name='restaurants' AND column_name='id' AND data_type='uuid';` |
| `staff` | `id` (UUID, PK) | `SELECT 1 FROM information_schema.columns WHERE table_name='staff' AND column_name='id' AND data_type='uuid';` |
| `products` | `id`, `restaurant_id` | `SELECT 1 FROM information_schema.columns WHERE table_name='products' AND column_name IN ('id','restaurant_id');` |
| `ingredients` | `id`, `restaurant_id` | `SELECT 1 FROM information_schema.columns WHERE table_name='ingredients' AND column_name IN ('id','restaurant_id');` |
| `sales` | `id`, `restaurant_id`, `status`, `total`, `paid`, `date`, `source`, `source_device_id`, `kiosk_order_code`, `fulfillment_status` | See below |
| `sale_lines` | `id`, `sale_id`, `product_id`, `modifier_snapshot` | See below |

**Sales table columns check:**
```sql
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_name = 'sales'
  AND column_name IN ('source','source_device_id','kiosk_order_code','fulfillment_status','fulfillment_updated_at','fulfilled_by');
```
All must exist (migration adds them at lines 141-160).

**Sale_lines modifier_snapshot check:**
```sql
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_name = 'sale_lines' AND column_name = 'modifier_snapshot';
```
Must be `jsonb` with default `'[]'::jsonb`.

---

## 4. Foreign Key Compatibility

| FK Target | Referencing Table | Columns | Check |
|-----------|-------------------|---------|-------|
| `restaurants(id)` | `kiosk_settings`, `kiosk_devices`, `kiosk_pairing_codes`, `kiosk_menu_categories` | `restaurant_id` | `ON DELETE CASCADE` |
| `staff(id)` | `kiosk_settings.updated_by`, `kiosk_pairing_codes.created_by` | `updated_by`, `created_by` | `ON DELETE SET NULL` / `RESTRICT` |
| `products(id, restaurant_id)` | `kiosk_menu_items`, `kiosk_modifier_groups` | `product_id, restaurant_id` | `ON DELETE CASCADE` |
| `ingredients(id, restaurant_id)` | `kiosk_modifier_option_ingredients` | `ingredient_id, restaurant_id` | `ON DELETE RESTRICT` |
| `kiosk_devices(id, restaurant_id)` | `kiosk_pairing_codes.device_id`, `sales.source_device_id`, `kiosk_order_requests.device_id` | `device_id, restaurant_id` | `CASCADE` / `RESTRICT` |
| `sales(id, restaurant_id)` | `kiosk_order_requests.sale_id` | `sale_id, restaurant_id` | `ON DELETE CASCADE` |

**Verify no orphaned references before migration:**
```sql
-- Products referenced by kiosk_menu_items that don't exist
SELECT kmi.* FROM kiosk_menu_items kmi
LEFT JOIN products p ON p.id = kmi.product_id AND p.restaurant_id = kmi.restaurant_id
WHERE p.id IS NULL;

-- Ingredients referenced by kiosk_modifier_option_ingredients that don't exist
SELECT kmoi.* FROM kiosk_modifier_option_ingredients kmoi
LEFT JOIN ingredients i ON i.id = kmoi.ingredient_id AND i.restaurant_id = kmoi.restaurant_id
WHERE i.id IS NULL;
```

---

## 5. Duplicate Records Preventing Unique Constraints

| Constraint | Table | Check SQL |
|------------|-------|-----------|
| `kiosk_devices.credential_hash` UNIQUE | `kiosk_devices` | `SELECT credential_hash, COUNT(*) FROM kiosk_devices GROUP BY credential_hash HAVING COUNT(*) > 1;` |
| `kiosk_pairing_codes.code_hash` UNIQUE | `kiosk_pairing_codes` | `SELECT code_hash, COUNT(*) FROM kiosk_pairing_codes GROUP BY code_hash HAVING COUNT(*) > 1;` |
| `kiosk_menu_items(restaurant_id, product_id)` UNIQUE | `kiosk_menu_items` | `SELECT restaurant_id, product_id, COUNT(*) FROM kiosk_menu_items GROUP BY restaurant_id, product_id HAVING COUNT(*) > 1;` |
| `kiosk_order_requests(restaurant_id, device_id, idempotency_key)` UNIQUE | `kiosk_order_requests` | `SELECT restaurant_id, device_id, idempotency_key, COUNT(*) FROM kiosk_order_requests GROUP BY 1,2,3 HAVING COUNT(*) > 1;` |
| `kiosk_order_requests(sale_id)` UNIQUE | `kiosk_order_requests` | `SELECT sale_id, COUNT(*) FROM kiosk_order_requests GROUP BY sale_id HAVING COUNT(*) > 1;` |
| `sales(restaurant_id, kiosk_order_code)` UNIQUE (partial) | `sales` | `SELECT restaurant_id, kiosk_order_code, COUNT(*) FROM sales WHERE kiosk_order_code IS NOT NULL GROUP BY 1,2 HAVING COUNT(*) > 1;` |

All must return 0 rows.

---

## 6. CHECK Constraint Validation

| Constraint | Table | Pre-migration Check |
|------------|-------|---------------------|
| `payment_mode IN ('pay_at_counter')` | `kiosk_settings` | N/A (new table) |
| `idle_timeout_seconds BETWEEN 30 AND 900` | `kiosk_settings` | N/A |
| `status IN ('active','disabled','revoked')` | `kiosk_devices` | N/A |
| `credential_version > 0` | `kiosk_devices` | N/A |
| `expires_at > created_at` | `kiosk_pairing_codes` | N/A |
| `attempts > 0` | `kiosk_pairing_attempts` | N/A |
| `category_key` length 1-80 | `kiosk_menu_categories` | N/A |
| `display_name` length 1-120 | `kiosk_menu_categories` | N/A |
| `min_select >= 0` | `kiosk_modifier_groups` | N/A |
| `max_select >= min_select AND max_select <= 20` | `kiosk_modifier_groups` | N/A |
| `name` length 1-120 | `kiosk_modifier_groups`, `kiosk_modifier_options` | N/A |
| `quantity_delta <> 0` | `kiosk_modifier_option_ingredients` | N/A |
| `source IN ('dashboard','kiosk')` | `sales` | `SELECT source, COUNT(*) FROM sales GROUP BY source;` — must only contain `dashboard` or `kiosk` |
| `fulfillment_status IN ('not_applicable','queued','ready','completed')` | `sales` | `SELECT fulfillment_status, COUNT(*) FROM sales GROUP BY fulfillment_status;` |
| `sales_kiosk_source_fields_check` | `sales` | Verify existing rows satisfy: dashboard rows have NULL device/code and `not_applicable`; kiosk rows have device/code and non-`not_applicable` |

---

## 7. Migration Transaction & Rollback

- Migration wraps in `BEGIN;` ... `COMMIT;` — **atomic**.
- If any statement fails, **full rollback** occurs automatically.
- No partial state possible.
- **Rollback procedure:** None needed — transaction aborts on error.
- **Downtime:** Brief lock on `products`, `ingredients`, `sales`, `sale_lines` during `ALTER TABLE` and constraint creation. Schedule during low traffic.

---

## 8. Post-Migration Verification

```sql
-- 1. All tables created
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name LIKE 'kiosk_%'
ORDER BY table_name;

-- Expected: kiosk_devices, kiosk_menu_categories, kiosk_menu_items,
--           kiosk_modifier_groups, kiosk_modifier_options,
--           kiosk_modifier_option_ingredients, kiosk_order_requests,
--           kiosk_pairing_attempts, kiosk_pairing_codes, kiosk_settings

-- 2. Indexes created
SELECT indexname FROM pg_indexes
WHERE tablename LIKE 'kiosk_%'
ORDER BY tablename, indexname;

-- 3. FK constraints valid
SELECT conname, conrelid::regclass, confrelid::regclass
FROM pg_constraint
WHERE contype = 'f'
  AND conname LIKE 'kiosk%';

-- 4. Composite unique constraints on products/ingredients exist
SELECT conname FROM pg_constraint
WHERE conname IN ('products_id_restaurant_unique', 'ingredients_id_restaurant_unique');

-- 5. sales table has new columns
SELECT column_name FROM information_schema.columns
WHERE table_name = 'sales' AND column_name IN ('source','source_device_id','kiosk_order_code','fulfillment_status','fulfillment_updated_at','fulfilled_by');

-- 6. sale_lines has modifier_snapshot
SELECT column_name, data_type, column_default FROM information_schema.columns
WHERE table_name = 'sale_lines' AND column_name = 'modifier_snapshot';
```

---

## 9. Blocking Issues Summary

| Issue | Severity | Resolution |
|-------|----------|------------|
| Missing `uuid-ossp` extension | Blocker | Run `CREATE EXTENSION IF NOT EXISTS "uuid-ossp";` before migration |
| Duplicate `(id, restaurant_id)` in `products` or `ingredients` | Blocker | Deduplicate or fix data before migration |
| Orphaned FK references in new tables | Blocker | Clean or fix references before migration |
| Existing `sales` rows violate new CHECK constraints | Blocker | Update or delete violating rows before migration |
| Duplicate `credential_hash`, `code_hash`, or unique key combinations | Blocker | Deduplicate before migration |

---

**Do not proceed with migration until all checks pass.**
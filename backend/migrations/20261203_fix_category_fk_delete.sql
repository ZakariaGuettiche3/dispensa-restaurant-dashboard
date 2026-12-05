BEGIN;

-- Fix products_category_id_fkey to only set category_id to NULL on category delete
-- PostgreSQL 16 supports column-specific ON DELETE SET NULL

ALTER TABLE products
  DROP CONSTRAINT IF EXISTS products_category_id_fkey;

ALTER TABLE products
  ADD CONSTRAINT products_category_id_fkey
  FOREIGN KEY (category_id, restaurant_id)
  REFERENCES categories(id, restaurant_id)
  ON DELETE SET NULL (category_id);

COMMIT;
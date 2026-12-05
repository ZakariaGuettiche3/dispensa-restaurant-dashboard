BEGIN;

-- Add image_url column to categories (for uploaded image path)
ALTER TABLE categories
  ADD COLUMN image_url TEXT;

-- Remove color, icon, sort_order, active columns
ALTER TABLE categories
  DROP COLUMN IF EXISTS color,
  DROP COLUMN IF EXISTS icon,
  DROP COLUMN IF EXISTS sort_order,
  DROP COLUMN IF EXISTS active;

COMMIT;
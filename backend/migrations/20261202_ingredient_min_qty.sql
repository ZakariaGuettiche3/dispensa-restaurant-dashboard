-- Add the stock threshold used by ingredient creation and inventory views.
ALTER TABLE ingredients
  ADD COLUMN IF NOT EXISTS min_qty NUMERIC;

ALTER TABLE ingredients
  ALTER COLUMN min_qty SET DEFAULT 0;

UPDATE ingredients
SET min_qty = 0
WHERE min_qty IS NULL;

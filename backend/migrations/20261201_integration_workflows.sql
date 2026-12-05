-- Additive integration fields for product-based sales and operational workflows.
-- Do not apply to a configured or live database without review and approval.

ALTER TABLE ingredients
  ADD COLUMN IF NOT EXISTS min_qty NUMERIC;

ALTER TABLE sale_lines
  ADD COLUMN IF NOT EXISTS product_id UUID REFERENCES products(id),
  ADD COLUMN IF NOT EXISTS product_name TEXT,
  ADD COLUMN IF NOT EXISTS unit_price NUMERIC,
  ADD COLUMN IF NOT EXISTS line_total NUMERIC,
  ADD COLUMN IF NOT EXISTS cost_total NUMERIC,
  ADD COLUMN IF NOT EXISTS recipe_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE sales
  ADD COLUMN IF NOT EXISTS settled_at DATE,
  ADD COLUMN IF NOT EXISTS cost_total NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_total NUMERIC NOT NULL DEFAULT 0;

ALTER TABLE stock_moves
  DROP CONSTRAINT IF EXISTS stock_moves_type_check;

ALTER TABLE stock_moves
  ADD CONSTRAINT stock_moves_type_check
  CHECK (type IN ('opening', 'delivery', 'count', 'waste', 'sale', 'correction'));

ALTER TABLE adjustments
  ADD COLUMN IF NOT EXISTS actor_id UUID REFERENCES staff(id);

ALTER TABLE requests
  ADD COLUMN IF NOT EXISTS decided_by UUID REFERENCES staff(id),
  ADD COLUMN IF NOT EXISTS decided_at TIMESTAMPTZ;

ALTER TABLE requests
  DROP CONSTRAINT IF EXISTS requests_kind_check,
  DROP CONSTRAINT IF EXISTS requests_status_check;

ALTER TABLE requests
  ADD CONSTRAINT requests_kind_check
    CHECK (kind IN ('count', 'price', 'purchase', 'correction', 'discount', 'refund', 'cancel')),
  ADD CONSTRAINT requests_status_check
    CHECK (status IN ('pending', 'approved', 'rejected', 'applied'));

ALTER TABLE purchase_orders
  DROP CONSTRAINT IF EXISTS purchase_orders_status_check;

ALTER TABLE purchase_orders
  ADD CONSTRAINT purchase_orders_status_check
  CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'partial', 'received'));

ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT CHECK (status IN ('draft', 'paid', 'unpaid')),
  ADD COLUMN IF NOT EXISTS due_date DATE,
  ADD COLUMN IF NOT EXISTS paid_date DATE,
  ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE expense_rules
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS category TEXT CHECK (category IN (
    'electricity', 'water', 'rent', 'telecom', 'maintenance', 'equipment',
    'wages', 'services', 'other'
  )),
  ADD COLUMN IF NOT EXISTS frequency TEXT CHECK (frequency IN ('weekly', 'monthly', 'yearly')),
  ADD COLUMN IF NOT EXISTS mode TEXT CHECK (mode IN ('automatic', 'review')),
  ADD COLUMN IF NOT EXISTS next_run DATE,
  ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_sale_lines_product ON sale_lines(product_id);

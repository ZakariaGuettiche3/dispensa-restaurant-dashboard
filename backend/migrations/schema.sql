-- Dispensa Restaurant Management System — PostgreSQL Schema
-- Mirrors the frontend domain buckets for a clean migration path

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- Core
-- ============================================================

-- Restaurants (from 'config' bucket)
CREATE TABLE restaurants (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  city TEXT,
  timezone TEXT DEFAULT 'Europe/Rome',
  default_lang TEXT DEFAULT 'en',
  tolerance INTEGER DEFAULT 500,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Staff / Users (from 'staff' bucket)
CREATE TABLE staff (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','manager','cashier','stock')),
  status TEXT DEFAULT 'active' CHECK (status IN ('active','inactive')),
  access JSONB DEFAULT '[]',
  lang TEXT DEFAULT 'en',
  theme TEXT DEFAULT 'olive',
  mode TEXT DEFAULT 'light',
  position TEXT,
  address TEXT,
  phone TEXT,
  start_date DATE,
  end_date DATE,
  version INTEGER DEFAULT 1,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Refresh tokens (JWT rotation)
CREATE TABLE refresh_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  staff_id UUID REFERENCES staff(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

-- ============================================================
-- Catalog
-- ============================================================

-- Suppliers (from 'suppliers' bucket)
CREATE TABLE suppliers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  contact TEXT,
  email TEXT,
  phone TEXT,
  active INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ingredients (from 'ingredients' bucket)
CREATE TABLE ingredients (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT,
  category TEXT,
  unit TEXT CHECK (unit IN ('kg','l','pc','bt')),
  qty NUMERIC DEFAULT 0,
  avg_cost NUMERIC DEFAULT 0,
  min_qty NUMERIC DEFAULT 0,
  tolerance NUMERIC DEFAULT 500,
  active INTEGER DEFAULT 1,
  last_count NUMERIC,
  count_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Products / Menu items (from 'products' bucket)
CREATE TABLE products (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT,
  category TEXT,
  price NUMERIC DEFAULT 0,
  edit_price NUMERIC DEFAULT 0,
  active INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Recipes: product -> ingredients junction (from 'recipe' bucket)
CREATE TABLE recipes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id UUID REFERENCES products(id) ON DELETE CASCADE,
  ingredient_id UUID REFERENCES ingredients(id) ON DELETE CASCADE,
  quantity NUMERIC NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(product_id, ingredient_id)
);

-- Ingredient usage in recipes (from 'use' bucket)
CREATE TABLE ingredient_usage (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  recipe_id UUID REFERENCES recipes(id) ON DELETE CASCADE,
  ingredient_id UUID REFERENCES ingredients(id) ON DELETE CASCADE,
  quantity NUMERIC NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Quotes: supplier ingredient pricing (from 'quotes' bucket)
CREATE TABLE quotes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  supplier_id UUID REFERENCES suppliers(id) ON DELETE CASCADE,
  ingredient_id UUID REFERENCES ingredients(id) ON DELETE CASCADE,
  price NUMERIC NOT NULL,
  date DATE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Purchasing
-- ============================================================

-- Purchase Orders (from 'orders' bucket)
CREATE TABLE purchase_orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  supplier_id UUID REFERENCES suppliers(id) ON DELETE CASCADE,
  ingredient_id UUID REFERENCES ingredients(id) ON DELETE CASCADE,
  qty NUMERIC NOT NULL,
  price NUMERIC NOT NULL,
  received NUMERIC DEFAULT 0,
  status TEXT DEFAULT 'draft' CHECK (status IN ('draft','pending','partial','received')),
  date DATE NOT NULL,
  expected DATE,
  actor_id UUID REFERENCES staff(id),
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Receipts: goods received against POs (from 'receipts' bucket)
CREATE TABLE receipts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  order_id UUID REFERENCES purchase_orders(id) ON DELETE CASCADE,
  supplier_id UUID REFERENCES suppliers(id),
  ingredient_id UUID REFERENCES ingredients(id),
  qty NUMERIC NOT NULL,
  price NUMERIC NOT NULL,
  ref TEXT,
  date DATE NOT NULL,
  actor_id UUID REFERENCES staff(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Stock
-- ============================================================

-- Stock Movements (from 'moves' bucket)
CREATE TABLE stock_moves (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  ingredient_id UUID REFERENCES ingredients(id) ON DELETE CASCADE,
  qty NUMERIC NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('opening','delivery','count','waste')),
  ref_id UUID,
  actor_id UUID REFERENCES staff(id),
  date DATE NOT NULL,
  note TEXT,
  price NUMERIC,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Cashier / Sales
-- ============================================================

-- Sales / Bills (from 'sales' bucket)
CREATE TABLE sales (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  staff_id UUID REFERENCES staff(id),
  status TEXT DEFAULT 'draft' CHECK (status IN ('draft','confirmed')),
  total NUMERIC DEFAULT 0,
  paid NUMERIC DEFAULT 0,
  date DATE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Sale Lines (from 'saleLines' bucket)
CREATE TABLE sale_lines (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sale_id UUID REFERENCES sales(id) ON DELETE CASCADE,
  ingredient_id UUID REFERENCES ingredients(id),
  qty NUMERIC NOT NULL,
  unit NUMERIC NOT NULL,
  qty_reversed NUMERIC DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Payments: cash/card against sales (from 'payments' bucket)
CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sale_id UUID REFERENCES sales(id) ON DELETE CASCADE,
  cash NUMERIC DEFAULT 0,
  card NUMERIC DEFAULT 0,
  date DATE NOT NULL,
  actor_id UUID REFERENCES staff(id),
  ref TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Adjustments: refunds/discounts/cancels (from 'adjust' bucket)
CREATE TABLE adjustments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  sale_id UUID REFERENCES sales(id),
  line_id UUID REFERENCES sale_lines(id),
  kind TEXT CHECK (kind IN ('discount','refund','cancel')),
  amount NUMERIC NOT NULL,
  impact NUMERIC NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Expenses
-- ============================================================

-- Expenses (from 'expenses' bucket)
CREATE TABLE expenses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  category TEXT CHECK (category IN ('electricity','water','rent','telecom','maintenance','equipment','wages','services','other')),
  amount NUMERIC NOT NULL,
  date DATE NOT NULL,
  actor_id UUID REFERENCES staff(id),
  note TEXT,
  file_id UUID,
  remove_file INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Expense Rules (from 'rules' bucket)
CREATE TABLE expense_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Files / Attachments (from 'files' bucket)
CREATE TABLE files (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  path TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Approvals & Audit
-- ============================================================

-- Requests: approval workflow (from 'requests' bucket)
CREATE TABLE requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('count','price','purchase','correction')),
  ref UUID,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  impact NUMERIC DEFAULT 0,
  details JSONB DEFAULT '{}',
  actor_id UUID REFERENCES staff(id),
  date DATE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Audit Events (from 'events' bucket)
CREATE TABLE audit_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  staff_id UUID REFERENCES staff(id),
  action TEXT NOT NULL,
  ref UUID,
  at TIMESTAMPTZ NOT NULL,
  before JSONB,
  after JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX idx_staff_restaurant ON staff(restaurant_id);
CREATE INDEX idx_staff_email ON staff(email);
CREATE INDEX idx_refresh_tokens_staff ON refresh_tokens(staff_id);
CREATE INDEX idx_refresh_tokens_token ON refresh_tokens(token_hash);
CREATE INDEX idx_ingredients_restaurant ON ingredients(restaurant_id);
CREATE INDEX idx_products_restaurant ON products(restaurant_id);
CREATE INDEX idx_recipes_product ON recipes(product_id);
CREATE INDEX idx_usage_recipe ON ingredient_usage(recipe_id);
CREATE INDEX idx_supplier_quotes ON quotes(supplier_id, ingredient_id);
CREATE INDEX idx_purchase_orders_restaurant ON purchase_orders(restaurant_id, status);
CREATE INDEX idx_receipts_order ON receipts(order_id);
CREATE INDEX idx_stock_moves_ingredient ON stock_moves(ingredient_id);
CREATE INDEX idx_stock_moves_date ON stock_moves(date);
CREATE INDEX idx_sales_restaurant ON sales(restaurant_id, date);
CREATE INDEX idx_sale_lines_sale ON sale_lines(sale_id);
CREATE INDEX idx_payments_sale ON payments(sale_id);
CREATE INDEX idx_expenses_restaurant ON expenses(restaurant_id, date);
CREATE INDEX idx_requests_status ON requests(status, kind);
CREATE INDEX idx_audit_restaurant ON audit_events(restaurant_id, created_at);

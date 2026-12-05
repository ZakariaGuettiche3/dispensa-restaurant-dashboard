BEGIN;

ALTER TABLE products
  ADD CONSTRAINT products_id_restaurant_unique UNIQUE (id, restaurant_id);

ALTER TABLE ingredients
  ADD CONSTRAINT ingredients_id_restaurant_unique UNIQUE (id, restaurant_id);

CREATE TABLE kiosk_settings (
  restaurant_id UUID PRIMARY KEY REFERENCES restaurants(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  payment_mode TEXT NOT NULL DEFAULT 'pay_at_counter'
    CHECK (payment_mode IN ('pay_at_counter')),
  idle_timeout_seconds INTEGER NOT NULL DEFAULT 120
    CHECK (idle_timeout_seconds BETWEEN 30 AND 900),
  pickup_instructions TEXT NOT NULL DEFAULT 'Pay at the counter and collect your order when it is ready.',
  welcome_message TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES staff(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE kiosk_devices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  credential_hash TEXT NOT NULL UNIQUE,
  credential_version INTEGER NOT NULL DEFAULT 1 CHECK (credential_version > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled', 'revoked')),
  paired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (id, restaurant_id)
);

CREATE INDEX idx_kiosk_devices_restaurant_status
  ON kiosk_devices(restaurant_id, status, created_at DESC);

CREATE TABLE kiosk_pairing_codes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL UNIQUE,
  created_by UUID NOT NULL REFERENCES staff(id),
  device_id UUID,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (device_id, restaurant_id)
    REFERENCES kiosk_devices(id, restaurant_id) ON DELETE CASCADE,
  CHECK (expires_at > created_at)
);

CREATE INDEX idx_kiosk_pairing_codes_expiry
  ON kiosk_pairing_codes(restaurant_id, expires_at)
  WHERE consumed_at IS NULL;

CREATE TABLE kiosk_pairing_attempts (
  ip_hash TEXT PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts > 0)
);

CREATE TABLE kiosk_menu_categories (
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  category_key TEXT NOT NULL CHECK (length(trim(category_key)) BETWEEN 1 AND 80),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 120),
  visible BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (restaurant_id, category_key)
);

CREATE TABLE kiosk_menu_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID NOT NULL,
  product_id UUID NOT NULL,
  visible BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (restaurant_id, product_id),
  UNIQUE (id, restaurant_id),
  FOREIGN KEY (product_id, restaurant_id)
    REFERENCES products(id, restaurant_id) ON DELETE CASCADE
);

CREATE INDEX idx_kiosk_menu_items_visible_order
  ON kiosk_menu_items(restaurant_id, visible, sort_order);

CREATE TABLE kiosk_modifier_groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID NOT NULL,
  product_id UUID NOT NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  min_select INTEGER NOT NULL DEFAULT 0 CHECK (min_select >= 0),
  max_select INTEGER NOT NULL DEFAULT 1 CHECK (max_select >= min_select AND max_select <= 20),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (id, restaurant_id),
  FOREIGN KEY (product_id, restaurant_id)
    REFERENCES products(id, restaurant_id) ON DELETE CASCADE
);

CREATE INDEX idx_kiosk_modifier_groups_product
  ON kiosk_modifier_groups(restaurant_id, product_id, active, sort_order);

CREATE TABLE kiosk_modifier_options (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID NOT NULL,
  group_id UUID NOT NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  price_delta NUMERIC NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (id, restaurant_id),
  FOREIGN KEY (group_id, restaurant_id)
    REFERENCES kiosk_modifier_groups(id, restaurant_id) ON DELETE CASCADE
);

CREATE INDEX idx_kiosk_modifier_options_group
  ON kiosk_modifier_options(restaurant_id, group_id, active, sort_order);

CREATE TABLE kiosk_modifier_option_ingredients (
  restaurant_id UUID NOT NULL,
  option_id UUID NOT NULL,
  ingredient_id UUID NOT NULL,
  quantity_delta NUMERIC NOT NULL CHECK (quantity_delta <> 0),
  PRIMARY KEY (restaurant_id, option_id, ingredient_id),
  FOREIGN KEY (option_id, restaurant_id)
    REFERENCES kiosk_modifier_options(id, restaurant_id) ON DELETE CASCADE,
  FOREIGN KEY (ingredient_id, restaurant_id)
    REFERENCES ingredients(id, restaurant_id) ON DELETE RESTRICT
);

ALTER TABLE sales
  ADD COLUMN source TEXT NOT NULL DEFAULT 'dashboard'
    CHECK (source IN ('dashboard', 'kiosk')),
  ADD COLUMN source_device_id UUID,
  ADD COLUMN kiosk_order_code TEXT,
  ADD COLUMN fulfillment_status TEXT NOT NULL DEFAULT 'not_applicable'
    CHECK (fulfillment_status IN ('not_applicable', 'queued', 'ready', 'completed')),
  ADD COLUMN fulfillment_updated_at TIMESTAMPTZ,
  ADD COLUMN fulfilled_by UUID REFERENCES staff(id),
  ADD CONSTRAINT sales_id_restaurant_unique UNIQUE (id, restaurant_id),
  ADD CONSTRAINT sales_source_device_restaurant_fk
    FOREIGN KEY (source_device_id, restaurant_id)
    REFERENCES kiosk_devices(id, restaurant_id) ON DELETE RESTRICT,
  ADD CONSTRAINT sales_kiosk_source_fields_check CHECK (
    (source = 'dashboard' AND source_device_id IS NULL AND kiosk_order_code IS NULL
      AND fulfillment_status = 'not_applicable')
    OR
    (source = 'kiosk' AND source_device_id IS NOT NULL AND kiosk_order_code IS NOT NULL
      AND fulfillment_status <> 'not_applicable')
  );

CREATE UNIQUE INDEX idx_sales_kiosk_order_code
  ON sales(restaurant_id, kiosk_order_code)
  WHERE kiosk_order_code IS NOT NULL;

CREATE INDEX idx_sales_restaurant_source_date
  ON sales(restaurant_id, source, date DESC);

ALTER TABLE sale_lines
  ADD COLUMN modifier_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE kiosk_order_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID NOT NULL,
  device_id UUID NOT NULL,
  idempotency_key UUID NOT NULL,
  payload_hash TEXT NOT NULL,
  sale_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (restaurant_id, device_id, idempotency_key),
  UNIQUE (sale_id),
  FOREIGN KEY (device_id, restaurant_id)
    REFERENCES kiosk_devices(id, restaurant_id) ON DELETE RESTRICT,
  FOREIGN KEY (sale_id, restaurant_id)
    REFERENCES sales(id, restaurant_id) ON DELETE CASCADE
);

CREATE INDEX idx_kiosk_order_requests_created
  ON kiosk_order_requests(restaurant_id, created_at DESC);

COMMIT;

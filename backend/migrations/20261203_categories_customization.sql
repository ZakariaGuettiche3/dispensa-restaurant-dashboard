BEGIN;

-- ============================================================
-- Business Types (for onboarding templates)
-- ============================================================
CREATE TABLE business_types (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO business_types (id, name, description, icon, sort_order) VALUES
  ('restaurant', 'Restaurant', 'Full-service dining with starters, mains, desserts', 'CookingPot', 1),
  ('fast_food', 'Fast Food', 'Quick service with combos and sides', 'Truck', 2),
  ('coffee_shop', 'Coffee Shop', 'Coffee, tea, pastries, light food', 'Coffee', 3),
  ('cafe', 'Café', 'Light meals, drinks, brunch', 'CupSoda', 4),
  ('bakery', 'Bakery', 'Bread, pastries, cakes, cookies', 'Bread', 5),
  ('ice_cream_shop', 'Ice Cream Shop', 'Ice cream, gelato, cones, toppings', 'IceCream', 6),
  ('juice_bar', 'Juice Bar', 'Fresh juices, smoothies, healthy drinks', 'Droplets', 7),
  ('drinks_shop', 'Drinks Shop', 'Beverages, water, soft drinks, energy', 'Beer', 8),
  ('pizzeria', 'Pizzeria', 'Pizza, pasta, Italian specialties', 'Pizza', 9),
  ('dessert_shop', 'Dessert Shop', 'Desserts, sweets, cakes, pastries', 'Cake', 10),
  ('grocery', 'Grocery / Convenience Store', 'Packaged goods, snacks, essentials', 'ShoppingBasket', 11),
  ('other', 'Other', 'Custom business type', 'Store', 99)
ON CONFLICT (id) DO NOTHING;

-- Add business_type to restaurants
ALTER TABLE restaurants
  ADD COLUMN business_type TEXT REFERENCES business_types(id);

-- Suggested category templates per business type
CREATE TABLE business_type_category_templates (
  business_type_id TEXT NOT NULL REFERENCES business_types(id) ON DELETE CASCADE,
  category_name TEXT NOT NULL CHECK (length(trim(category_name)) BETWEEN 1 AND 80),
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (business_type_id, category_name)
);

INSERT INTO business_type_category_templates (business_type_id, category_name, sort_order) VALUES
  ('restaurant', 'Starters', 10),
  ('restaurant', 'Main Courses', 20),
  ('restaurant', 'Pizza', 30),
  ('restaurant', 'Pasta', 40),
  ('restaurant', 'Desserts', 50),
  ('restaurant', 'Drinks', 60),
  ('fast_food', 'Burgers', 10),
  ('fast_food', 'Chicken', 20),
  ('fast_food', 'Sides', 30),
  ('fast_food', 'Drinks', 40),
  ('fast_food', 'Desserts', 50),
  ('fast_food', 'Combos', 60),
  ('coffee_shop', 'Coffee', 10),
  ('coffee_shop', 'Tea', 20),
  ('coffee_shop', 'Cold Drinks', 30),
  ('coffee_shop', 'Pastries', 40),
  ('coffee_shop', 'Sandwiches', 50),
  ('cafe', 'Breakfast', 10),
  ('cafe', 'Brunch', 20),
  ('cafe', 'Light Meals', 30),
  ('cafe', 'Coffee & Tea', 40),
  ('cafe', 'Cold Drinks', 50),
  ('cafe', 'Desserts', 60),
  ('bakery', 'Bread', 10),
  ('bakery', 'Croissants', 20),
  ('bakery', 'Cakes', 30),
  ('bakery', 'Pastries', 40),
  ('bakery', 'Cookies', 50),
  ('ice_cream_shop', 'Ice Cream', 10),
  ('ice_cream_shop', 'Gelato', 20),
  ('ice_cream_shop', 'Cones', 30),
  ('ice_cream_shop', 'Toppings', 40),
  ('ice_cream_shop', 'Milkshakes', 50),
  ('juice_bar', 'Juices', 10),
  ('juice_bar', 'Smoothies', 20),
  ('juice_bar', 'Shots', 30),
  ('juice_bar', 'Bowls', 40),
  ('juice_bar', 'Snacks', 50),
  ('drinks_shop', 'Water', 10),
  ('drinks_shop', 'Soft Drinks', 20),
  ('drinks_shop', 'Energy Drinks', 30),
  ('drinks_shop', 'Beer & Cider', 40),
  ('drinks_shop', 'Wine', 50),
  ('drinks_shop', 'Cocktails', 60),
  ('pizzeria', 'Pizza', 10),
  ('pizzeria', 'Pasta', 20),
  ('pizzeria', 'Starters', 30),
  ('pizzeria', 'Salads', 40),
  ('pizzeria', 'Desserts', 50),
  ('pizzeria', 'Drinks', 60),
  ('dessert_shop', 'Cakes', 10),
  ('dessert_shop', 'Pastries', 20),
  ('dessert_shop', 'Ice Cream', 30),
  ('dessert_shop', 'Chocolates', 40),
  ('dessert_shop', 'Drinks', 50),
  ('grocery', 'Snacks', 10),
  ('grocery', 'Beverages', 20),
  ('grocery', 'Pantry', 30),
  ('grocery', 'Fresh', 40),
  ('grocery', 'Frozen', 50),
  ('grocery', 'Household', 60),
  ('other', 'Category 1', 10),
  ('other', 'Category 2', 20),
  ('other', 'Category 3', 30)
ON CONFLICT DO NOTHING;

-- ============================================================
-- Categories (tenant-specific, flexible)
-- ============================================================
CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 80),
  description TEXT,
  color TEXT CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  icon TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (id, restaurant_id)
);

CREATE UNIQUE INDEX categories_restaurant_name_lower_unique ON categories(restaurant_id, lower(name));
CREATE INDEX idx_categories_restaurant_active ON categories(restaurant_id, active, sort_order);

-- ============================================================
-- Reusable Modifier Groups (product_id nullable for reusable groups)
-- ============================================================
-- We'll alter kiosk_modifier_groups to make product_id nullable and add a name uniqueness constraint per restaurant
-- First, drop the existing FK and unique constraint
ALTER TABLE kiosk_modifier_groups DROP CONSTRAINT IF EXISTS kiosk_modifier_groups_product_id_fkey;
-- The FK was defined inline in CREATE TABLE, so we need to handle it differently
-- The existing table has FOREIGN KEY (product_id, restaurant_id) REFERENCES products(id, restaurant_id) ON DELETE CASCADE
-- We need to drop and recreate this constraint to allow NULL product_id

-- We'll create a new table for reusable modifier groups and keep kiosk_modifier_groups for product-specific
-- Actually, let's just make product_id nullable in kiosk_modifier_groups
-- Since the FK was defined inline, we need to drop the table and recreate it (or use ALTER TABLE)

-- Better approach: Create a new reusable_modifier_groups table
CREATE TABLE reusable_modifier_groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  description TEXT,
  min_select INTEGER NOT NULL DEFAULT 0 CHECK (min_select >= 0),
  max_select INTEGER NOT NULL DEFAULT 1 CHECK (max_select >= min_select AND max_select <= 20),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX reusable_modifier_groups_restaurant_name_lower_unique ON reusable_modifier_groups(restaurant_id, lower(name));
CREATE INDEX idx_reusable_modifier_groups_restaurant ON reusable_modifier_groups(restaurant_id, active, sort_order);

-- Reusable modifier options
CREATE TABLE reusable_modifier_options (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  group_id UUID NOT NULL REFERENCES reusable_modifier_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  price_delta NUMERIC NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX reusable_modifier_options_group_name_lower_unique ON reusable_modifier_options(group_id, lower(name));
CREATE INDEX idx_reusable_modifier_options_group ON reusable_modifier_options(restaurant_id, group_id, active, sort_order);

-- Reusable modifier option ingredients
CREATE TABLE reusable_modifier_option_ingredients (
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  option_id UUID NOT NULL REFERENCES reusable_modifier_options(id) ON DELETE CASCADE,
  ingredient_id UUID NOT NULL REFERENCES ingredients(id) ON DELETE RESTRICT,
  quantity_delta NUMERIC NOT NULL CHECK (quantity_delta <> 0),
  PRIMARY KEY (restaurant_id, option_id, ingredient_id)
);

-- Link products to reusable modifier groups
CREATE TABLE product_modifier_groups (
  product_id UUID NOT NULL,
  restaurant_id UUID NOT NULL,
  group_id UUID NOT NULL REFERENCES reusable_modifier_groups(id) ON DELETE CASCADE,
  -- Override settings for this specific product
  min_select_override INTEGER CHECK (min_select_override >= 0),
  max_select_override INTEGER CHECK (max_select_override >= min_select_override AND max_select_override <= 20),
  active_override BOOLEAN,
  sort_order_override INTEGER,
  PRIMARY KEY (product_id, restaurant_id, group_id),
  FOREIGN KEY (product_id, restaurant_id) REFERENCES products(id, restaurant_id) ON DELETE CASCADE
);

CREATE INDEX idx_product_modifier_groups_product ON product_modifier_groups(restaurant_id, product_id);

-- ============================================================
-- Migrate existing product.category text values to categories table
-- ============================================================
-- Backfill categories from existing product.category values
INSERT INTO categories (restaurant_id, name, display_name, sort_order, active, created_at, updated_at)
SELECT DISTINCT ON (p.restaurant_id, lower(p.category))
  p.restaurant_id,
  p.category,
  p.category,
  0,
  TRUE,
  NOW(),
  NOW()
FROM products p
WHERE p.category IS NOT NULL AND p.category <> ''
ON CONFLICT (restaurant_id, lower(name)) DO NOTHING;

-- Add category_id to products (nullable for backward compatibility during transition)
ALTER TABLE products ADD COLUMN category_id UUID;

-- Update products with matching category_id
UPDATE products p
SET category_id = c.id
FROM categories c
WHERE p.restaurant_id = c.restaurant_id
  AND lower(p.category) = lower(c.name);

-- Add FK constraint (after backfill)
ALTER TABLE products
  ADD CONSTRAINT products_category_id_fkey
  FOREIGN KEY (category_id, restaurant_id)
  REFERENCES categories(id, restaurant_id) ON DELETE SET NULL;

-- Add index for category lookups
CREATE INDEX idx_products_category ON products(restaurant_id, category_id);

-- ============================================================
-- Migrate existing kiosk_menu_categories to categories table
-- ============================================================
INSERT INTO categories (restaurant_id, name, display_name, sort_order, active, created_at, updated_at)
SELECT
  kmc.restaurant_id,
  kmc.category_key,
  kmc.display_name,
  kmc.sort_order,
  kmc.visible,
  NOW(),
  NOW()
FROM kiosk_menu_categories kmc
WHERE NOT EXISTS (
  SELECT 1 FROM categories c
  WHERE c.restaurant_id = kmc.restaurant_id AND lower(c.name) = lower(kmc.category_key)
)
ON CONFLICT (restaurant_id, lower(name)) DO NOTHING;

-- ============================================================
-- Update kiosk_menu_items to also reference categories (optional, for future)
-- ============================================================
-- The kiosk_menu_categories table will remain for backward compatibility
-- but we'll deprecate it in favor of the categories table

COMMIT;
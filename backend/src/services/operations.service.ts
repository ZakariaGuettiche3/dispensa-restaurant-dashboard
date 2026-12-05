import { createHash, randomBytes } from 'node:crypto';
import { PoolClient } from 'pg';
import { pool } from '../config/db.js';
import { AppError } from '../middleware/error.js';

async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function audit(
  client: PoolClient,
  restaurantId: string,
  staffId: string | null,
  action: string,
  ref: string | null,
  before: unknown,
  after: unknown,
) {
  await client.query(
    `INSERT INTO audit_events (restaurant_id, staff_id, action, ref, at, before, after)
     VALUES ($1, $2, $3, $4, NOW(), $5, $6)`,
    [restaurantId, staffId, action, ref, before, after]
  );
}

const money = (value: unknown) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) throw new AppError('Invalid monetary value', 400);
  return Math.round(parsed * 100) / 100;
};

const quantity = (value: unknown, allowZero = false) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || (allowZero ? parsed < 0 : parsed <= 0)) {
    throw new AppError('Invalid quantity', 400);
  }
  return Math.round(parsed * 1_000_000) / 1_000_000;
};

type SaleLineInput = { product_id: string; qty: number };

async function confirmSale(
  client: PoolClient,
  restaurantId: string,
  staffId: string | null,
  saleId: string,
  date: string,
) {
  const saleResult = await client.query(
    'SELECT * FROM sales WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
    [saleId, restaurantId]
  );
  const sale = saleResult.rows[0];
  if (!sale) throw new AppError('Sale not found', 404);
  if (sale.status !== 'draft') throw new AppError('Only draft sales can be confirmed', 409);

  const linesResult = await client.query(
    `SELECT sl.id, sl.product_id, sl.qty, sl.modifier_snapshot, p.name, p.price
     FROM sale_lines sl
     JOIN products p ON p.id = sl.product_id
     WHERE sl.sale_id = $1 AND p.restaurant_id = $2
     ORDER BY sl.id FOR UPDATE OF sl, p`,
    [saleId, restaurantId]
  );
  if (!linesResult.rowCount) throw new AppError('A sale must contain product lines', 400);

  const recipeResult = await client.query(
    `SELECT sl.id AS line_id, sl.qty AS sale_qty, r.ingredient_id,
            r.quantity AS recipe_qty, i.name AS ingredient_name,
            i.avg_cost, i.qty AS stock_qty
     FROM sale_lines sl
     JOIN products p ON p.id = sl.product_id AND p.restaurant_id = $2
     JOIN recipes r ON r.product_id = p.id
     JOIN ingredients i ON i.id = r.ingredient_id AND i.restaurant_id = $2
     WHERE sl.sale_id = $1
     ORDER BY r.ingredient_id, sl.id`,
    [saleId, restaurantId]
  );
  if (!recipeResult.rowCount) throw new AppError('Every sold product must have a recipe', 409);

  const recipeByLine = new Map<string, Map<string, {
    name: string;
    quantity: number;
    unitCost: number;
  }>>();
  for (const row of recipeResult.rows) {
    const components = recipeByLine.get(row.line_id) || new Map();
    const current = components.get(row.ingredient_id);
    components.set(row.ingredient_id, {
      name: row.ingredient_name,
      quantity: (current?.quantity || 0) + Number(row.recipe_qty),
      unitCost: Number(row.avg_cost),
    });
    recipeByLine.set(row.line_id, components);
  }
  if ([...recipeByLine.values()].some((components) => components.size === 0)
    || linesResult.rows.some((line) => !recipeByLine.has(line.id))) {
    throw new AppError('Every sold product must have a recipe', 409);
  }

  const required = new Map<string, number>();
  const snapshots = new Map<string, Array<Record<string, unknown>>>();
  const lineCosts = new Map<string, number>();
  const linePrices = new Map<string, number>();
  for (const line of linesResult.rows) {
    const components = recipeByLine.get(line.id)!;
    const modifiers = Array.isArray(line.modifier_snapshot) ? line.modifier_snapshot : [];
    for (const modifier of modifiers) {
      for (const effect of Array.isArray(modifier.ingredients) ? modifier.ingredients : []) {
        const current = components.get(effect.ingredient_id);
        components.set(effect.ingredient_id, {
          name: effect.name || current?.name || 'Ingredient',
          quantity: (current?.quantity || 0) + Number(effect.quantity_delta || 0),
          unitCost: current?.unitCost || Number(effect.unit_cost || 0),
        });
      }
    }

    const lineSnapshot: Array<Record<string, unknown>> = [];
    for (const [ingredientId, component] of components) {
      if (!Number.isFinite(component.quantity) || component.quantity < 0) {
        throw new AppError('Selected modifiers produce an invalid recipe quantity', 409);
      }
      const used = quantity(component.quantity * Number(line.qty), true);
      required.set(ingredientId, quantity((required.get(ingredientId) || 0) + used, true));
      lineSnapshot.push({
        ingredient_id: ingredientId,
        name: component.name,
        quantity: used,
        unit_cost: 0,
      });
    }
    const modifierDelta = modifiers.reduce(
      (sum: number, modifier: Record<string, unknown>) => sum + Number(modifier.price_delta || 0),
      0
    );
    linePrices.set(line.id, money(Number(line.price) + modifierDelta));
    snapshots.set(line.id, lineSnapshot);
  }

  const ingredientIds = [...required.keys()].sort();
  const stockResult = await client.query(
    `SELECT id, qty, avg_cost FROM ingredients
     WHERE restaurant_id = $1 AND id = ANY($2::uuid[])
     ORDER BY id FOR UPDATE`,
    [restaurantId, ingredientIds]
  );
  if (stockResult.rowCount !== ingredientIds.length) {
    throw new AppError('Recipe contains an ingredient outside this restaurant', 409);
  }
  const stockById = new Map(stockResult.rows.map((row) => [row.id, row]));
  for (const line of linesResult.rows) {
    let lineCost = 0;
    const snapshot = snapshots.get(line.id) || [];
    for (const component of snapshot) {
      const stock = stockById.get(String(component.ingredient_id));
      if (!stock) throw new AppError('Recipe contains an ingredient outside this restaurant', 409);
      const unitCost = Number(stock.avg_cost);
      component.unit_cost = unitCost;
      lineCost = money(lineCost + money(Number(component.quantity) * unitCost));
    }
    lineCosts.set(line.id, lineCost);
  }
  for (const [ingredientId, needed] of required) {
    const stock = stockById.get(ingredientId)!;
    if (Number(stock.qty) < needed) throw new AppError('Insufficient stock to confirm sale', 409);
  }

  let totalCents = 0;
  let costTotal = 0;
  for (const line of linesResult.rows) {
    const unitPrice = linePrices.get(line.id)!;
    const lineTotal = money(unitPrice * Number(line.qty));
    const lineCost = lineCosts.get(line.id) || 0;
    totalCents += Math.round(lineTotal * 100);
    costTotal = money(costTotal + lineCost);
    await client.query(
      `UPDATE sale_lines
       SET product_name = $1, unit = $2, unit_price = $2, line_total = $3,
           cost_total = $4, recipe_snapshot = $5
       WHERE id = $6`,
      [line.name, unitPrice, lineTotal, lineCost, JSON.stringify(snapshots.get(line.id) || []), line.id]
    );
  }

  for (const [ingredientId, used] of required) {
    if (used === 0) continue;
    const stock = stockById.get(ingredientId)!;
    await client.query(
      'UPDATE ingredients SET qty = qty - $1 WHERE id = $2 AND restaurant_id = $3',
      [used, ingredientId, restaurantId]
    );
    await client.query(
      `INSERT INTO stock_moves (restaurant_id, ingredient_id, qty, type, ref_id, actor_id, date, note, price)
       VALUES ($1, $2, $3, 'sale', $4, $5, $6, 'Sale consumption', $7)`,
      [restaurantId, ingredientId, -used, saleId, staffId, date, stock.avg_cost]
    );
  }

  const updated = await client.query(
    `UPDATE sales SET status = 'confirmed', total = $1, cost_total = $2
     WHERE id = $3 AND restaurant_id = $4 RETURNING *`,
    [totalCents / 100, costTotal, saleId, restaurantId]
  );
  await audit(client, restaurantId, staffId, 'sale.confirmed', saleId, sale, updated.rows[0]);
  return updated.rows[0];
}

export async function saveSale(input: {
  restaurantId: string;
  staffId: string;
  lines: SaleLineInput[];
  status: 'draft' | 'confirmed';
  date: string;
}) {
  return transaction(async (client) => {
    if (!input.lines.length || input.lines.length > 100) {
      throw new AppError('A sale must contain between 1 and 100 lines', 400);
    }
    const seen = new Set<string>();
    let totalCents = 0;
    const products = new Map<string, { id: string; name: string; price: number }>();
    for (const line of input.lines) {
      if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > 1000 || seen.has(line.product_id)) {
        throw new AppError('Invalid or duplicate sale line', 400);
      }
      seen.add(line.product_id);
      const productResult = await client.query(
        `SELECT id, name, price FROM products
         WHERE id = $1 AND restaurant_id = $2 AND active = 1`,
        [line.product_id, input.restaurantId]
      );
      if (!productResult.rowCount) throw new AppError('Product not found or inactive', 404);
      const product = productResult.rows[0];
      products.set(product.id, product);
      totalCents += Math.round(money(product.price) * 100) * line.qty;
    }

    const saleResult = await client.query(
      `INSERT INTO sales (restaurant_id, staff_id, status, total, paid, date)
       VALUES ($1, $2, 'draft', $3, 0, $4) RETURNING *`,
      [input.restaurantId, input.staffId, totalCents / 100, input.date]
    );
    const sale = saleResult.rows[0];
    for (const line of input.lines) {
      const product = products.get(line.product_id)!;
      const price = money(product.price);
      await client.query(
        `INSERT INTO sale_lines
           (sale_id, product_id, product_name, qty, unit, unit_price, line_total, cost_total, recipe_snapshot)
         VALUES ($1, $2, $3, $4, $5, $5, $6, 0, '[]'::jsonb)`,
        [sale.id, product.id, product.name, line.qty, price, money(price * line.qty)]
      );
    }
    await audit(client, input.restaurantId, input.staffId, 'sale.created', sale.id, null, sale);
    if (input.status === 'confirmed') {
      return confirmSale(client, input.restaurantId, input.staffId, sale.id, input.date);
    }
    return sale;
  });
}

export async function createKioskSale(input: {
  restaurantId: string;
  deviceId: string;
  idempotencyKey: string;
  lines: Array<{ product_id: string; quantity: number; modifier_ids: string[] }>;
}) {
  return transaction(async (client) => {
    const device = await client.query(
      `SELECT id FROM kiosk_devices
       WHERE id = $1 AND restaurant_id = $2 AND status = 'active'
       FOR UPDATE`,
      [input.deviceId, input.restaurantId]
    );
    if (!device.rowCount) throw new AppError('Kiosk device is disabled or revoked', 403);

    await client.query(
      'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
      [input.deviceId, input.idempotencyKey]
    );
    const normalizedLines = input.lines.map((line) => ({
      product_id: line.product_id,
      quantity: line.quantity,
      modifier_ids: [...line.modifier_ids].sort(),
    }));
    const payloadHash = createHash('sha256')
      .update(JSON.stringify(normalizedLines))
      .digest('hex');
    const existing = await client.query(
      `SELECT r.payload_hash, s.*
       FROM kiosk_order_requests r
       JOIN sales s ON s.id = r.sale_id AND s.restaurant_id = r.restaurant_id
       WHERE r.restaurant_id = $1 AND r.device_id = $2 AND r.idempotency_key = $3`,
      [input.restaurantId, input.deviceId, input.idempotencyKey]
    );
    if (existing.rowCount) {
      if (existing.rows[0].payload_hash !== payloadHash) {
        throw new AppError('Idempotency key was already used for a different order', 409);
      }
      const { payload_hash: _payloadHash, ...sale } = existing.rows[0];
      return { sale, replayed: true };
    }

    const settings = await client.query(
      'SELECT enabled FROM kiosk_settings WHERE restaurant_id = $1 FOR SHARE',
      [input.restaurantId]
    );
    if (!settings.rows[0]?.enabled) throw new AppError('Kiosk ordering is currently disabled', 403);

    let totalCents = 0;
    const saleLines: Array<{
      product_id: string;
      name: string;
      quantity: number;
      unit_price: number;
      modifier_snapshot: Array<Record<string, unknown>>;
    }> = [];
    for (const line of input.lines) {
      if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 1000) {
        throw new AppError('Invalid kiosk order quantity', 400);
      }
      if (new Set(line.modifier_ids).size !== line.modifier_ids.length) {
        throw new AppError('A modifier option may only be selected once per product', 400);
      }

      const productResult = await client.query(
        `SELECT p.id, p.name, p.price
         FROM products p
         JOIN kiosk_menu_items mi
           ON mi.product_id = p.id AND mi.restaurant_id = p.restaurant_id AND mi.visible = TRUE
         LEFT JOIN kiosk_menu_categories c
           ON c.restaurant_id = p.restaurant_id AND c.category_key = p.category
         WHERE p.id = $1 AND p.restaurant_id = $2 AND p.active = 1
           AND COALESCE(c.visible, TRUE) = TRUE
         FOR UPDATE OF p, mi`,
        [line.product_id, input.restaurantId]
      );
      const product = productResult.rows[0];
      if (!product) throw new AppError('Product is not available on this kiosk', 409);

      // Load product modifier groups from the NEW reusable system
      const groupsResult = await client.query(
        `SELECT 
           g.id AS group_id,
           g.name AS group_name,
           g.min_select,
           g.max_select,
           COALESCE(pg.min_select_override, g.min_select) AS effective_min_select,
           COALESCE(pg.max_select_override, g.max_select) AS effective_max_select,
           (g.active AND COALESCE(pg.active_override, TRUE)) AS group_active
         FROM reusable_modifier_groups g
         JOIN product_modifier_groups pg ON pg.group_id = g.id AND pg.restaurant_id = g.restaurant_id
         WHERE pg.restaurant_id = $1 AND pg.product_id = $2
           AND g.active = TRUE
           AND (pg.active_override IS NULL OR pg.active_override = TRUE)
         ORDER BY COALESCE(pg.sort_order_override, g.sort_order), g.name`,
        [input.restaurantId, product.id]
      );
      const groups = groupsResult.rows;

      const selectedOptions = line.modifier_ids.length
        ? await client.query(
            `SELECT o.id, o.group_id, o.name, o.price_delta, g.name AS group_name,
                    g.min_select, g.max_select,
                    COALESCE(pg.min_select_override, g.min_select) AS effective_min_select,
                    COALESCE(pg.max_select_override, g.max_select) AS effective_max_select
             FROM reusable_modifier_options o
             JOIN reusable_modifier_groups g ON g.id = o.group_id AND g.restaurant_id = o.restaurant_id
             JOIN product_modifier_groups pg ON pg.group_id = g.id AND pg.restaurant_id = g.restaurant_id
             WHERE o.restaurant_id = $1 AND o.id = ANY($2::uuid[])
               AND o.active = TRUE
               AND g.active = TRUE
               AND pg.product_id = $3
               AND pg.restaurant_id = $1
               AND (pg.active_override IS NULL OR pg.active_override = TRUE)
             FOR UPDATE OF o, g`,
            [input.restaurantId, line.modifier_ids, product.id]
          )
        : { rows: [], rowCount: 0 };

      if (selectedOptions.rowCount !== line.modifier_ids.length) {
        throw new AppError('One or more selected options are unavailable for this product', 409);
      }

      // Validate selections against each group's effective min/max
      const groupSelectionCounts = new Map<string, number>();
      for (const option of selectedOptions.rows) {
        const count = groupSelectionCounts.get(option.group_id) || 0;
        groupSelectionCounts.set(option.group_id, count + 1);
      }
      for (const group of groups) {
        const selectedCount = groupSelectionCounts.get(group.group_id) || 0;
        if (selectedCount < group.effective_min_select || selectedCount > group.effective_max_select) {
          throw new AppError('Selected options do not satisfy the product customization requirements', 400);
        }
      }

      // Load ingredient effects from the NEW reusable system
      const effects = selectedOptions.rowCount
        ? await client.query(
            `SELECT e.option_id, e.ingredient_id, e.quantity_delta,
                    i.name AS ingredient_name, i.avg_cost, i.active
             FROM reusable_modifier_option_ingredients e
             LEFT JOIN ingredients i
               ON i.id = e.ingredient_id AND i.restaurant_id = e.restaurant_id
             WHERE e.restaurant_id = $1 AND e.option_id = ANY($2::uuid[])`,
            [input.restaurantId, line.modifier_ids]
          )
        : { rows: [], rowCount: 0 };
      if (effects.rows.some((effect) => !effect.active)) {
        throw new AppError('A selected option uses an inactive ingredient', 409);
      }

      const baseRecipe = await client.query(
        `SELECT r.ingredient_id, r.quantity, i.name, i.active
         FROM recipes r
         JOIN ingredients i ON i.id = r.ingredient_id AND i.restaurant_id = $2
         WHERE r.product_id = $1`,
        [product.id, input.restaurantId]
      );
      if (!baseRecipe.rowCount) throw new AppError('Product has no recipe and cannot be ordered', 409);
      if (baseRecipe.rows.some((recipe) => recipe.active !== 1)) {
        throw new AppError('Product recipe uses an inactive ingredient', 409);
      }
      const netRecipe = new Map<string, number>();
      for (const recipe of baseRecipe.rows) {
        netRecipe.set(recipe.ingredient_id, (netRecipe.get(recipe.ingredient_id) || 0) + Number(recipe.quantity));
      }
      for (const effect of effects.rows) {
        netRecipe.set(
          effect.ingredient_id,
          (netRecipe.get(effect.ingredient_id) || 0) + Number(effect.quantity_delta)
        );
      }
      if ([...netRecipe.values()].some((quantity) => !Number.isFinite(quantity) || quantity < 0)) {
        throw new AppError('Selected options produce an invalid recipe quantity', 409);
      }

      const snapshots = selectedOptions.rows.map((option) => ({
        option_id: option.id,
        group_name: option.group_name,
        name: option.name,
        price_delta: Number(option.price_delta),
        ingredients: effects.rows
          .filter((effect) => effect.option_id === option.id)
          .map((effect) => ({
            ingredient_id: effect.ingredient_id,
            name: effect.ingredient_name,
            quantity_delta: Number(effect.quantity_delta),
            unit_cost: Number(effect.avg_cost || 0),
          })),
      }));
      const unitPrice = money(
        Number(product.price) + snapshots.reduce((sum, option) => sum + Number(option.price_delta), 0)
      );
      totalCents += Math.round(unitPrice * 100) * line.quantity;
      saleLines.push({
        product_id: product.id,
        name: product.name,
        quantity: line.quantity,
        unit_price: unitPrice,
        modifier_snapshot: snapshots,
      });
    }

    const orderCode = randomBytes(6).toString('hex').toUpperCase();
    const saleResult = await client.query(
      `INSERT INTO sales
         (restaurant_id, staff_id, status, total, paid, date, source,
          source_device_id, kiosk_order_code, fulfillment_status)
       VALUES ($1, NULL, 'draft', $2, 0, CURRENT_DATE, 'kiosk', $3, $4, 'queued')
       RETURNING *`,
      [input.restaurantId, totalCents / 100, input.deviceId, orderCode]
    );
    const sale = saleResult.rows[0];
    for (const line of saleLines) {
      await client.query(
        `INSERT INTO sale_lines
           (sale_id, product_id, product_name, qty, unit, unit_price, line_total,
            cost_total, recipe_snapshot, modifier_snapshot)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 0, '[]'::jsonb, $8)`,
        [
          sale.id,
          line.product_id,
          line.name,
          line.quantity,
          line.unit_price,
          line.unit_price,
          money(line.unit_price * line.quantity),
          JSON.stringify(line.modifier_snapshot),
        ]
      );
    }
    const confirmed = await confirmSale(
      client,
      input.restaurantId,
      null,
      sale.id,
      new Date().toISOString().slice(0, 10),
    );
    await client.query(
      `INSERT INTO kiosk_order_requests
         (restaurant_id, device_id, idempotency_key, payload_hash, sale_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [input.restaurantId, input.deviceId, input.idempotencyKey, payloadHash, confirmed.id]
    );
    await audit(
      client,
      input.restaurantId,
      null,
      'kiosk.order.created',
      confirmed.id,
      null,
      confirmed,
    );
    return { sale: confirmed, replayed: false };
  });
}

export async function confirmExistingSale(
  restaurantId: string,
  staffId: string,
  saleId: string,
  date: string,
) {
  return transaction((client) => confirmSale(client, restaurantId, staffId, saleId, date));
}

export async function addSaleLineToDraft(input: {
  restaurantId: string;
  staffId: string;
  saleId: string;
  productId: string;
  qty: number;
}) {
  return transaction(async (client) => {
    if (!Number.isInteger(input.qty) || input.qty < 1 || input.qty > 1000) {
      throw new AppError('Invalid sale line quantity', 400);
    }
    const saleResult = await client.query(
      'SELECT * FROM sales WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
      [input.saleId, input.restaurantId]
    );
    const sale = saleResult.rows[0];
    if (!sale) throw new AppError('Sale not found', 404);
    if (sale.status !== 'draft') throw new AppError('Sale lines can only be added to drafts', 409);
    const productResult = await client.query(
      'SELECT * FROM products WHERE id = $1 AND restaurant_id = $2 AND active = 1',
      [input.productId, input.restaurantId]
    );
    const product = productResult.rows[0];
    if (!product) throw new AppError('Product not found or inactive', 404);
    const price = money(product.price);
    const line = await client.query(
      `INSERT INTO sale_lines
         (sale_id, product_id, product_name, qty, unit, unit_price, line_total, cost_total, recipe_snapshot)
       VALUES ($1, $2, $3, $4, $5, $5, $6, 0, '[]'::jsonb) RETURNING *`,
      [sale.id, product.id, product.name, input.qty, price, money(price * input.qty)]
    );
    const total = money(Number(sale.total) + price * input.qty);
    await client.query(
      'UPDATE sales SET total = $1 WHERE id = $2 AND restaurant_id = $3',
      [total, sale.id, input.restaurantId]
    );
    await audit(client, input.restaurantId, input.staffId, 'sale.line_added', line.rows[0].id, sale, line.rows[0]);
    return line.rows[0];
  });
}

export async function createStockMovement(input: {
  restaurantId: string;
  staffId: string;
  ingredientId: string;
  type: 'opening' | 'delivery' | 'count' | 'waste';
  qty?: number;
  actual?: number;
  expected?: number;
  date: string;
  note?: string;
  price?: number;
  refId?: string;
}) {
  return transaction(async (client) => {
    const ingredientResult = await client.query(
      `SELECT * FROM ingredients WHERE id = $1 AND restaurant_id = $2 FOR UPDATE`,
      [input.ingredientId, input.restaurantId]
    );
    const ingredient = ingredientResult.rows[0];
    if (!ingredient) throw new AppError('Ingredient not found', 404);

    const current = Number(ingredient.qty);
    let delta: number;
    if (input.type === 'count') {
      const actual = quantity(input.actual, true);
      if (input.expected !== undefined && Math.abs(current - Number(input.expected)) > 0.000001) {
        throw new AppError('Stock changed since the count was started; reload and retry', 409);
      }
      delta = Math.round((actual - current) * 1_000_000) / 1_000_000;
      if (Math.abs(delta) > Number(ingredient.tolerance || 0)) {
        const request = await client.query(
          `INSERT INTO requests
             (restaurant_id, kind, ref, status, impact, details, actor_id, date)
           VALUES ($1, 'count', $2, 'pending', $3, $4, $5, $6) RETURNING *`,
          [
            input.restaurantId,
            ingredient.id,
            Math.abs(delta) * Number(ingredient.avg_cost || 0),
            JSON.stringify({
              ingredient_id: ingredient.id,
              expected: current,
              actual,
              note: input.note || '',
            }),
            input.staffId,
            input.date,
          ]
        );
        await audit(client, input.restaurantId, input.staffId, 'stock.count.requested', request.rows[0].id, ingredient, request.rows[0]);
        return { pendingApproval: true, request: request.rows[0] };
      }
    } else {
      const amount = quantity(input.qty);
      delta = input.type === 'waste' ? -amount : amount;
      if (current + delta < 0) throw new AppError('Insufficient stock for this movement', 409);
    }

    const nextQty = input.type === 'count' ? quantity(input.actual, true) : current + delta;
    const unitCost = input.price === undefined ? Number(ingredient.avg_cost || 0) : money(input.price);
    if (input.type === 'opening') {
    const openingExists = await client.query(
      `SELECT 1 FROM stock_moves
       WHERE restaurant_id = $1 AND ingredient_id = $2 AND type = 'opening' LIMIT 1`,
      [input.restaurantId, input.ingredientId]
    );
    if (openingExists.rowCount) throw new AppError('Opening stock has already been recorded', 409);
    }
    const nextCost = input.type === 'opening'
    ? current === 0
      ? unitCost
      : money(((current * Number(ingredient.avg_cost || 0)) + (delta * unitCost)) / nextQty)
    : Number(ingredient.avg_cost || 0);
    const updated = await client.query(
      `UPDATE ingredients SET qty = $1, avg_cost = $2,
         last_count = CASE WHEN $3 = 'count' THEN $1 ELSE last_count END,
         count_date = CASE WHEN $3 = 'count' THEN $4 ELSE count_date END
       WHERE id = $5 AND restaurant_id = $6 RETURNING *`,
      [nextQty, nextCost, input.type, input.date, input.ingredientId, input.restaurantId]
    );
    const movement = await client.query(
      `INSERT INTO stock_moves
         (restaurant_id, ingredient_id, qty, type, ref_id, actor_id, date, note, price)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [
        input.restaurantId,
        input.ingredientId,
        delta,
        input.type,
        input.refId || null,
        input.staffId,
        input.date,
        input.note || null,
        unitCost,
      ]
    );
    await audit(client, input.restaurantId, input.staffId, `stock.${input.type}`, movement.rows[0].id, ingredient, updated.rows[0]);
    return movement.rows[0];
  });
}

export async function deactivateIngredient(input: {
  restaurantId: string;
  staffId: string;
  ingredientId: string;
}) {
  return transaction(async (client) => {
    const result = await client.query(
      'SELECT * FROM ingredients WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
      [input.ingredientId, input.restaurantId]
    );
    const ingredient = result.rows[0];
    if (!ingredient) throw new AppError('Ingredient not found', 404);
    if (!ingredient.active) return ingredient;
    if (Number(ingredient.qty) !== 0) {
      throw new AppError('Ingredients with remaining stock cannot be deactivated', 409);
    }
    const references = await client.query(
      `SELECT EXISTS(
         SELECT 1 FROM recipes r JOIN products p ON p.id = r.product_id
         WHERE r.ingredient_id = $1 AND p.restaurant_id = $2 AND p.active = 1
       ) OR EXISTS(
         SELECT 1 FROM purchase_orders
         WHERE ingredient_id = $1 AND restaurant_id = $2
           AND status IN ('draft', 'pending', 'approved', 'partial')
       ) AS referenced`,
      [input.ingredientId, input.restaurantId]
    );
    if (references.rows[0].referenced) {
      throw new AppError('Ingredient has active operational references', 409);
    }
    const updated = await client.query(
      `UPDATE ingredients SET active = 0
       WHERE id = $1 AND restaurant_id = $2 RETURNING *`,
      [input.ingredientId, input.restaurantId]
    );
    await audit(
      client,
      input.restaurantId,
      input.staffId,
      'ingredient.deactivated',
      input.ingredientId,
      ingredient,
      updated.rows[0]
    );
    return updated.rows[0];
  });
}

export async function receivePurchaseOrder(input: {
  restaurantId: string;
  staffId: string;
  orderId: string;
  qty: number;
  price: number;
  date: string;
  ref?: string;
  supplierId?: string;
  ingredientId?: string;
}) {
  return transaction(async (client) => {
    const orderResult = await client.query(
      'SELECT * FROM purchase_orders WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
      [input.orderId, input.restaurantId]
    );
    const order = orderResult.rows[0];
    if (!order) throw new AppError('Purchase order not found', 404);
    if (!['approved', 'partial'].includes(order.status)) {
      throw new AppError('Only approved purchase orders can be received', 409);
    }
    if (
      (input.supplierId && input.supplierId !== order.supplier_id) ||
      (input.ingredientId && input.ingredientId !== order.ingredient_id)
    ) {
      throw new AppError('Receipt does not match the purchase order', 409);
    }
    const receivedQty = quantity(input.qty);
    const unitPrice = money(input.price);
    const remaining = Number(order.qty) - Number(order.received);
    if (receivedQty > remaining + 0.000001) throw new AppError('Receipt exceeds the outstanding order quantity', 409);
    const duplicateRef = await client.query(
      `SELECT 1 FROM receipts WHERE restaurant_id = $1
       AND supplier_id = $2 AND ingredient_id = $3 AND ref = $4 LIMIT 1`,
      [input.restaurantId, order.supplier_id, order.ingredient_id, input.ref || null]
    );
    if (input.ref && duplicateRef.rowCount) throw new AppError('This receipt reference was already recorded', 409);
    if (Math.abs(unitPrice - Number(order.price)) > 0.000001) {
      const existing = await client.query(
        `SELECT * FROM requests WHERE restaurant_id = $1
         AND kind = 'price' AND ref = $2 AND status = 'pending'
         AND details->>'price' = $3 LIMIT 1`,
        [input.restaurantId, order.id, String(unitPrice)]
      );
      if (existing.rowCount) return { pendingApproval: true, request: existing.rows[0] };
      const request = await client.query(
        `INSERT INTO requests
           (restaurant_id, kind, ref, status, impact, details, actor_id, date)
         VALUES ($1, 'price', $2, 'pending', $3, $4, $5, $6) RETURNING *`,
        [
          input.restaurantId, order.id, Math.abs(unitPrice - Number(order.price)) * receivedQty,
          JSON.stringify({ price: unitPrice, qty: receivedQty, receipt_ref: input.ref || '' }),
          input.staffId, input.date,
        ]
      );
      await audit(client, input.restaurantId, input.staffId, 'purchase.price_change.requested', request.rows[0].id, order, request.rows[0]);
      return { pendingApproval: true, request: request.rows[0] };
    }

    const ingredientResult = await client.query(
      `SELECT * FROM ingredients
       WHERE id = $1 AND restaurant_id = $2 FOR UPDATE`,
      [order.ingredient_id, input.restaurantId]
    );
    const ingredient = ingredientResult.rows[0];
    if (!ingredient) throw new AppError('Purchase ingredient not found', 404);
    const oldQty = Number(ingredient.qty);
    const newQty = oldQty + receivedQty;
    const average = newQty === 0
      ? unitPrice
      : money(((oldQty * Number(ingredient.avg_cost || 0)) + (receivedQty * unitPrice)) / newQty);
    const receivedTotal = Number(order.received) + receivedQty;
    const status = receivedTotal >= Number(order.qty) - 0.000001 ? 'received' : 'partial';

    const receipt = await client.query(
      `INSERT INTO receipts (restaurant_id, order_id, supplier_id, ingredient_id, qty, price, ref, date, actor_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [
        input.restaurantId, order.id, order.supplier_id, order.ingredient_id,
        receivedQty, unitPrice, input.ref || null, input.date, input.staffId,
      ]
    );
    const updatedIngredient = await client.query(
      `UPDATE ingredients SET qty = $1, avg_cost = $2
       WHERE id = $3 AND restaurant_id = $4 RETURNING *`,
      [newQty, average, ingredient.id, input.restaurantId]
    );
    const updatedOrder = await client.query(
      `UPDATE purchase_orders SET received = $1, status = $2
       WHERE id = $3 AND restaurant_id = $4 RETURNING *`,
      [receivedTotal, status, order.id, input.restaurantId]
    );
    await client.query(
      `INSERT INTO stock_moves
         (restaurant_id, ingredient_id, qty, type, ref_id, actor_id, date, note, price)
       VALUES ($1, $2, $3, 'delivery', $4, $5, $6, $7, $8)`,
      [input.restaurantId, ingredient.id, receivedQty, order.id, input.staffId, input.date, input.ref || null, unitPrice]
    );
    await audit(client, input.restaurantId, input.staffId, 'purchase.received', receipt.rows[0].id, order, {
      receipt: receipt.rows[0],
      order: updatedOrder.rows[0],
      ingredient: updatedIngredient.rows[0],
    });
    return receipt.rows[0];
  });
}

export async function recordPayment(input: {
  restaurantId: string;
  staffId: string;
  saleId: string;
  cash: number;
  card: number;
  date: string;
  ref?: string;
}) {
  return transaction(async (client) => {
    const saleResult = await client.query(
      'SELECT * FROM sales WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
      [input.saleId, input.restaurantId]
    );
    const sale = saleResult.rows[0];
    if (!sale) throw new AppError('Sale not found', 404);
    if (sale.status !== 'confirmed') throw new AppError('Only confirmed sales can be paid', 409);
    const cash = money(input.cash);
    const card = money(input.card);
    const amount = money(cash + card);
    if (amount <= 0) throw new AppError('Payment must be greater than zero', 400);
    if (Number(sale.paid) + amount > Number(sale.total) + 0.000001) {
      throw new AppError('Payment exceeds the outstanding balance', 409);
    }
    const payment = await client.query(
      `INSERT INTO payments (sale_id, cash, card, date, actor_id, ref)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [sale.id, cash, card, input.date, input.staffId, input.ref || '']
    );
    const paid = money(Number(sale.paid) + amount);
    const updated = await client.query(
      `UPDATE sales SET paid = $1,
         settled_at = CASE WHEN $1 >= total THEN $2::date ELSE NULL END
       WHERE id = $3 AND restaurant_id = $4 RETURNING *`,
      [paid, input.date, sale.id, input.restaurantId]
    );
    await audit(client, input.restaurantId, input.staffId, 'payment.recorded', payment.rows[0].id, sale, updated.rows[0]);
    return payment.rows[0];
  });
}

export async function saveProduct(input: {
  restaurantId: string;
  staffId: string;
  id?: string;
  name?: string;
  code?: string;
  category?: string;
  category_id?: string;
  price?: number;
  edit_price?: number;
  active?: number;
  recipe?: Array<{ ingredient_id: string; quantity: number }>;
}) {
  return transaction(async (client) => {
    // Validate category_id if provided
    if (input.category_id) {
      const catCheck = await client.query(
        'SELECT id FROM categories WHERE id = $1 AND restaurant_id = $2',
        [input.category_id, input.restaurantId]
      );
      if (!catCheck.rowCount) {
        throw new AppError('Category not found or does not belong to this restaurant', 400);
      }
    }

    let product;
    if (input.id) {
      const current = await client.query(
        'SELECT * FROM products WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
        [input.id, input.restaurantId]
      );
      if (!current.rowCount) throw new AppError('Product not found', 404);
      const before = current.rows[0];
      const updated = await client.query(
        `UPDATE products SET
           name = COALESCE($1, name), code = COALESCE($2, code),
           category = COALESCE($3, category), category_id = COALESCE($4, category_id),
           price = COALESCE($5, price),
           edit_price = COALESCE($6, edit_price), active = COALESCE($7, active)
           WHERE id = $8 AND restaurant_id = $9 RETURNING *`,
        [
          input.name ?? null, input.code ?? null, input.category ?? null,
          input.category_id ?? null,
          input.price === undefined ? null : money(input.price),
          input.edit_price === undefined ? null : money(input.edit_price),
          input.active ?? null, input.id, input.restaurantId,
        ]
      );
      product = updated.rows[0];
      if (input.recipe) await replaceRecipe(client, input.restaurantId, product.id, input.recipe);
      await audit(client, input.restaurantId, input.staffId, 'product.updated', product.id, before, product);
      } else {
      if (!input.name || input.price === undefined) throw new AppError('Product name and price are required', 400);
      const created = await client.query(
        `INSERT INTO products
           (restaurant_id, name, code, category, category_id, price, edit_price, active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [
          input.restaurantId, input.name, input.code || null, input.category || null,
          input.category_id || null,
          money(input.price), money(input.edit_price ?? input.price), input.active ?? 1,
        ]
      );
      product = created.rows[0];
      if (input.recipe) await replaceRecipe(client, input.restaurantId, product.id, input.recipe);
      await audit(client, input.restaurantId, input.staffId, 'product.created', product.id, null, product);
    }
    return product;
  });
}

async function replaceRecipe(
  client: PoolClient,
  restaurantId: string,
  productId: string,
  recipe: Array<{ ingredient_id: string; quantity: number }>,
) {
  const seen = new Set<string>();
  for (const row of recipe) {
    if (seen.has(row.ingredient_id)) throw new AppError('Recipe contains a duplicate ingredient', 400);
    seen.add(row.ingredient_id);
    quantity(row.quantity);
    const ingredient = await client.query(
      'SELECT 1 FROM ingredients WHERE id = $1 AND restaurant_id = $2 AND active = 1',
      [row.ingredient_id, restaurantId]
    );
    if (!ingredient.rowCount) throw new AppError('Recipe ingredient not found or inactive', 404);
  }
  await client.query('DELETE FROM recipes WHERE product_id = $1', [productId]);
  for (const row of recipe) {
    await client.query(
      'INSERT INTO recipes (product_id, ingredient_id, quantity) VALUES ($1, $2, $3)',
      [productId, row.ingredient_id, quantity(row.quantity)]
    );
  }
}

export async function savePurchaseOrder(input: {
  restaurantId: string;
  staffId: string;
  id?: string;
  supplierId: string;
  ingredientId: string;
  qty: number;
  price: number;
  date: string;
  expected?: string;
  note?: string;
  submit: boolean;
}) {
  return transaction(async (client) => {
    const refs = await client.query(
      `SELECT
         EXISTS(SELECT 1 FROM suppliers WHERE id = $1 AND restaurant_id = $3 AND active = 1) AS supplier_ok,
         EXISTS(SELECT 1 FROM ingredients WHERE id = $2 AND restaurant_id = $3) AS ingredient_ok`,
      [input.supplierId, input.ingredientId, input.restaurantId]
    );
    if (!refs.rows[0].supplier_ok || !refs.rows[0].ingredient_ok) {
      throw new AppError('Supplier or ingredient is not in this restaurant', 404);
    }
    const qty = quantity(input.qty);
    const price = money(input.price);
    let order;
    if (input.id) {
      const current = await client.query(
        'SELECT * FROM purchase_orders WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
        [input.id, input.restaurantId]
      );
      if (!current.rowCount) throw new AppError('Purchase order not found', 404);
      if (current.rows[0].status !== 'draft') throw new AppError('Only draft purchase orders can be edited', 409);
      const updated = await client.query(
        `UPDATE purchase_orders SET supplier_id = $1, ingredient_id = $2,
           qty = $3, price = $4, expected = $5, note = $6,
           status = $7
         WHERE id = $8 AND restaurant_id = $9 RETURNING *`,
        [input.supplierId, input.ingredientId, qty, price, input.expected || null, input.note || null,
          input.submit ? 'pending' : 'draft', input.id, input.restaurantId]
      );
      order = updated.rows[0];
    } else {
      const created = await client.query(
        `INSERT INTO purchase_orders
           (restaurant_id, supplier_id, ingredient_id, qty, price, status, date, expected, actor_id, note)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
        [
          input.restaurantId, input.supplierId, input.ingredientId, qty, price,
          input.submit ? 'pending' : 'draft', input.date, input.expected || null,
          input.staffId, input.note || null,
        ]
      );
      order = created.rows[0];
    }
    if (input.submit) {
      const existing = await client.query(
        `SELECT 1 FROM requests
         WHERE restaurant_id = $1 AND kind = 'purchase' AND ref = $2 AND status = 'pending'`,
        [input.restaurantId, order.id]
      );
      if (!existing.rowCount) {
        await client.query(
          `INSERT INTO requests
             (restaurant_id, kind, ref, status, impact, details, actor_id, date)
           VALUES ($1, 'purchase', $2, 'pending', $3, $4, $5, $6)`,
          [
            input.restaurantId, order.id, money(qty * price),
            JSON.stringify({ purchase_order_id: order.id }), input.staffId, input.date,
          ]
        );
      }
    }
    await audit(client, input.restaurantId, input.staffId, input.submit ? 'purchase.submitted' : 'purchase.draft_saved', order.id, null, order);
    return order;
  });
}

export async function decideRequest(input: {
  restaurantId: string;
  staffId: string;
  requestId: string;
  status: 'approved' | 'rejected';
  date: string;
}) {
  return transaction(async (client) => {
    const requestResult = await client.query(
      'SELECT * FROM requests WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
      [input.requestId, input.restaurantId]
    );
    const request = requestResult.rows[0];
    if (!request) throw new AppError('Request not found', 404);
    if (request.status !== 'pending') throw new AppError('Request has already been decided', 409);

    if (request.kind === 'purchase') {
      const orderResult = await client.query(
        'SELECT * FROM purchase_orders WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
        [request.ref, input.restaurantId]
      );
      if (!orderResult.rowCount) throw new AppError('Purchase order not found', 404);
      await client.query(
        'UPDATE purchase_orders SET status = $1 WHERE id = $2 AND restaurant_id = $3',
        [input.status === 'approved' ? 'approved' : 'rejected', request.ref, input.restaurantId]
      );
    } else if (request.kind === 'price' && input.status === 'approved') {
      const newPrice = money(request.details?.price);
      const order = await client.query(
        'UPDATE purchase_orders SET price = $1 WHERE id = $2 AND restaurant_id = $3 RETURNING id',
        [newPrice, request.ref, input.restaurantId]
      );
      if (!order.rowCount) throw new AppError('Purchase order not found', 404);
    } else if (request.kind === 'count' && input.status === 'approved') {
      const detail = request.details || {};
      const actual = quantity(detail.actual, true);
      const ingredientResult = await client.query(
        'SELECT * FROM ingredients WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
        [detail.ingredient_id || request.ref, input.restaurantId]
      );
      const ingredient = ingredientResult.rows[0];
      if (!ingredient) throw new AppError('Count ingredient not found', 404);
      const delta = Math.round((actual - Number(ingredient.qty)) * 1_000_000) / 1_000_000;
      if (actual < 0) throw new AppError('Invalid count value', 400);
      const updated = await client.query(
        `UPDATE ingredients SET qty = $1, last_count = $1, count_date = $2
         WHERE id = $3 AND restaurant_id = $4 RETURNING *`,
        [actual, input.date, ingredient.id, input.restaurantId]
      );
      const movement = await client.query(
        `INSERT INTO stock_moves
           (restaurant_id, ingredient_id, qty, type, ref_id, actor_id, date, note, price)
         VALUES ($1, $2, $3, 'count', $4, $5, $6, $7, $8) RETURNING id`,
        [input.restaurantId, ingredient.id, delta, request.id, input.staffId, input.date, 'Approved stock count', ingredient.avg_cost]
      );
      await audit(client, input.restaurantId, input.staffId, 'stock.count.approved', movement.rows[0].id, ingredient, updated.rows[0]);
    } else if (request.kind === 'correction' && input.status === 'approved') {
      throw new AppError('Legacy correction requests require a correction detail payload', 409);
    }

    const updatedRequest = await client.query(
      `UPDATE requests SET status = $1, decided_by = $2, decided_at = NOW()
       WHERE id = $3 AND restaurant_id = $4 RETURNING *`,
      [input.status, input.staffId, input.requestId, input.restaurantId]
    );
    await audit(client, input.restaurantId, input.staffId, `request.${input.status}`, input.requestId, request, updatedRequest.rows[0]);
    return updatedRequest.rows[0];
  });
}

export async function createApprovalRequest(input: {
  restaurantId: string;
  staffId: string;
  kind: string;
  ref?: string;
  impact: number;
  details: Record<string, unknown>;
  date: string;
}) {
  return transaction(async (client) => {
    const impact = money(input.impact);
    if (['discount', 'refund', 'cancel'].includes(input.kind)) {
      if (!input.ref || !input.details.line) throw new AppError('Sale and line are required for a correction', 400);
      const line = await client.query(
        `SELECT sl.id FROM sale_lines sl JOIN sales s ON s.id = sl.sale_id
         WHERE sl.id = $1 AND s.id = $2 AND s.restaurant_id = $3
           AND s.status = 'confirmed'`,
        [input.details.line, input.ref, input.restaurantId]
      );
      if (!line.rowCount) throw new AppError('Confirmed sale line not found', 404);
    }
    const result = await client.query(
      `INSERT INTO requests
         (restaurant_id, kind, ref, status, impact, details, actor_id, date)
       VALUES ($1, $2, $3, 'pending', $4, $5, $6, $7) RETURNING *`,
      [
        input.restaurantId, input.kind, input.ref || null, impact,
        JSON.stringify(input.details), input.staffId, input.date,
      ]
    );
    await audit(client, input.restaurantId, input.staffId, 'request.created', result.rows[0].id, null, result.rows[0]);
    return result.rows[0];
  });
}

export async function applyApprovedCorrection(input: {
  restaurantId: string;
  staffId: string;
  requestId: string;
  outcome: 'consumed' | 'returned' | 'wasted';
  ref?: string;
  date: string;
}) {
  return transaction(async (client) => {
    const requestResult = await client.query(
      `SELECT * FROM requests WHERE id = $1 AND restaurant_id = $2 FOR UPDATE`,
      [input.requestId, input.restaurantId]
    );
    const request = requestResult.rows[0];
    if (!request) throw new AppError('Request not found', 404);
    if (request.status !== 'approved' || !['discount', 'refund', 'cancel'].includes(request.kind)) {
      throw new AppError('An approved correction request is required', 409);
    }
    const saleResult = await client.query(
      'SELECT * FROM sales WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
      [request.ref, input.restaurantId]
    );
    const sale = saleResult.rows[0];
    if (!sale || sale.status !== 'confirmed') throw new AppError('Confirmed sale not found', 404);
    const detail = request.details || {};
    const lineResult = await client.query(
      'SELECT * FROM sale_lines WHERE id = $1 AND sale_id = $2 FOR UPDATE',
      [detail.line, sale.id]
    );
    const line = lineResult.rows[0];
    if (!line) throw new AppError('Sale line not found', 404);
    const amount = money(request.impact);
    const qty = Number(detail.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > Number(line.qty) - Number(line.qty_reversed)) {
      throw new AppError('Invalid correction quantity', 409);
    }
    if (request.kind === 'discount' || request.kind === 'cancel') {
      if (amount > Number(sale.total) - Number(sale.paid)) {
        throw new AppError('Correction exceeds the unpaid sale balance', 409);
      }
      await client.query(
        `UPDATE sales SET total = total - $1, discount_total = discount_total + $1,
           settled_at = CASE WHEN paid >= total - $1 THEN COALESCE(settled_at, $2::date) ELSE NULL END
         WHERE id = $3 AND restaurant_id = $4`,
        [amount, input.date, sale.id, input.restaurantId]
      );
    } else {
      const refundedResult = await client.query(
        `SELECT COALESCE(SUM(amount), 0) AS refunded FROM adjustments
         WHERE sale_id = $1 AND kind = 'refund'`,
        [sale.id]
      );
      if (amount > Number(sale.paid) - Number(refundedResult.rows[0].refunded)) {
        throw new AppError('Refund exceeds payments received', 409);
      }
      await client.query(
        `UPDATE sales SET paid = paid - $1,
           settled_at = CASE WHEN paid - $1 >= total THEN settled_at ELSE NULL END
         WHERE id = $2 AND restaurant_id = $3`,
        [amount, sale.id, input.restaurantId]
      );
    }

    if (request.kind !== 'discount') {
      await client.query(
        'UPDATE sale_lines SET qty_reversed = qty_reversed + $1 WHERE id = $2',
        [qty, line.id]
      );
      if (input.outcome === 'returned') {
        const snapshot = Array.isArray(line.recipe_snapshot) ? line.recipe_snapshot : [];
        for (const component of snapshot) {
          const restored = quantity(Number(component.quantity) * qty / Number(line.qty), true);
          if (!restored) continue;
          const ingredientResult = await client.query(
            `SELECT id, qty, avg_cost FROM ingredients
             WHERE id = $1 AND restaurant_id = $2 FOR UPDATE`,
            [component.ingredient_id, input.restaurantId]
          );
          const ingredient = ingredientResult.rows[0];
          if (!ingredient) throw new AppError('Sale recipe ingredient no longer exists', 409);
          const nextQty = Number(ingredient.qty) + restored;
          await client.query(
            'UPDATE ingredients SET qty = $1 WHERE id = $2 AND restaurant_id = $3',
            [nextQty, ingredient.id, input.restaurantId]
          );
          await client.query(
            `INSERT INTO stock_moves
               (restaurant_id, ingredient_id, qty, type, ref_id, actor_id, date, note, price)
             VALUES ($1, $2, $3, 'correction', $4, $5, $6, 'Returned sale ingredient', $7)`,
            [input.restaurantId, ingredient.id, restored, request.id, input.staffId, input.date, component.unit_cost]
          );
        }
      }
    }
    const adjustment = await client.query(
      `INSERT INTO adjustments (restaurant_id, sale_id, line_id, kind, amount, impact, actor_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [input.restaurantId, sale.id, line.id, request.kind, amount, amount, input.staffId]
    );
    const updatedRequest = await client.query(
      `UPDATE requests SET status = 'applied', decided_by = $1, decided_at = NOW()
       WHERE id = $2 AND restaurant_id = $3 RETURNING *`,
      [input.staffId, request.id, input.restaurantId]
    );
    await audit(client, input.restaurantId, input.staffId, 'sale.correction.applied', adjustment.rows[0].id, sale, {
      adjustment: adjustment.rows[0],
      request: updatedRequest.rows[0],
    });
    return adjustment.rows[0];
  });
}

export async function importIngredients(input: {
  restaurantId: string;
  staffId: string;
  rows: Array<{
    name: string;
    code: string;
    category?: string;
    unit: string;
    min_qty: number;
    tolerance: number;
  }>;
}) {
  return transaction(async (client) => {
    if (!input.rows.length || input.rows.length > 500) {
      throw new AppError('Import must contain between 1 and 500 ingredients', 400);
    }
    const seen = new Set<string>();
    for (const row of input.rows) {
      const code = row.code.trim().toLowerCase();
      if (!code || seen.has(code)) throw new AppError('Import contains an empty or duplicate ingredient code', 400);
      seen.add(code);
      const exists = await client.query(
        'SELECT 1 FROM ingredients WHERE restaurant_id = $1 AND LOWER(code) = $2 LIMIT 1',
        [input.restaurantId, code]
      );
      if (exists.rowCount) throw new AppError(`Ingredient code ${row.code} already exists`, 409);
    }
    const created = [];
    for (const row of input.rows) {
      const result = await client.query(
        `INSERT INTO ingredients
           (restaurant_id, name, code, category, unit, qty, avg_cost, min_qty, tolerance, active)
         VALUES ($1, $2, $3, $4, $5, 0, 0, $6, $7, 1) RETURNING *`,
        [
          input.restaurantId, row.name.trim(), row.code.trim().toUpperCase(),
          row.category || 'other', row.unit, quantity(row.min_qty, true),
          quantity(row.tolerance, true),
        ]
      );
      created.push(result.rows[0]);
    }
    await audit(client, input.restaurantId, input.staffId, 'ingredients.imported', null, null, {
      count: created.length,
    });
    return { created: created.length, rows: created };
  });
}

export async function runExpenseRule(input: {
  restaurantId: string;
  staffId: string;
  ruleId: string;
  date: string;
}) {
  return transaction(async (client) => {
    const result = await client.query(
      'SELECT * FROM expense_rules WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
      [input.ruleId, input.restaurantId]
    );
    const rule = result.rows[0];
    if (!rule) throw new AppError('Expense rule not found', 404);
    const runDate = rule.next_run?.toISOString?.().slice(0, 10) || String(rule.next_run).slice(0, 10);
    if (!rule.active || !runDate || runDate > input.date) {
      throw new AppError('Expense rule is inactive or not due', 409);
    }
    const next = new Date(`${runDate}T12:00:00Z`);
    if (rule.frequency === 'weekly') {
      next.setUTCDate(next.getUTCDate() + 7);
    } else {
      const day = next.getUTCDate();
      next.setUTCDate(1);
      next.setUTCMonth(next.getUTCMonth() + (rule.frequency === 'yearly' ? 12 : 1));
      const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
      next.setUTCDate(Math.min(day, lastDay));
    }
    const nextDate = next.toISOString().slice(0, 10);
    const expense = await client.query(
      `INSERT INTO expenses
         (restaurant_id, category, amount, date, actor_id, note, title, status, due_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $4) RETURNING *`,
      [
        input.restaurantId, rule.category || 'other', rule.amount, runDate,
        input.staffId, rule.title || '', rule.title || '',
        rule.mode === 'review' ? 'draft' : 'unpaid',
      ]
    );
    await client.query(
      `UPDATE expense_rules SET next_run = $1 WHERE id = $2 AND restaurant_id = $3`,
      [nextDate, rule.id, input.restaurantId]
    );
    await audit(client, input.restaurantId, input.staffId, 'expense.rule.executed', expense.rows[0].id, rule, expense.rows[0]);
    return expense.rows[0];
  });
}

export async function saveExpenseRule(input: {
  restaurantId: string;
  staffId: string;
  id?: string;
  amount?: number;
  title?: string;
  category?: string;
  frequency?: string;
  nextRun?: string;
  mode?: 'automatic' | 'review';
  active?: boolean;
}) {
  return transaction(async (client) => {
    let result;
    if (input.id) {
      const current = await client.query(
        'SELECT * FROM expense_rules WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
        [input.id, input.restaurantId]
      );
      if (!current.rowCount) throw new AppError('Expense rule not found', 404);
      result = await client.query(
        `UPDATE expense_rules SET
           amount = COALESCE($1, amount), title = COALESCE($2, title),
           category = COALESCE($3, category), frequency = COALESCE($4, frequency),
           next_run = COALESCE($5, next_run), mode = COALESCE($6, mode),
           active = COALESCE($7, active)
         WHERE id = $8 AND restaurant_id = $9 RETURNING *`,
        [
          input.amount === undefined ? null : money(input.amount),
          input.title ?? null,
          input.category ?? null,
          input.frequency ?? null,
          input.nextRun ?? null,
          input.mode ?? null,
          input.active ?? null,
          input.id,
          input.restaurantId,
        ]
      );
    } else {
      if (
        input.amount === undefined || !input.title || !input.category ||
        !input.frequency || !input.nextRun || !input.mode
      ) {
        throw new AppError('Amount, title, category, frequency, next run date, and mode are required', 400);
      }
      result = await client.query(
        `INSERT INTO expense_rules
           (restaurant_id, amount, title, category, frequency, next_run, mode, active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [
          input.restaurantId, money(input.amount), input.title, input.category,
          input.frequency, input.nextRun, input.mode, input.active ?? true,
        ]
      );
    }
    await audit(
      client,
      input.restaurantId,
      input.staffId,
      input.id ? 'expense.rule.updated' : 'expense.rule.created',
      result.rows[0].id,
      null,
      result.rows[0]
    );
    return result.rows[0];
  });
}

export async function saveExpense(input: {
  restaurantId: string;
  staffId: string;
  id?: string;
  category?: string;
  amount?: number;
  date?: string;
  title?: string;
  note?: string;
  status?: 'draft' | 'paid' | 'unpaid';
  due_date?: string;
  paid_date?: string;
}) {
  return transaction(async (client) => {
    let result;
    if (input.id) {
      const current = await client.query(
        'SELECT * FROM expenses WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
        [input.id, input.restaurantId]
      );
      if (!current.rowCount) throw new AppError('Expense not found', 404);
      if (current.rows[0].archived) throw new AppError('Archived expenses cannot be edited', 409);
      result = await client.query(
        `UPDATE expenses SET
           category = COALESCE($1, category), amount = COALESCE($2, amount),
           date = COALESCE($3, date), title = COALESCE($4, title),
           note = COALESCE($5, note), status = COALESCE($6, status),
           due_date = COALESCE($7, due_date), paid_date = COALESCE($8, paid_date)
         WHERE id = $9 AND restaurant_id = $10 RETURNING *`,
        [
          input.category ?? null,
          input.amount === undefined ? null : money(input.amount),
          input.date ?? null,
          input.title ?? null,
          input.note ?? null,
          input.status ?? null,
          input.due_date ?? null,
          input.paid_date ?? null,
          input.id,
          input.restaurantId,
        ]
      );
    } else {
      if (!input.category || input.amount === undefined || !input.date) {
        throw new AppError('Expense category, amount, and date are required', 400);
      }
      result = await client.query(
        `INSERT INTO expenses
           (restaurant_id, category, amount, date, actor_id, note, title, status, due_date, paid_date)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
        [
          input.restaurantId, input.category, money(input.amount), input.date,
          input.staffId, input.note || null, input.title || null, input.status || 'unpaid',
          input.due_date || null, input.paid_date || null,
        ]
      );
    }
    await audit(
      client,
      input.restaurantId,
      input.staffId,
      input.id ? 'expense.updated' : 'expense.created',
      result.rows[0].id,
      null,
      result.rows[0]
    );
    return result.rows[0];
  });
}

export async function archiveExpense(restaurantId: string, staffId: string, expenseId: string) {
  return transaction(async (client) => {
    const current = await client.query(
      'SELECT * FROM expenses WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
      [expenseId, restaurantId]
    );
    if (!current.rowCount) throw new AppError('Expense not found', 404);
    if (current.rows[0].archived) throw new AppError('Expense is already archived', 409);
    const result = await client.query(
      `UPDATE expenses SET archived = TRUE
       WHERE id = $1 AND restaurant_id = $2 RETURNING *`,
      [expenseId, restaurantId]
    );
    await audit(client, restaurantId, staffId, 'expense.archived', expenseId, current.rows[0], result.rows[0]);
    return result.rows[0];
  });
}

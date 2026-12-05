import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PoolClient } from 'pg';
import { pool } from '../config/db.js';
import { AppError } from '../middleware/error.js';
import { audit } from './operations.service.js';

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

export async function listKioskDevices(restaurantId: string) {
  const result = await pool.query(
    'SELECT id, name, status, credential_version, last_seen_at, created_at FROM kiosk_devices WHERE restaurant_id = $1 ORDER BY created_at DESC',
    [restaurantId]
  );
  return result.rows;
}

export async function createKioskPairingCode(restaurantId: string, staffId: string, deviceId?: string) {
  return transaction(async (client) => {
    const code = randomBytes(4).toString('hex').toUpperCase();
    const codeHash = createHash('sha256').update(code).digest('hex');
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const result = await client.query(
      `INSERT INTO kiosk_pairing_codes (restaurant_id, code_hash, expires_at, device_id, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING code_hash, expires_at, device_id`,
      [restaurantId, codeHash, expiresAt, deviceId || null, staffId]
    );
    return { code: code, ...result.rows[0] };
  });
}

export async function pairKioskDevice(input: { code: string; name: string; ip: string }) {
  const codeHash = createHash('sha256').update(input.code.toLowerCase()).digest('hex');
  return transaction(async (client) => {
    const codeResult = await client.query(
      `SELECT id, restaurant_id, device_id, expires_at, consumed_at
       FROM kiosk_pairing_codes
       WHERE code_hash = $1`,
      [codeHash]
    );
    if (!codeResult.rowCount) throw new AppError('Invalid pairing code', 404);
    const codeRow = codeResult.rows[0];
    if (codeRow.consumed_at) throw new AppError('This pairing code has already been used', 409);
    if (new Date(codeRow.expires_at) < new Date()) throw new AppError('This pairing code has expired', 409);

    let device;
    if (codeRow.device_id) {
      const deviceResult = await client.query(
        'SELECT id, credential, credential_version FROM kiosk_devices WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
        [codeRow.device_id, codeRow.restaurant_id]
      );
      if (!deviceResult.rowCount) throw new AppError('Device not found', 404);
      device = deviceResult.rows[0];
      // Rotate credential
      const newCredential = randomBytes(32).toString('hex');
      const newCredentialHash = createHash('sha256').update(newCredential).digest('hex');
      await client.query(
        `UPDATE kiosk_devices SET credential_hash = $1, credential_version = credential_version + 1, status = 'active', last_seen_at = NOW() WHERE id = $2 AND restaurant_id = $3`,
        [newCredentialHash, codeRow.device_id, codeRow.restaurant_id]
      );
      device.credential = newCredential;
      device.credential_version += 1;
    } else {
      // Create new device
      const credential = randomBytes(32).toString('hex');
      const credentialHash = createHash('sha256').update(credential).digest('hex');
      const newDeviceId = randomUUID();
      await client.query(
        `INSERT INTO kiosk_devices (id, restaurant_id, name, credential_hash, credential_version, status, created_at)
         VALUES ($1, $2, $3, $4, 1, 'active', NOW())`,
        [newDeviceId, codeRow.restaurant_id, input.name, credentialHash]
      );
      device = { id: newDeviceId, credential, credential_version: 1 };
    }

    await client.query(
      `UPDATE kiosk_pairing_codes SET consumed_at = NOW() WHERE id = $1`,
      [codeRow.id]
    );
    await audit(client, codeRow.restaurant_id, null, 'kiosk.device.paired', device.id, null, { name: input.name });

    return { device: { id: device.id, name: input.name, credential_version: device.credential_version, status: 'active' }, credential: device.credential, credential_expires_in_seconds: 30 * 24 * 60 * 60 };
  });
}

const money = (value: number | string) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new AppError('Invalid money value', 400);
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
  }

  const required2 = new Map<string, number>();
  const snapshots2 = new Map<string, Array<Record<string, unknown>>>();
  const lineCosts2 = new Map<string, number>();
  const linePrices2 = new Map<string, number>();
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
      required2.set(ingredientId, quantity((required2.get(ingredientId) || 0) + used, true));
      lineSnapshot.push({
        ingredient_id: ingredientId,
        name: component.name,
        quantity: used,
        unit_cost: component.unitCost,
      });
    }

    const modifierDelta = modifiers.reduce(
      (sum: number, modifier: Record<string, unknown>) => sum + Number(modifier.price_delta || 0),
      0
    );
    linePrices2.set(line.id, money(Number(line.price) + modifierDelta));
    snapshots2.set(line.id, lineSnapshot);
  }

  const ingredientIds = [...required2.keys()].sort();
  const stockResult = await client.query(
    `SELECT id, qty, avg_cost FROM ingredients
     WHERE restaurant_id = $1 AND id = ANY($2::uuid[])
     ORDER BY id FOR UPDATE`,
    [restaurantId, [...required2.keys()]]
  );
  if (stockResult.rowCount !== required2.size) {
    throw new AppError('Recipe contains an ingredient outside this restaurant', 409);
  }
  const stockById = new Map(stockResult.rows.map((row) => [row.id, row]));
  for (const line of linesResult.rows) {
    let lineCost = 0;
    const snapshot = snapshots2.get(line.id) || [];
    for (const component of snapshot) {
      const stock = stockById.get(String(component.ingredient_id));
      if (!stock) throw new AppError('Recipe contains an ingredient outside this restaurant', 409);
      const unitCost = Number(stock.avg_cost);
      component.unit_cost = unitCost;
      lineCost = money(lineCost + money(Number(component.quantity) * unitCost));
    }
    lineCosts.set(line.id, lineCost);
  }
  for (const [ingredientId, needed] of required2) {
    const stock = stockById.get(ingredientId)!;
    if (Number(stock.qty) < needed) throw new AppError('Insufficient stock to confirm sale', 409);
  }

  let totalCents = 0;
  let costTotal = 0;
  for (const line of linesResult.rows) {
    const unitPrice = linePrices2.get(line.id)!;
    const lineTotal = money(unitPrice * Number(line.qty));
    const lineCost = lineCosts2.get(line.id) || 0;
    totalCents += Math.round(lineTotal * 100);
    costTotal = money(costTotal + lineCost);
    await client.query(
      `UPDATE sale_lines
       SET product_name = $1, unit = $2, unit_price = $2, line_total = $3,
           cost_total = $4, recipe_snapshot = $5
       WHERE id = $6`,
      [line.name, unitPrice, lineTotal, lineCost, JSON.stringify(snapshots2.get(line.id) || []), line.id]
    );
  }

  for (const [ingredientId, used] of required2) {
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
         LEFT JOIN categories c
           ON c.id = p.category_id AND c.restaurant_id = p.restaurant_id
         WHERE p.id = $1 AND p.restaurant_id = $2 AND p.active = 1
           AND mi.visible = TRUE
           AND COALESCE(c.active, TRUE) = TRUE
         FOR UPDATE OF p, mi`,
        [line.product_id, input.restaurantId]
      );
      const product = productResult.rows[0];
      if (!product) throw new AppError('Product is not available on this kiosk', 409);

      // Load product modifier groups from the NEW reusable system
      const groupsResult = await client.query(
        `SELECT 
           g.id AS group_id,
           pg.product_id,
           g.name AS group_name,
           COALESCE(pg.min_select_override, g.min_select) AS min_select,
           COALESCE(pg.max_select_override, g.max_select) AS max_select,
           (g.active AND COALESCE(pg.active_override, TRUE)) AS group_active,
           COALESCE(pg.sort_order_override, g.sort_order) AS group_order,
           o.id AS option_id,
           o.name AS option_name,
           o.price_delta,
           o.active AS option_active,
           o.sort_order AS option_order,
           COALESCE(
             jsonb_agg(jsonb_build_object(
               'ingredient_id', e.ingredient_id,
               'quantity_delta', e.quantity_delta,
               'name', i.name,
               'unit', i.unit
             ) ORDER BY e.ingredient_id) FILTER (WHERE e.ingredient_id IS NOT NULL),
             '[]'::jsonb
           ) AS ingredients
        FROM reusable_modifier_groups g
        JOIN product_modifier_groups pg ON pg.group_id = g.id AND pg.restaurant_id = g.restaurant_id
        LEFT JOIN reusable_modifier_options o
          ON o.group_id = g.id AND o.restaurant_id = g.restaurant_id
        LEFT JOIN reusable_modifier_option_ingredients e
          ON e.option_id = o.id AND e.restaurant_id = o.restaurant_id
        LEFT JOIN ingredients i
          ON i.id = e.ingredient_id AND i.restaurant_id = e.restaurant_id
        WHERE pg.restaurant_id = $1 AND pg.product_id = $2
          AND g.active = TRUE
          AND (pg.active_override IS NULL OR pg.active_override = TRUE)
          AND o.active = TRUE
        GROUP BY g.id, pg.product_id, pg.min_select_override, pg.max_select_override, pg.active_override, pg.sort_order_override, o.id
        ORDER BY pg.product_id, COALESCE(pg.sort_order_override, g.sort_order), o.sort_order`,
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

async function categoriesForRestaurant(restaurantId: string) {
  const result = await pool.query(
    `SELECT id, name, display_name, active as visible, sort_order
     FROM categories
     WHERE restaurant_id = $1 AND active = TRUE
     ORDER BY sort_order, name`,
    [restaurantId]
  );
  return result.rows.map((row) => ({
    category_key: row.name,
    display_name: row.display_name || row.name,
    visible: row.visible,
    sort_order: row.sort_order,
  }));
}

async function modifierGroupsForRestaurant(restaurantId: string, productIds?: string[]) {
  const result = await pool.query(
    `SELECT 
       g.id AS group_id,
       pg.product_id,
       g.name AS group_name,
       COALESCE(pg.min_select_override, g.min_select) AS min_select,
       COALESCE(pg.max_select_override, g.max_select) AS max_select,
       (g.active AND COALESCE(pg.active_override, TRUE)) AS group_active,
       COALESCE(pg.sort_order_override, g.sort_order) AS group_order,
       o.id AS option_id,
       o.name AS option_name,
       o.price_delta,
       o.active AS option_active,
       o.sort_order AS option_order,
       COALESCE(
         jsonb_agg(jsonb_build_object(
           'ingredient_id', e.ingredient_id,
           'quantity_delta', e.quantity_delta,
           'name', i.name,
           'unit', i.unit
         ) ORDER BY e.ingredient_id) FILTER (WHERE e.ingredient_id IS NOT NULL),
         '[]'::jsonb
       ) AS ingredients
    FROM reusable_modifier_groups g
    JOIN product_modifier_groups pg ON pg.group_id = g.id AND pg.restaurant_id = g.restaurant_id
    LEFT JOIN reusable_modifier_options o
      ON o.group_id = g.id AND o.restaurant_id = g.restaurant_id
    LEFT JOIN reusable_modifier_option_ingredients e
      ON e.option_id = o.id AND e.restaurant_id = o.restaurant_id
    LEFT JOIN ingredients i
      ON i.id = e.ingredient_id AND i.restaurant_id = e.restaurant_id
    WHERE pg.restaurant_id = $1
      AND ($2::uuid[] IS NULL OR pg.product_id = ANY($2::uuid[]))
      AND g.active = TRUE
      AND (pg.active_override IS NULL OR pg.active_override = TRUE)
      AND o.active = TRUE
    GROUP BY g.id, pg.product_id, pg.min_select_override, pg.max_select_override, pg.active_override, pg.sort_order_override, o.id
    ORDER BY pg.product_id, COALESCE(pg.sort_order_override, g.sort_order), o.sort_order`,
    [restaurantId, productIds?.length ? productIds : null]
  );
  const groups = new Map<string, Record<string, unknown>>();
  for (const row of result.rows) {
    let group = groups.get(row.group_id);
    if (!group) {
      group = {
        id: row.group_id,
        product_id: row.product_id,
        name: row.group_name,
        min_select: row.min_select,
        max_select: row.max_select,
        active: row.group_active,
        sort_order: row.group_order,
        options: [],
      };
      groups.set(row.group_id, group);
    }
    if (row.option_id) {
      (group.options as Array<Record<string, unknown>>).push({
        id: row.option_id,
        name: row.option_name,
        price_delta: Number(row.price_delta),
        active: row.option_active,
        sort_order: row.option_order,
        ingredients: row.ingredients,
      });
    }
  }
  return [...groups.values()];
}

export async function getKioskMenuConfig(restaurantId: string) {
  const [settings, categories, products, groups, ingredients] = await Promise.all([
    getKioskSettings(restaurantId),
    categoriesForRestaurant(restaurantId),
    pool.query(
      `SELECT p.id, p.name, p.code, p.category_id, c.name as category, c.display_name as category_display_name, p.price, p.active,
              COALESCE(mi.visible, FALSE) AS kiosk_visible,
              COALESCE(mi.sort_order, 0) AS kiosk_sort_order,
              COALESCE(mi.description, '') AS kiosk_description
       FROM products p
       LEFT JOIN kiosk_menu_items mi
         ON mi.product_id = p.id AND mi.restaurant_id = p.restaurant_id
       LEFT JOIN categories c
         ON c.id = p.category_id AND c.restaurant_id = p.restaurant_id
       WHERE p.restaurant_id = $1
       ORDER BY c.sort_order NULLS LAST, c.name NULLS LAST, COALESCE(mi.sort_order, 0), p.name`,
      [restaurantId]
    ),
    modifierGroupsForRestaurant(restaurantId),
    pool.query(
      `SELECT id, name, unit, active FROM ingredients
       WHERE restaurant_id = $1 ORDER BY name`,
      [restaurantId]
    ),
  ]);
  return {
    settings,
    categories,
    products: products.rows.map((row) => ({
      ...row,
      price: Number(row.price),
      kiosk_visible: row.kiosk_visible,
      kiosk_sort_order: row.kiosk_sort_order,
    })),
    modifier_groups: groups,
    ingredients: ingredients.rows,
  };
}

export async function updateKioskMenu(
  restaurantId: string,
  staffId: string,
  data: {
    categories: Array<{ category_key: string; display_name: string; visible: boolean; sort_order: number }>;
    items: Array<{ product_id: string; visible: boolean; sort_order: number; description: string }>;
  },
) {
  await transaction(async (client) => {
    const productIds = data.items.map((item) => item.product_id);
    if (productIds.length) {
      const products = await client.query(
        'SELECT id FROM products WHERE restaurant_id = $1 AND id = ANY($2::uuid[])',
        [restaurantId, productIds]
      );
      if (products.rowCount !== productIds.length) {
        throw new AppError('One or more products are not in this restaurant', 404);
      }
    }

    // Update categories in the new categories table
    for (const category of data.categories) {
      await client.query(
        `INSERT INTO categories (restaurant_id, name, display_name, visible, sort_order, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (restaurant_id, lower(name)) DO UPDATE SET
           display_name = EXCLUDED.display_name,
           visible = EXCLUDED.visible,
           sort_order = EXCLUDED.sort_order,
           updated_at = NOW()`,
        [restaurantId, category.category_key, category.display_name, category.visible, category.sort_order]
      );
    }

    // Also update kiosk_menu_categories for backward compatibility
    for (const category of data.categories) {
      await client.query(
        `INSERT INTO kiosk_menu_categories
           (restaurant_id, category_key, display_name, visible, sort_order, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (restaurant_id, category_key) DO UPDATE SET
           display_name = EXCLUDED.display_name,
           visible = EXCLUDED.visible,
           sort_order = EXCLUDED.sort_order,
           updated_at = NOW()`,
        [restaurantId, category.category_key, category.display_name, category.visible, category.sort_order]
      );
    }

    for (const item of data.items) {
      await client.query(
        `INSERT INTO kiosk_menu_items
           (restaurant_id, product_id, visible, sort_order, description, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (restaurant_id, product_id) DO UPDATE SET
           visible = EXCLUDED.visible,
           sort_order = EXCLUDED.sort_order,
           description = EXCLUDED.description,
           updated_at = NOW()`,
        [restaurantId, item.product_id, item.visible, item.sort_order, item.description]
      );
    }
    await audit(client, restaurantId, staffId, 'kiosk.menu.updated', null, null, {
      categories: data.categories.length,
      products: data.items.length,
    });
  });
  return getKioskMenuConfig(restaurantId);
}

export async function updateProductModifiers(
  restaurantId: string,
  staffId: string,
  productId: string,
  data: {
    groups: Array<{
      name: string;
      min_select: number;
      max_select: number;
      active: boolean;
      sort_order: number;
      options: Array<{
        name: string;
        price_delta: number;
        active: boolean;
        sort_order: number;
        ingredients: Array<{ ingredient_id: string; quantity_delta: number }>;
      }>;
    }>;
  },
) {
  await transaction(async (client) => {
    const product = await client.query(
      'SELECT id FROM products WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
      [productId, restaurantId]
    );
    if (!product.rowCount) throw new AppError('Product not found', 404);

    // Validate all ingredient IDs belong to this restaurant and are active
    const ingredientIds = [...new Set(
      data.groups.flatMap((group) => group.options.flatMap((option) => option.ingredients.map((item) => item.ingredient_id)))
    )];
    if (ingredientIds.length) {
      const ingredients = await client.query(
        `SELECT id FROM ingredients
         WHERE restaurant_id = $1 AND active = 1 AND id = ANY($2::uuid[])`,
        [restaurantId, ingredientIds]
      );
      if (ingredients.rowCount !== ingredientIds.length) {
        throw new AppError('A modifier ingredient is not active in this restaurant', 404);
      }
    }

    // Get existing attached groups for this product
    const existingGroups = await client.query(
      'SELECT group_id FROM product_modifier_groups WHERE restaurant_id = $1 AND product_id = $2',
      [restaurantId, productId]
    );
    const existingGroupIds = new Set(existingGroups.rows.map((r) => r.group_id));

    // Process each group in the incoming data
    const incomingGroupNames = new Set<string>();
    for (let i = 0; i < data.groups.length; i++) {
      const group = data.groups[i];
      incomingGroupNames.add(group.name);

      // Find or create reusable modifier group by name
      let groupResult = await client.query(
        'SELECT id FROM reusable_modifier_groups WHERE restaurant_id = $1 AND lower(name) = lower($2)',
        [restaurantId, group.name]
      );
      let groupId;
      if (groupResult.rowCount) {
        groupId = groupResult.rows[0].id;
        // Update existing group
        await client.query(
          `UPDATE reusable_modifier_groups SET
             min_select = $1, max_select = $2, active = $3, sort_order = $4, updated_at = NOW()
           WHERE id = $5 AND restaurant_id = $6`,
          [group.min_select, group.max_select, group.active, group.sort_order, groupId, restaurantId]
        );
      } else {
        // Create new reusable group
        groupId = randomUUID();
        await client.query(
          `INSERT INTO reusable_modifier_groups (id, restaurant_id, name, min_select, max_select, active, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [groupId, restaurantId, group.name, group.min_select, group.max_select, group.active, group.sort_order]
        );
      }

      // Attach group to product with overrides
      await client.query(
        `INSERT INTO product_modifier_groups (restaurant_id, product_id, group_id, min_select_override, max_select_override, active_override, sort_order_override)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (restaurant_id, product_id, group_id) DO UPDATE SET
           min_select_override = $4,
           max_select_override = $5,
           active_override = $6,
           sort_order_override = $7`,
        [restaurantId, productId, groupId, group.min_select, group.max_select, group.active, group.sort_order]
      );

      // Process options for this group
      for (let j = 0; j < group.options.length; j++) {
        const option = group.options[j];

        // Find or create reusable option by name within the group
        let optionResult = await client.query(
          'SELECT id FROM reusable_modifier_options WHERE restaurant_id = $1 AND group_id = $2 AND lower(name) = lower($3)',
          [restaurantId, groupId, option.name]
        );
        let optionId;
        if (optionResult.rowCount) {
          optionId = optionResult.rows[0].id;
          // Update existing option
          await client.query(
            `UPDATE reusable_modifier_options SET
               price_delta = $1, active = $2, sort_order = $3, updated_at = NOW()
             WHERE id = $4 AND restaurant_id = $5`,
            [option.price_delta, option.active, option.sort_order, optionId, restaurantId]
          );
        } else {
          optionId = randomUUID();
          await client.query(
            `INSERT INTO reusable_modifier_options (id, restaurant_id, group_id, name, price_delta, active, sort_order)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [optionId, restaurantId, groupId, option.name, option.price_delta, option.active, option.sort_order]
          );
        }

        // Process ingredient effects for this option
        for (const ingredient of option.ingredients) {
          await client.query(
            `INSERT INTO reusable_modifier_option_ingredients (restaurant_id, option_id, ingredient_id, quantity_delta)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (restaurant_id, option_id, ingredient_id) DO UPDATE SET quantity_delta = $4`,
            [restaurantId, optionId, ingredient.ingredient_id, ingredient.quantity_delta]
          );
        }
      }

      // Remove options that are no longer in this group (optional - keep for history)
      // We don't delete them to preserve historical data
    }

    // Detach groups that are no longer associated with this product
    // But only if they are not used by other products
    for (const existingGroupId of existingGroupIds) {
      if (!data.groups.some((g) => {
        return false;
      })) {
        const usage = await client.query(
          'SELECT COUNT(*) FROM product_modifier_groups WHERE restaurant_id = $1 AND group_id = $2 AND product_id != $3',
          [restaurantId, existingGroupId, productId]
        );
        if (parseInt(usage.rows[0].count, 10) === 0) {
          await client.query(
            'DELETE FROM product_modifier_groups WHERE restaurant_id = $1 AND product_id = $2 AND group_id = $3',
            [restaurantId, productId, existingGroupId]
          );
        }
      }
    }

    await audit(client, restaurantId, staffId, 'kiosk.modifiers.updated', productId, null, {
      groups: data.groups.length,
    });
  });
  return modifierGroupsForRestaurant(restaurantId, [productId]);
}

export async function getKioskMenu(restaurantId: string) {
  const settings = await getKioskSettings(restaurantId);
  if (!settings.enabled) return { enabled: false, categories: [], products: [] };

  const [categories, products, recipes, modifierGroups] = await Promise.all([
    categoriesForRestaurant(restaurantId),
    pool.query(
      `SELECT p.id, p.name, p.code, p.category_id, c.name as category, c.display_name as category_display_name, p.price,
              mi.description, mi.sort_order
       FROM products p
       JOIN kiosk_menu_items mi
         ON mi.product_id = p.id AND mi.restaurant_id = p.restaurant_id AND mi.visible = TRUE
       LEFT JOIN categories c
         ON c.id = p.category_id AND c.restaurant_id = p.restaurant_id
       WHERE p.restaurant_id = $1 AND p.active = 1 AND mi.visible = TRUE
         AND COALESCE(c.active, TRUE) = TRUE
       ORDER BY COALESCE(c.sort_order, 10000), c.name, mi.sort_order, p.name`,
      [restaurantId]
    ),
    pool.query(
      `SELECT p.id AS product_id, r.ingredient_id, r.quantity,
              i.qty AS stock, i.id AS matched_ingredient_id, i.active AS ingredient_active
       FROM products p
       JOIN kiosk_menu_items mi
         ON mi.product_id = p.id AND mi.restaurant_id = p.restaurant_id AND mi.visible = TRUE
       JOIN recipes r ON r.product_id = p.id
       LEFT JOIN ingredients i ON i.id = r.ingredient_id AND i.restaurant_id = $1
       WHERE p.restaurant_id = $1 AND p.active = 1`,
      [restaurantId]
    ),
    modifierGroupsForRestaurant(restaurantId),
  ]);

  const recipeAvailability = new Map<string, { hasRecipe: boolean; available: boolean }>();
  const needed = new Map<string, Map<string, number>>();
  for (const row of recipes.rows) {
    const product = recipeAvailability.get(row.product_id) || { hasRecipe: false, available: true };
    product.hasRecipe = true;
    if (!row.matched_ingredient_id || row.ingredient_active !== 1) product.available = false;
    recipeAvailability.set(row.product_id, product);
    if (!row.matched_ingredient_id || row.ingredient_active !== 1) continue;
    const ingredients = needed.get(row.product_id) || new Map<string, number>();
    ingredients.set(row.ingredient_id, (ingredients.get(row.ingredient_id) || 0) + Number(row.quantity));
    needed.set(row.product_id, ingredients);
  }
  const stockByProduct = new Map<string, Map<string, number>>();
  for (const row of recipes.rows) {
    const stock = stockByProduct.get(row.product_id) || new Map<string, number>();
    stock.set(row.ingredient_id, Number(row.stock));
    stockByProduct.set(row.product_id, stock);
  }
  for (const [productId, product] of recipeAvailability) {
    const ingredientNeeds = needed.get(productId) || new Map();
    const stock = stockByProduct.get(productId) || new Map();
    for (const [ingredientId, quantity] of ingredientNeeds) {
      if ((stock.get(ingredientId) || 0) < quantity) product.available = false;
    }
  }

  // Build categories from products that have kiosk availability
  const categoryMap = new Map<string, { category_key: string; display_name: string; sort_order: number }>();
  for (const product of products.rows) {
    if (product.category_id) {
      const catKey = product.category;
      if (!categoryMap.has(catKey)) {
        categoryMap.set(catKey, {
          category_key: catKey,
          display_name: product.category_display_name || catKey,
          sort_order: 0,
        });
      }
    }
  }

  // Merge with actual categories table data for display_name and sort_order
  const finalCategories = [];
  for (const category of categories) {
    if (categoryMap.has(category.category_key)) {
      finalCategories.push({
        category_key: category.category_key,
        display_name: category.display_name,
        visible: category.visible,
        sort_order: category.sort_order,
      });
    }
  }

  const groupsByProduct = new Map<string, unknown[]>();
  for (const group of modifierGroups) {
    if (!group.active) continue;
    const list = groupsByProduct.get(String(group.product_id)) || [];
    list.push({
      ...group,
      options: (group.options as Array<Record<string, unknown>>).filter((option) => option.active),
    });
    groupsByProduct.set(String(group.product_id), list);
  }
  return {
    enabled: true,
    categories: finalCategories,
    products: products.rows.map((product) => ({
      ...product,
      price: Number(product.price),
      available: recipeAvailability.get(product.id)?.available === true,
      modifier_groups: groupsByProduct.get(product.id) || [],
    })),
  };
}

export async function listKioskOrders(restaurantId: string) {
  const sales = await pool.query(
    `SELECT id, restaurant_id, staff_id, status, total, paid, date, created_at,
            source, source_device_id, kiosk_order_code, fulfillment_status,
            fulfillment_updated_at, fulfilled_by
     FROM sales
     WHERE restaurant_id = $1 AND source = 'kiosk'
     ORDER BY created_at DESC`,
    [restaurantId]
  );
  if (!sales.rowCount) return [];
  const lines = await pool.query(
    `SELECT id, sale_id, product_id, product_name, qty, unit_price, line_total,
            modifier_snapshot, recipe_snapshot
     FROM sale_lines
     WHERE sale_id = ANY($1::uuid[])
     ORDER BY created_at`,
    [sales.rows.map((s) => s.id)]
  );
  const linesBySale = new Map<string, typeof lines.rows>();
  for (const line of lines.rows) {
    const list = linesBySale.get(line.sale_id) || [];
    list.push(line);
    linesBySale.set(line.sale_id, list);
  }
  const result = sales.rows.map((sale) => ({
    ...sale,
    lines: linesBySale.get(sale.id) || [],
  }));
  return result;
}

export async function getDeviceOrder(deviceId: string, restaurantId: string, saleId: string) {
  const result = await pool.query(
    `SELECT s.*, sl.id as line_id, sl.product_id, sl.product_name, sl.qty, sl.unit_price, sl.line_total, sl.modifier_snapshot
     FROM sales s
     LEFT JOIN sale_lines sl ON sl.sale_id = s.id
     WHERE s.id = $1 AND s.restaurant_id = $2 AND s.source = 'kiosk' AND s.source_device_id = $3`,
    [saleId, restaurantId, deviceId]
  );
  if (!result.rowCount) return null;
  const sale = result.rows[0];
  const lines: Array<{
    id: string;
    product_id: string;
    product_name: string;
    qty: number;
    unit_price: number;
    line_total: number;
    modifier_snapshot: unknown;
  }> = [];
  for (const r of result.rows) {
    if (r.line_id) {
      lines.push({
        id: r.line_id,
        product_id: r.product_id,
        product_name: r.product_name,
        qty: r.qty,
        unit_price: r.unit_price,
        line_total: r.line_total,
        modifier_snapshot: r.modifier_snapshot,
      });
    }
  }
  return { ...sale, lines };
}

export async function updateKioskFulfillment(restaurantId: string, staffId: string, saleId: string, status: 'queued' | 'ready' | 'completed') {
  await transaction(async (client) => {
    const sale = await client.query(
      'SELECT id FROM sales WHERE id = $1 AND restaurant_id = $2 AND source = \'kiosk\' FOR UPDATE',
      [saleId, restaurantId]
    );
    if (!sale.rowCount) throw new AppError('Kiosk order not found', 404);
    if (!['queued', 'ready', 'completed'].includes(status)) throw new AppError('Invalid fulfillment status', 400);
    await client.query(
      `UPDATE sales SET fulfillment_status = $1, fulfillment_updated_at = NOW(), fulfilled_by = $2 WHERE id = $3 AND restaurant_id = $4`,
      [status, staffId, saleId, restaurantId]
    );
    await audit(client, restaurantId, staffId, 'kiosk.fulfillment.updated', saleId, null, { status });
  });
  return getDeviceOrder('', restaurantId, saleId);
}

export async function getKioskDeviceConfig(deviceId: string, restaurantId: string) {
  const device = await pool.query(
    `SELECT d.*, r.name as restaurant_name
     FROM kiosk_devices d
     JOIN restaurants r ON r.id = d.restaurant_id
     WHERE d.id = $1 AND d.restaurant_id = $2`,
    [deviceId, restaurantId]
  );
  if (!device.rowCount) return null;
  const d = device.rows[0];
  const settings = await getKioskSettings(restaurantId);
  return {
    restaurant: { id: d.restaurant_id, name: d.restaurant_name },
    device: { id: d.id, name: d.name, credential_version: d.credential_version, status: d.status },
    settings: {
      enabled: settings.enabled,
      payment_mode: settings.payment_mode,
      idle_timeout_seconds: settings.idle_timeout_seconds,
      pickup_instructions: settings.pickup_instructions,
      welcome_message: settings.welcome_message,
    },
  };
}

export async function unpairKioskDevice(deviceId: string, restaurantId: string) {
  await transaction(async (client) => {
    await client.query(
      'UPDATE kiosk_devices SET status = \'revoked\' WHERE id = $1 AND restaurant_id = $2',
      [deviceId, restaurantId]
    );
    await audit(client, restaurantId, null, 'kiosk.device.unpaired', deviceId, null, null);
  });
}

export async function getKioskSettings(restaurantId: string) {
  const result = await pool.query(
    'SELECT * FROM kiosk_settings WHERE restaurant_id = $1',
    [restaurantId]
  );
  if (!result.rowCount) {
    return {
      enabled: false,
      payment_mode: 'pay_at_counter',
      idle_timeout_seconds: 120,
      pickup_instructions: 'Pay at the counter and collect your order when it is ready.',
      welcome_message: '',
    };
  }
  return result.rows[0];
}

export async function updateKioskSettings(restaurantId: string, staffId: string, data: {
  enabled?: boolean;
  payment_mode?: string;
  idle_timeout_seconds?: number;
  pickup_instructions?: string;
  welcome_message?: string;
}) {
  await transaction(async (client) => {
    await client.query(
      `INSERT INTO kiosk_settings (restaurant_id, enabled, payment_mode, idle_timeout_seconds, pickup_instructions, welcome_message, updated_at, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, NOW(), $7)
       ON CONFLICT (restaurant_id) DO UPDATE SET
         enabled = EXCLUDED.enabled,
         payment_mode = EXCLUDED.payment_mode,
         idle_timeout_seconds = EXCLUDED.idle_timeout_seconds,
         pickup_instructions = EXCLUDED.pickup_instructions,
         welcome_message = EXCLUDED.welcome_message,
         updated_at = NOW(),
         updated_by = EXCLUDED.updated_by`,
      [restaurantId, data.enabled ?? false, data.payment_mode ?? 'pay_at_counter', data.idle_timeout_seconds ?? 120, data.pickup_instructions ?? 'Pay at the counter and collect your order when it is ready.', data.welcome_message ?? '', staffId]
    );
    await audit(client, restaurantId, staffId, 'kiosk.settings.updated', null, null, data);
  });
  return getKioskSettings(restaurantId);
}

export async function updateKioskDevice(restaurantId: string, staffId: string, deviceId: string, data: { name?: string; status?: 'active' | 'disabled' | 'revoked' }) {
  await transaction(async (client) => {
    const result = await client.query(
      `UPDATE kiosk_devices SET
         name = COALESCE($1, name),
         status = COALESCE($2, status)
       WHERE id = $3 AND restaurant_id = $4
       RETURNING *`,
      [data.name ?? null, data.status ?? null, deviceId, restaurantId]
    );
    if (!result.rowCount) throw new AppError('Device not found', 404);
    await audit(client, restaurantId, staffId, 'kiosk.device.updated', deviceId, null, data);
    return result.rows[0];
  });
}

export async function revokeKioskDevice(restaurantId: string, staffId: string, deviceId: string) {
  await transaction(async (client) => {
    const result = await client.query(
      `UPDATE kiosk_devices SET status = 'revoked' WHERE id = $1 AND restaurant_id = $2 RETURNING *`,
      [deviceId, restaurantId]
    );
    if (!result.rowCount) throw new AppError('Device not found', 404);
    await audit(client, restaurantId, staffId, 'kiosk.device.revoked', deviceId, null, null);
  });
}
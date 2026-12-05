import { PoolClient } from 'pg';
import { pool } from '../config/db.js';
import { AppError } from '../middleware/error.js';

async function ensureOwnerOrManager(restaurantId: string, staffId: string, client: PoolClient) {
  const result = await client.query(
    'SELECT role FROM staff WHERE id = $1 AND restaurant_id = $2',
    [staffId, restaurantId]
  );
  if (!result.rowCount || !['owner', 'manager'].includes(result.rows[0].role)) {
    throw new AppError('Only owners and managers can manage modifier groups', 403);
  }
}

async function ensureOwner(restaurantId: string, staffId: string, client: PoolClient) {
  const result = await client.query(
    'SELECT role FROM staff WHERE id = $1 AND restaurant_id = $2',
    [staffId, restaurantId]
  );
  if (!result.rowCount || result.rows[0].role !== 'owner') {
    throw new AppError('Only the restaurant owner can perform this action', 403);
  }
}

export async function getReusableModifierGroups(restaurantId: string, activeOnly = false) {
  const query = activeOnly
    ? 'SELECT * FROM reusable_modifier_groups WHERE restaurant_id = $1 AND active = TRUE ORDER BY sort_order, name'
    : 'SELECT * FROM reusable_modifier_groups WHERE restaurant_id = $1 ORDER BY sort_order, name';
  const result = await pool.query(query, [restaurantId]);
  return result.rows;
}

export async function getReusableModifierGroup(restaurantId: string, groupId: string) {
  const result = await pool.query(
    'SELECT * FROM reusable_modifier_groups WHERE id = $1 AND restaurant_id = $2',
    [groupId, restaurantId]
  );
  return result.rows[0] || null;
}

export async function getReusableModifierOptions(restaurantId: string, groupId: string, activeOnly = false) {
  const query = activeOnly
    ? 'SELECT * FROM reusable_modifier_options WHERE group_id = $1 AND restaurant_id = $2 AND active = TRUE ORDER BY sort_order, name'
    : 'SELECT * FROM reusable_modifier_options WHERE group_id = $1 AND restaurant_id = $2 ORDER BY sort_order, name';
  const result = await pool.query(query, [groupId, restaurantId]);
  return result.rows;
}

export async function getReusableModifierOptionIngredients(restaurantId: string, optionId: string) {
  const result = await pool.query(
    `SELECT e.*, i.name, i.unit
     FROM reusable_modifier_option_ingredients e
     JOIN ingredients i ON i.id = e.ingredient_id AND i.restaurant_id = e.restaurant_id
     WHERE e.restaurant_id = $1 AND e.option_id = $2`,
    [restaurantId, optionId]
  );
  return result.rows;
}

export async function createReusableModifierGroup(input: {
  restaurantId: string;
  staffId: string;
  name: string;
  description?: string;
  minSelect?: number;
  maxSelect?: number;
  active?: boolean;
  sortOrder?: number;
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await ensureOwnerOrManager(input.restaurantId, input.staffId, client);

    const result = await client.query(
      `INSERT INTO reusable_modifier_groups (restaurant_id, name, description, min_select, max_select, active, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        input.restaurantId,
        input.name,
        input.description ?? null,
        input.minSelect ?? 0,
        input.maxSelect ?? 1,
        input.active ?? true,
        input.sortOrder ?? 0,
      ]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function updateReusableModifierGroup(input: {
  restaurantId: string;
  staffId: string;
  groupId: string;
  name?: string;
  description?: string;
  minSelect?: number;
  maxSelect?: number;
  active?: boolean;
  sortOrder?: number;
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await ensureOwnerOrManager(input.restaurantId, input.staffId, client);

    const current = await client.query(
      'SELECT * FROM reusable_modifier_groups WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
      [input.groupId, input.restaurantId]
    );
    if (!current.rowCount) throw new AppError('Modifier group not found', 404);

    // Validate min/max if provided
    const newMinSelect = input.minSelect ?? current.rows[0].min_select;
    const newMaxSelect = input.maxSelect ?? current.rows[0].max_select;
    if (newMaxSelect < newMinSelect) {
      throw new AppError('Maximum selections must be greater than or equal to minimum selections', 400);
    }

    const result = await client.query(
      `UPDATE reusable_modifier_groups SET
         name = COALESCE($1, name),
         description = COALESCE($2, description),
         min_select = COALESCE($3, min_select),
         max_select = COALESCE($4, max_select),
         active = COALESCE($5, active),
         sort_order = COALESCE($6, sort_order),
         updated_at = NOW()
       WHERE id = $7 AND restaurant_id = $8 RETURNING *`,
      [
        input.name ?? null,
        input.description ?? null,
        input.minSelect ?? null,
        input.maxSelect ?? null,
        input.active ?? null,
        input.sortOrder ?? null,
        input.groupId,
        input.restaurantId,
      ]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteReusableModifierGroup(input: {
  restaurantId: string;
  staffId: string;
  groupId: string;
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await ensureOwnerOrManager(input.restaurantId, input.staffId, client);

    const current = await client.query(
      'SELECT * FROM reusable_modifier_groups WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
      [input.groupId, input.restaurantId]
    );
    if (!current.rowCount) throw new AppError('Modifier group not found', 404);

    // Check if group is attached to any products
    const attachedResult = await client.query(
      'SELECT COUNT(*) FROM product_modifier_groups WHERE group_id = $1 AND restaurant_id = $2',
      [input.groupId, input.restaurantId]
    );
    if (parseInt(attachedResult.rows[0].count, 10) > 0) {
      throw new AppError('Cannot delete a modifier group that is attached to products. Detach first.', 409);
    }

    await client.query(
      'DELETE FROM reusable_modifier_groups WHERE id = $1 AND restaurant_id = $2',
      [input.groupId, input.restaurantId]
    );

    await client.query('COMMIT');
    return { deleted: true };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function createReusableModifierOption(input: {
  restaurantId: string;
  staffId: string;
  groupId: string;
  name: string;
  priceDelta?: number;
  active?: boolean;
  sortOrder?: number;
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await ensureOwnerOrManager(input.restaurantId, input.staffId, client);

    const group = await client.query(
      'SELECT * FROM reusable_modifier_groups WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
      [input.groupId, input.restaurantId]
    );
    if (!group.rowCount) throw new AppError('Modifier group not found', 404);

    const result = await client.query(
      `INSERT INTO reusable_modifier_options (restaurant_id, group_id, name, price_delta, active, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        input.restaurantId,
        input.groupId,
        input.name,
        input.priceDelta ?? 0,
        input.active ?? true,
        input.sortOrder ?? 0,
      ]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function updateReusableModifierOption(input: {
  restaurantId: string;
  staffId: string;
  optionId: string;
  name?: string;
  priceDelta?: number;
  active?: boolean;
  sortOrder?: number;
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await ensureOwnerOrManager(input.restaurantId, input.staffId, client);

    const current = await client.query(
      'SELECT * FROM reusable_modifier_options WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
      [input.optionId, input.restaurantId]
    );
    if (!current.rowCount) throw new AppError('Modifier option not found', 404);

    const result = await client.query(
      `UPDATE reusable_modifier_options SET
         name = COALESCE($1, name),
         price_delta = COALESCE($2, price_delta),
         active = COALESCE($3, active),
         sort_order = COALESCE($4, sort_order),
         updated_at = NOW()
       WHERE id = $5 AND restaurant_id = $6 RETURNING *`,
      [
        input.name ?? null,
        input.priceDelta ?? null,
        input.active ?? null,
        input.sortOrder ?? null,
        input.optionId,
        input.restaurantId,
      ]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteReusableModifierOption(input: {
  restaurantId: string;
  staffId: string;
  optionId: string;
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await ensureOwnerOrManager(input.restaurantId, input.staffId, client);

    const current = await client.query(
      'SELECT * FROM reusable_modifier_options WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
      [input.optionId, input.restaurantId]
    );
    if (!current.rowCount) throw new AppError('Modifier option not found', 404);

    await client.query(
      'DELETE FROM reusable_modifier_options WHERE id = $1 AND restaurant_id = $2',
      [input.optionId, input.restaurantId]
    );

    await client.query('COMMIT');
    return { deleted: true };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function addReusableModifierOptionIngredient(input: {
  restaurantId: string;
  staffId: string;
  optionId: string;
  ingredientId: string;
  quantityDelta: number;
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await ensureOwnerOrManager(input.restaurantId, input.staffId, client);

    const option = await client.query(
      'SELECT * FROM reusable_modifier_options WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
      [input.optionId, input.restaurantId]
    );
    if (!option.rowCount) throw new AppError('Modifier option not found', 404);

    const ingredient = await client.query(
      'SELECT * FROM ingredients WHERE id = $1 AND restaurant_id = $2 AND active = 1',
      [input.ingredientId, input.restaurantId]
    );
    if (!ingredient.rowCount) throw new AppError('Ingredient not found or inactive', 404);

    await client.query(
      `INSERT INTO reusable_modifier_option_ingredients (restaurant_id, option_id, ingredient_id, quantity_delta)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (restaurant_id, option_id, ingredient_id) DO UPDATE SET quantity_delta = $4`,
      [input.restaurantId, input.optionId, input.ingredientId, input.quantityDelta]
    );

    await client.query('COMMIT');
    return { success: true };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function removeReusableModifierOptionIngredient(input: {
  restaurantId: string;
  staffId: string;
  optionId: string;
  ingredientId: string;
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await ensureOwnerOrManager(input.restaurantId, input.staffId, client);

    await client.query(
      'DELETE FROM reusable_modifier_option_ingredients WHERE restaurant_id = $1 AND option_id = $2 AND ingredient_id = $3',
      [input.restaurantId, input.optionId, input.ingredientId]
    );

    await client.query('COMMIT');
    return { deleted: true };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function attachModifierGroupToProduct(input: {
  restaurantId: string;
  staffId: string;
  productId: string;
  groupId: string;
  minSelectOverride?: number;
  maxSelectOverride?: number;
  activeOverride?: boolean;
  sortOrderOverride?: number;
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await ensureOwnerOrManager(input.restaurantId, input.staffId, client);

    const product = await client.query(
      'SELECT * FROM products WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
      [input.productId, input.restaurantId]
    );
    if (!product.rowCount) throw new AppError('Product not found', 404);

    const group = await client.query(
      'SELECT * FROM reusable_modifier_groups WHERE id = $1 AND restaurant_id = $2',
      [input.groupId, input.restaurantId]
    );
    if (!group.rowCount) throw new AppError('Modifier group not found', 404);

    await client.query(
      `INSERT INTO product_modifier_groups (restaurant_id, product_id, group_id, min_select_override, max_select_override, active_override, sort_order_override)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (restaurant_id, product_id, group_id) DO UPDATE SET
         min_select_override = $4,
         max_select_override = $5,
         active_override = $6,
         sort_order_override = $7`,
      [
        input.restaurantId,
        input.productId,
        input.groupId,
        input.minSelectOverride ?? null,
        input.maxSelectOverride ?? null,
        input.activeOverride ?? null,
        input.sortOrderOverride ?? null,
      ]
    );

    await client.query('COMMIT');
    return { success: true };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function detachModifierGroupFromProduct(input: {
  restaurantId: string;
  staffId: string;
  productId: string;
  groupId: string;
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await ensureOwnerOrManager(input.restaurantId, input.staffId, client);

    await client.query(
      'DELETE FROM product_modifier_groups WHERE restaurant_id = $1 AND product_id = $2 AND group_id = $3',
      [input.restaurantId, input.productId, input.groupId]
    );

    await client.query('COMMIT');
    return { deleted: true };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function getProductModifierGroups(restaurantId: string, productId: string, activeOnly = false) {
  let query = `
    SELECT g.*, pg.min_select_override, pg.max_select_override, pg.active_override, pg.sort_order_override
    FROM reusable_modifier_groups g
    JOIN product_modifier_groups pg ON pg.group_id = g.id AND pg.restaurant_id = g.restaurant_id
    WHERE pg.restaurant_id = $1 AND pg.product_id = $2
  `;
  if (activeOnly) {
    query += ' AND g.active = TRUE AND (pg.active_override IS NULL OR pg.active_override = TRUE)';
  }
  query += ' ORDER BY COALESCE(pg.sort_order_override, g.sort_order), g.name';

  const result = await pool.query(query, [restaurantId, productId]);

  // For each group, fetch options with ingredients
  for (const group of result.rows) {
    const options = await pool.query(
      `SELECT o.*,
              COALESCE(json_agg(
                json_build_object(
                  'ingredient_id', i.id,
                  'ingredient_name', i.name,
                  'unit', i.unit,
                  'quantity_delta', e.quantity_delta
                )
              ) FILTER (WHERE e.ingredient_id IS NOT NULL), '[]') AS ingredients
       FROM reusable_modifier_options o
       LEFT JOIN reusable_modifier_option_ingredients e
         ON e.restaurant_id = $1 AND e.option_id = o.id
       LEFT JOIN ingredients i
         ON i.id = e.ingredient_id AND i.restaurant_id = $1
       WHERE o.restaurant_id = $1 AND o.group_id = $2
       ${activeOnly ? 'AND o.active = TRUE' : ''}
       GROUP BY o.id
       ORDER BY o.sort_order, o.name`,
      [restaurantId, group.id]
    );
    group.options = options.rows;
  }

  return result.rows;
}
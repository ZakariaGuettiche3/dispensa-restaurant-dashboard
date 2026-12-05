import { PoolClient } from 'pg';
import { pool } from '../config/db.js';
import { AppError } from '../middleware/error.js';

async function ensureOwner(restaurantId: string, staffId: string, client: PoolClient) {
  const result = await client.query(
    'SELECT role FROM staff WHERE id = $1 AND restaurant_id = $2',
    [staffId, restaurantId]
  );
  if (!result.rowCount || result.rows[0].role !== 'owner') {
    throw new AppError('Only the restaurant owner can manage categories', 403);
  }
}

export async function getBusinessTypes() {
  const result = await pool.query(
    'SELECT id, name, description, icon, sort_order FROM business_types WHERE active = TRUE ORDER BY sort_order, name'
  );
  return result.rows;
}

export async function getCategoryTemplates(businessTypeId: string) {
  const result = await pool.query(
    'SELECT category_name, sort_order FROM business_type_category_templates WHERE business_type_id = $1 ORDER BY sort_order',
    [businessTypeId]
  );
  return result.rows.map((row) => row.category_name);
}

export async function getCategories(restaurantId: string, _activeOnly = false) {
  const query = 'SELECT * FROM categories WHERE restaurant_id = $1 ORDER BY name';
  const result = await pool.query(query, [restaurantId]);
  return result.rows;
}

export async function getCategory(restaurantId: string, categoryId: string) {
  const result = await pool.query(
    'SELECT * FROM categories WHERE id = $1 AND restaurant_id = $2',
    [categoryId, restaurantId]
  );
  return result.rows[0] || null;
}

export async function createCategory(input: {
  restaurantId: string;
  staffId: string;
  name: string;
  displayName?: string;
  description?: string;
  imageUrl?: string;
}) {
  return pool.query('BEGIN').then(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await ensureOwner(input.restaurantId, input.staffId, client);

      const displayName = input.displayName ?? input.name;
      const result = await client.query(
        `INSERT INTO categories (restaurant_id, name, display_name, description, image_url)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [input.restaurantId, input.name, displayName, input.description ?? null, input.imageUrl ?? null]
      );

      await client.query('COMMIT');
      return result.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  });
}

export async function updateCategory(input: {
  restaurantId: string;
  staffId: string;
  categoryId: string;
  name?: string;
  displayName?: string;
  description?: string;
  imageUrl?: string;
}) {
  return pool.query('BEGIN').then(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await ensureOwner(input.restaurantId, input.staffId, client);

      const current = await client.query(
        'SELECT * FROM categories WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
        [input.categoryId, input.restaurantId]
      );
      if (!current.rowCount) throw new AppError('Category not found', 404);

      const before = current.rows[0];
      const result = await client.query(
        `UPDATE categories SET
           name = COALESCE($1, name),
           display_name = COALESCE($2, display_name),
           description = COALESCE($3, description),
           image_url = COALESCE($4, image_url),
           updated_at = NOW()
         WHERE id = $5 AND restaurant_id = $6 RETURNING *`,
        [
          input.name ?? null,
          input.displayName ?? null,
          input.description ?? null,
          input.imageUrl ?? null,
          input.categoryId,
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
  });
}

export async function deleteCategory(input: {
  restaurantId: string;
  staffId: string;
  categoryId: string;
}) {
  return pool.query('BEGIN').then(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await ensureOwner(input.restaurantId, input.staffId, client);

      const current = await client.query(
        'SELECT * FROM categories WHERE id = $1 AND restaurant_id = $2 FOR UPDATE',
        [input.categoryId, input.restaurantId]
      );
      if (!current.rowCount) throw new AppError('Category not found', 404);

      // Check if category has products
      const productsResult = await client.query(
        'SELECT COUNT(*) FROM products WHERE category_id = $1 AND restaurant_id = $2',
        [input.categoryId, input.restaurantId]
      );
      const productCount = parseInt(productsResult.rows[0].count, 10);

      if (productCount > 0) {
        throw new AppError('Category contains products and cannot be deleted. Remove or reassign products first.', 409);
      }

      await client.query(
        'DELETE FROM categories WHERE id = $1 AND restaurant_id = $2',
        [input.categoryId, input.restaurantId]
      );

      await client.query('COMMIT');
      return { deleted: true };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  });
}

export async function applyCategoryTemplate(input: {
  restaurantId: string;
  staffId: string;
  businessTypeId: string;
}) {
  return pool.query('BEGIN').then(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await ensureOwner(input.restaurantId, input.staffId, client);

      // Verify business type exists
      const btResult = await client.query('SELECT id FROM business_types WHERE id = $1 AND active = TRUE', [input.businessTypeId]);
      if (!btResult.rowCount) throw new AppError('Business type not found', 404);

      const templates = await client.query(
        'SELECT category_name, sort_order FROM business_type_category_templates WHERE business_type_id = $1 ORDER BY sort_order',
        [input.businessTypeId]
      );

      const created = [];
      for (const template of templates.rows) {
        const result = await client.query(
          `INSERT INTO categories (restaurant_id, name, display_name)
           VALUES ($1, $2, $2)
           ON CONFLICT (restaurant_id, lower(name)) DO NOTHING
           RETURNING *`,
          [input.restaurantId, template.category_name]
        );
        if (result.rowCount) created.push(result.rows[0]);
      }

      // Update restaurant business_type
      await client.query(
        'UPDATE restaurants SET business_type = $1 WHERE id = $2',
        [input.businessTypeId, input.restaurantId]
      );

      await client.query('COMMIT');
      return { created };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  });
}

export async function getRestaurantBusinessType(restaurantId: string) {
  const result = await pool.query(
    'SELECT bt.* FROM business_types bt JOIN restaurants r ON r.business_type = bt.id WHERE r.id = $1',
    [restaurantId]
  );
  return result.rows[0] || null;
}

export async function setRestaurantBusinessType(input: {
  restaurantId: string;
  staffId: string;
  businessTypeId: string;
}) {
  return pool.query('BEGIN').then(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await ensureOwner(input.restaurantId, input.staffId, client);

      const btResult = await client.query('SELECT id FROM business_types WHERE id = $1 AND active = TRUE', [input.businessTypeId]);
      if (!btResult.rowCount) throw new AppError('Business type not found', 404);

      await client.query(
        'UPDATE restaurants SET business_type = $1 WHERE id = $2',
        [input.businessTypeId, input.restaurantId]
      );

      await client.query('COMMIT');
      return { success: true };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  });
}
import { pool } from '../config/db.js';

export async function createIngredient(data: any) {
  const result = await pool.query(
    `INSERT INTO ingredients
       (restaurant_id, name, code, category, unit, qty, avg_cost, min_qty, tolerance, active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
    [
      data.restaurant_id, data.name, data.code, data.category, data.unit,
      0, 0, data.min_qty ?? 0, data.tolerance ?? 0.5, data.active ?? 1,
    ]
  );
  return result.rows[0];
}

export async function listIngredients(restaurantId: string) {
  const result = await pool.query(
    'SELECT * FROM ingredients WHERE restaurant_id = $1 ORDER BY name ASC',
    [restaurantId]
  );
  return result.rows;
}

export async function getIngredientById(id: string) {
  const result = await pool.query('SELECT * FROM ingredients WHERE id = $1', [id]);
  return result.rows[0];
}

export async function updateIngredient(id: string, data: any) {
  const fields = Object.keys(data);
  if (fields.length === 0) return null;
  const setClause = fields.map((key, i) => `${key} = $${i + 2}`).join(', ');
  const values = [id, ...fields.map((key) => data[key])];
  const result = await pool.query(
    `UPDATE ingredients SET ${setClause} WHERE id = $1 RETURNING *`,
    values
  );
  return result.rows[0];
}

export async function deleteIngredient(id: string) {
  await pool.query('DELETE FROM ingredients WHERE id = $1', [id]);
}

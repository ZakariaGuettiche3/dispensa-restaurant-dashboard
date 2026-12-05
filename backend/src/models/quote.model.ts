import { pool } from '../config/db.js';

export async function createQuote(data: any) {
  const result = await pool.query(
    `INSERT INTO quotes (restaurant_id, supplier_id, ingredient_id, price, date)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [data.restaurant_id, data.supplier_id, data.ingredient_id, data.price, data.date]
  );
  return result.rows[0];
}

export async function listQuotes(restaurantId: string) {
  const result = await pool.query(
    'SELECT * FROM quotes WHERE restaurant_id = $1 ORDER BY date DESC, created_at DESC',
    [restaurantId]
  );
  return result.rows;
}

export async function getQuoteById(id: string) {
  const result = await pool.query('SELECT * FROM quotes WHERE id = $1', [id]);
  return result.rows[0];
}

export async function updateQuote(id: string, data: any) {
  const fields = Object.keys(data);
  if (fields.length === 0) return null;
  const setClause = fields.map((key, i) => `${key} = $${i + 2}`).join(', ');
  const values = [id, ...fields.map((key) => data[key])];
  const result = await pool.query(
    `UPDATE quotes SET ${setClause} WHERE id = $1 RETURNING *`,
    values
  );
  return result.rows[0];
}

export async function deleteQuote(id: string) {
  await pool.query('DELETE FROM quotes WHERE id = $1', [id]);
}

import { pool } from '../config/db.js';

export async function createSale(data: any) {
  const result = await pool.query(
    `INSERT INTO sales (restaurant_id, staff_id, status, total, paid, date)
     VALUES ($1, $2, $3, $4, $5, COALESCE($6, CURRENT_DATE)) RETURNING *`,
    [data.restaurant_id, data.staff_id, data.status, data.total, data.paid, data.date]
  );
  return result.rows[0];
}

export async function listSales(restaurantId: string) {
  const result = await pool.query(
    'SELECT * FROM sales WHERE restaurant_id = $1 ORDER BY date DESC, created_at DESC',
    [restaurantId]
  );
  return result.rows;
}

export async function getSaleById(id: string) {
  const result = await pool.query('SELECT * FROM sales WHERE id = $1', [id]);
  return result.rows[0];
}

export async function updateSale(id: string, data: any) {
  const fields = Object.keys(data);
  if (fields.length === 0) return null;
  const setClause = fields.map((key, i) => `${key} = $${i + 2}`).join(', ');
  const values = [id, ...fields.map((key) => data[key])];
  const result = await pool.query(
    `UPDATE sales SET ${setClause} WHERE id = $1 RETURNING *`,
    values
  );
  return result.rows[0];
}

export async function deleteSale(id: string) {
  await pool.query('DELETE FROM sales WHERE id = $1', [id]);
}

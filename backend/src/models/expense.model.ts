import { pool } from '../config/db.js';

export async function createExpense(data: any) {
  const result = await pool.query(
    `INSERT INTO expenses (restaurant_id, category, amount, date, actor_id, note, file_id, remove_file)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [
      data.restaurant_id, data.category, data.amount, data.date,
      data.actor_id, data.note, data.file_id, data.remove_file ?? 0,
    ]
  );
  return result.rows[0];
}

export async function listExpenses(restaurantId: string) {
  const result = await pool.query(
    'SELECT * FROM expenses WHERE restaurant_id = $1 ORDER BY date DESC, created_at DESC',
    [restaurantId]
  );
  return result.rows;
}

export async function getExpenseById(id: string) {
  const result = await pool.query('SELECT * FROM expenses WHERE id = $1', [id]);
  return result.rows[0];
}

export async function updateExpense(id: string, data: any) {
  const fields = Object.keys(data);
  if (fields.length === 0) return null;
  const setClause = fields.map((key, i) => `${key} = $${i + 2}`).join(', ');
  const values = [id, ...fields.map((key) => data[key])];
  const result = await pool.query(
    `UPDATE expenses SET ${setClause} WHERE id = $1 RETURNING *`,
    values
  );
  return result.rows[0];
}

export async function deleteExpense(id: string) {
  await pool.query('DELETE FROM expenses WHERE id = $1', [id]);
}

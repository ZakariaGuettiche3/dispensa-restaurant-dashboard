import { pool } from '../config/db.js';

export async function createSupplier(data: any) {
  const result = await pool.query(
    `INSERT INTO suppliers (restaurant_id, name, contact, email, phone, active)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [data.restaurant_id, data.name, data.contact, data.email, data.phone, data.active ?? 1]
  );
  return result.rows[0];
}

export async function listSuppliers(restaurantId: string) {
  const result = await pool.query(
    'SELECT * FROM suppliers WHERE restaurant_id = $1 ORDER BY name ASC',
    [restaurantId]
  );
  return result.rows;
}

export async function getSupplierById(id: string) {
  const result = await pool.query('SELECT * FROM suppliers WHERE id = $1', [id]);
  return result.rows[0];
}

export async function updateSupplier(id: string, data: any) {
  const fields = Object.keys(data);
  if (fields.length === 0) return null;
  const setClause = fields.map((key, i) => `${key} = $${i + 2}`).join(', ');
  const values = [id, ...fields.map((key) => data[key])];
  const result = await pool.query(
    `UPDATE suppliers SET ${setClause} WHERE id = $1 RETURNING *`,
    values
  );
  return result.rows[0];
}

export async function deleteSupplier(id: string) {
  return pool.query(
    'UPDATE suppliers SET active = 0 WHERE id = $1 RETURNING *',
    [id]
  ).then((result) => result.rows[0]);
}

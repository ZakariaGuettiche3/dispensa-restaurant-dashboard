import { pool } from '../config/db.js';

export async function createFile(data: any) {
  const result = await pool.query(
    `INSERT INTO files (restaurant_id, name, mime, size, path)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [data.restaurant_id, data.name, data.mime, data.size, data.path]
  );
  return result.rows[0];
}

export async function listFiles(restaurantId: string) {
  const result = await pool.query(
    'SELECT * FROM files WHERE restaurant_id = $1 ORDER BY created_at DESC',
    [restaurantId]
  );
  return result.rows;
}

export async function getFileById(id: string) {
  const result = await pool.query('SELECT * FROM files WHERE id = $1', [id]);
  return result.rows[0];
}

export async function deleteFile(id: string) {
  await pool.query('DELETE FROM files WHERE id = $1', [id]);
}

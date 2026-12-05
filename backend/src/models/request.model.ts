import { pool } from '../config/db.js';

export async function createRequest(data: any) {
  const result = await pool.query(
    `INSERT INTO requests (restaurant_id, kind, ref, status, impact, details, actor_id, date)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [
      data.restaurant_id, data.kind, data.ref, data.status ?? 'pending',
      data.impact ?? 0, data.details ?? {}, data.actor_id, data.date,
    ]
  );
  return result.rows[0];
}

export async function listRequests(restaurantId: string, actorId?: string) {
  const params: string[] = [restaurantId];
  const actorFilter = actorId ? ' AND actor_id = $2' : '';
  if (actorId) params.push(actorId);
  const result = await pool.query(
    `SELECT * FROM requests WHERE restaurant_id = $1${actorFilter} ORDER BY created_at DESC`,
    params
  );
  return result.rows;
}

export async function getRequestById(id: string) {
  const result = await pool.query('SELECT * FROM requests WHERE id = $1', [id]);
  return result.rows[0];
}

export async function updateRequestStatus(id: string, status: string) {
  const result = await pool.query(
    'UPDATE requests SET status = $1 WHERE id = $2 RETURNING *',
    [status, id]
  );
  return result.rows[0];
}

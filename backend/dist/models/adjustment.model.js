import { pool } from '../config/db.js';
export async function createAdjustment(data) {
    const result = await pool.query(`INSERT INTO adjustments (restaurant_id, sale_id, line_id, kind, amount, impact)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`, [data.restaurant_id, data.sale_id, data.line_id, data.kind, data.amount, data.impact]);
    return result.rows[0];
}
export async function listAdjustments(restaurantId) {
    const result = await pool.query('SELECT * FROM adjustments WHERE restaurant_id = $1 ORDER BY created_at DESC', [restaurantId]);
    return result.rows;
}
//# sourceMappingURL=adjustment.model.js.map
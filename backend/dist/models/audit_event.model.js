import { pool } from '../config/db.js';
export async function createAuditEvent(data) {
    const result = await pool.query(`INSERT INTO audit_events (restaurant_id, staff_id, action, ref, at, before, after)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`, [data.restaurant_id, data.staff_id, data.action, data.ref, data.at, data.before, data.after]);
    return result.rows[0];
}
export async function listAuditEvents(restaurantId) {
    const result = await pool.query('SELECT * FROM audit_events WHERE restaurant_id = $1 ORDER BY created_at DESC', [restaurantId]);
    return result.rows;
}
//# sourceMappingURL=audit_event.model.js.map
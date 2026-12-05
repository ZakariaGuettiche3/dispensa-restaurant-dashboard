import { pool } from '../config/db.js';
export async function createPayment(data) {
    const result = await pool.query(`INSERT INTO payments (sale_id, cash, card, date, actor_id, ref)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`, [data.sale_id, data.cash ?? 0, data.card ?? 0, data.date, data.actor_id, data.ref ?? '']);
    return result.rows[0];
}
export async function listPayments(restaurantId, saleId) {
    let query = `SELECT p.* FROM payments p
               JOIN sales s ON s.id = p.sale_id
               WHERE s.restaurant_id = $1`;
    const params = [restaurantId];
    if (saleId) {
        query += ' AND p.sale_id = $2';
        params.push(saleId);
    }
    query += ' ORDER BY p.date DESC, p.created_at DESC';
    const result = await pool.query(query, params);
    return result.rows;
}
export async function getPaymentById(id) {
    const result = await pool.query('SELECT * FROM payments WHERE id = $1', [id]);
    return result.rows[0];
}
//# sourceMappingURL=payment.model.js.map
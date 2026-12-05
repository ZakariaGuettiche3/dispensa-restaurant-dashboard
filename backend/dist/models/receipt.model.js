import { pool } from '../config/db.js';
export async function createReceipt(data) {
    const result = await pool.query(`INSERT INTO receipts (restaurant_id, order_id, supplier_id, ingredient_id, qty, price, ref, date, actor_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`, [
        data.restaurant_id, data.order_id, data.supplier_id, data.ingredient_id,
        data.qty, data.price, data.ref, data.date, data.actor_id,
    ]);
    return result.rows[0];
}
export async function listReceipts(restaurantId) {
    const result = await pool.query('SELECT * FROM receipts WHERE restaurant_id = $1 ORDER BY date DESC, created_at DESC', [restaurantId]);
    return result.rows;
}
export async function getReceiptById(id) {
    const result = await pool.query('SELECT * FROM receipts WHERE id = $1', [id]);
    return result.rows[0];
}
//# sourceMappingURL=receipt.model.js.map
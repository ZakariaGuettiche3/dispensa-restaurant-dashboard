import { pool } from '../config/db.js';
export async function createPurchaseOrder(data) {
    const result = await pool.query(`INSERT INTO purchase_orders (restaurant_id, supplier_id, ingredient_id, qty, price, status, date, expected, actor_id, note)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`, [
        data.restaurant_id, data.supplier_id, data.ingredient_id, data.qty, data.price,
        data.status, data.date, data.expected, data.actor_id, data.note,
    ]);
    return result.rows[0];
}
export async function listPurchaseOrders(restaurantId) {
    const result = await pool.query('SELECT * FROM purchase_orders WHERE restaurant_id = $1 ORDER BY date DESC, created_at DESC', [restaurantId]);
    return result.rows;
}
export async function getPurchaseOrderById(id) {
    const result = await pool.query('SELECT * FROM purchase_orders WHERE id = $1', [id]);
    return result.rows[0];
}
export async function updatePurchaseOrder(id, data) {
    const fields = Object.keys(data);
    if (fields.length === 0)
        return null;
    const setClause = fields.map((key, i) => `${key} = $${i + 2}`).join(', ');
    const values = [id, ...fields.map((key) => data[key])];
    const result = await pool.query(`UPDATE purchase_orders SET ${setClause} WHERE id = $1 RETURNING *`, values);
    return result.rows[0];
}
export async function deletePurchaseOrder(id) {
    await pool.query('DELETE FROM purchase_orders WHERE id = $1', [id]);
}
//# sourceMappingURL=purchase_order.model.js.map
import { pool } from '../config/db.js';
export async function createStockMove(data) {
    const result = await pool.query(`INSERT INTO stock_moves (restaurant_id, ingredient_id, qty, type, ref_id, actor_id, date, note, price)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`, [
        data.restaurant_id, data.ingredient_id, data.qty, data.type,
        data.ref_id, data.actor_id, data.date, data.note, data.price,
    ]);
    return result.rows[0];
}
export async function listStockMoves(restaurantId, ingredientId) {
    let query = 'SELECT * FROM stock_moves WHERE restaurant_id = $1';
    const params = [restaurantId];
    if (ingredientId) {
        query += ' AND ingredient_id = $2';
        params.push(ingredientId);
    }
    query += ' ORDER BY date DESC, created_at DESC';
    const result = await pool.query(query, params);
    return result.rows;
}
export async function getStockMoveById(id) {
    const result = await pool.query('SELECT * FROM stock_moves WHERE id = $1', [id]);
    return result.rows[0];
}
//# sourceMappingURL=stock_move.model.js.map
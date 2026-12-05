import { pool } from '../config/db.js';
export async function createSaleLine(data) {
    const result = await pool.query(`INSERT INTO sale_lines (sale_id, ingredient_id, qty, unit, qty_reversed)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`, [data.sale_id, data.ingredient_id, data.qty, data.unit, data.qty_reversed ?? 0]);
    return result.rows[0];
}
export async function listSaleLines(saleId) {
    const result = await pool.query('SELECT * FROM sale_lines WHERE sale_id = $1 ORDER BY created_at ASC', [saleId]);
    return result.rows;
}
export async function getSaleLineById(id) {
    const result = await pool.query('SELECT * FROM sale_lines WHERE id = $1', [id]);
    return result.rows[0];
}
export async function deleteSaleLine(id) {
    await pool.query('DELETE FROM sale_lines WHERE id = $1', [id]);
}
//# sourceMappingURL=sale_line.model.js.map
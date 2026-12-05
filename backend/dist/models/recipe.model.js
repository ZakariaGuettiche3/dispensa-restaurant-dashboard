import { pool } from '../config/db.js';
export async function createRecipe(data) {
    const result = await pool.query(`INSERT INTO recipes (product_id, ingredient_id, quantity)
     VALUES ($1, $2, $3) RETURNING *`, [data.product_id, data.ingredient_id, data.quantity]);
    return result.rows[0];
}
export async function listRecipes(productId) {
    const result = await pool.query(`SELECT r.*, i.name AS ingredient_name, i.unit FROM recipes r
     JOIN ingredients i ON r.ingredient_id = i.id
     WHERE r.product_id = $1`, [productId]);
    return result.rows;
}
export async function deleteRecipe(id) {
    await pool.query('DELETE FROM recipes WHERE id = $1', [id]);
}
//# sourceMappingURL=recipe.model.js.map
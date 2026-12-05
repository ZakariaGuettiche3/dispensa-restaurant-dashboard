import { pool } from '../config/db.js';
export async function createIngredientUsage(data) {
    const result = await pool.query(`INSERT INTO ingredient_usage (recipe_id, ingredient_id, quantity)
     VALUES ($1, $2, $3) RETURNING *`, [data.recipe_id, data.ingredient_id, data.quantity]);
    return result.rows[0];
}
export async function listIngredientUsage(recipeId) {
    const result = await pool.query('SELECT * FROM ingredient_usage WHERE recipe_id = $1 ORDER BY created_at ASC', [recipeId]);
    return result.rows;
}
export async function deleteIngredientUsage(id) {
    await pool.query('DELETE FROM ingredient_usage WHERE id = $1', [id]);
}
//# sourceMappingURL=ingredient_usage.model.js.map
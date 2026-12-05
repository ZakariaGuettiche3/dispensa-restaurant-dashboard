import { pool } from '../config/db.js';

export async function listProducts(restaurantId: string) {
  const result = await pool.query(
    `SELECT p.*, c.name as category_name, c.display_name as category_display_name
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id AND c.restaurant_id = p.restaurant_id
     WHERE p.restaurant_id = $1
     ORDER BY p.name ASC`,
    [restaurantId]
  );
  return result.rows;
}

export async function getProductById(restaurantId: string, id: string) {
  const result = await pool.query(
    `SELECT p.*, c.name as category_name, c.display_name as category_display_name
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id AND c.restaurant_id = p.restaurant_id
     WHERE p.id = $1 AND p.restaurant_id = $2`,
    [id, restaurantId]
  );
  return result.rows[0];
}

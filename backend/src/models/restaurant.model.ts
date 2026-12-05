import { pool } from '../config/db.js';
import { v4 as uuidv4 } from 'uuid';

export async function createRestaurant(data: {
  name: string;
  city?: string;
  timezone?: string;
  default_lang?: string;
  tolerance?: number;
}) {
  const {
    name,
    city,
    timezone = 'Europe/Rome',
    default_lang = 'en',
    tolerance = 500,
  } = data;
  const result = await pool.query(
    `INSERT INTO restaurants (name, city, timezone, default_lang, tolerance)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [name, city, timezone, default_lang, tolerance]
  );
  return result.rows[0];
}

export async function getRestaurantById(id: string) {
  const result = await pool.query('SELECT * FROM restaurants WHERE id = $1', [id]);
  return result.rows[0];
}

export async function listRestaurants() {
  const result = await pool.query('SELECT * FROM restaurants ORDER BY name ASC');
  return result.rows;
}

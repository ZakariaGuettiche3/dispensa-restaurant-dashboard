import { pool } from '../src/config/db.js';
import { hashPassword } from '../src/utils/password.js';

async function seed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Create a demo restaurant
    const restaurantResult = await client.query(
      `INSERT INTO restaurants (name, city, timezone, default_lang, tolerance)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      ['Dispensa Demo', 'Palermo', 'Europe/Rome', 'en', 500]
    );
    const restaurantId = restaurantResult.rows[0].id;

    // Create owner staff
    const password_hash = await hashPassword('admin123');
    const staffResult = await client.query(
      `INSERT INTO staff (restaurant_id, name, email, password_hash, role, status, access, lang, theme, mode)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [restaurantId, 'Owner', 'owner@dispensa.local', password_hash, 'owner', 'active', '[]', 'en', 'olive', 'light']
    );
    const staffId = staffResult.rows[0].id;

    // Seed some ingredients
    await client.query(
      `INSERT INTO ingredients (restaurant_id, name, code, category, unit, qty, avg_cost, tolerance, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [restaurantId, 'Flour', 'FLOUR-001', 'other', 'kg', 50, 0.8, 500, 1]
    );
    await client.query(
      `INSERT INTO ingredients (restaurant_id, name, code, category, unit, qty, avg_cost, tolerance, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [restaurantId, 'Tomatoes', 'TOM-001', 'other', 'kg', 30, 1.2, 500, 1]
    );
    await client.query(
      `INSERT INTO ingredients (restaurant_id, name, code, category, unit, qty, avg_cost, tolerance, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [restaurantId, 'Mozzarella', 'MOZ-001', 'other', 'kg', 20, 3.5, 500, 1]
    );

    // Seed some products
    await client.query(
      `INSERT INTO products (restaurant_id, name, code, category, price, active)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [restaurantId, 'Margherita Pizza', 'PIZ-001', 'main', 8.5, 1]
    );
    await client.query(
      `INSERT INTO products (restaurant_id, name, code, category, price, active)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [restaurantId, 'Caprese Salad', 'SAL-001', 'starter', 6.0, 1]
    );

    // Seed a supplier
    await client.query(
      `INSERT INTO suppliers (restaurant_id, name, contact, email, phone, active)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [restaurantId, 'Fresh Foods Co.', 'Mario Rossi', 'mario@freshfoods.local', '+39 091 123 4567', 1]
    );

    await client.query('COMMIT');
    console.log('Seed complete');
    console.log(`Restaurant ID: ${restaurantId}`);
    console.log(`Staff ID: ${staffId}`);
    console.log(`Email: owner@dispensa.local`);
    console.log(`Password: admin123`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Seed failed:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();

import { pool } from '../config/db.js';
import { hashPassword } from '../utils/password.js';

export async function createStaff(data: {
  restaurant_id: string;
  name: string;
  email: string;
  password: string;
  role: string;
  status?: string;
  access?: string[];
  lang?: string;
  theme?: string;
  mode?: string;
  position?: string;
  address?: string;
  phone?: string;
  start_date?: string;
  end_date?: string;
}) {
  const password_hash = await hashPassword(data.password);
  const result = await pool.query(
    `INSERT INTO staff
       (restaurant_id, name, email, password_hash, role, access, lang, theme, mode,
        position, address, phone, start_date, end_date, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
     RETURNING id, restaurant_id, name, email, role, access, lang, theme, mode, status,
       position, address, phone, start_date, end_date, created_at`,
    [
      data.restaurant_id,
      data.name,
      data.email,
      password_hash,
      data.role,
      JSON.stringify(data.access || []),
      data.lang || 'en',
      data.theme || 'olive',
      data.mode || 'light',
      data.position || null,
      data.address || null,
      data.phone || null,
      data.start_date || null,
      data.end_date || null,
      data.status || 'active',
    ]
  );
  return result.rows[0];
}

export async function getStaffByEmail(email: string) {
  const result = await pool.query('SELECT * FROM staff WHERE LOWER(email) = LOWER($1) LIMIT 1', [email]);
  return result.rows[0];
}

export async function getStaffById(id: string) {
  const result = await pool.query(
    `SELECT id, restaurant_id, name, email, role, access, lang, theme, mode, status,
       position, address, phone, start_date, end_date, created_at
     FROM staff WHERE id = $1`,
    [id]
  );
  return result.rows[0];
}

export async function listStaff(restaurantId: string) {
  const result = await pool.query(
    `SELECT id, restaurant_id, name, email, role, access, lang, theme, mode, status,
       position, address, phone, start_date, end_date, created_at
     FROM staff WHERE restaurant_id = $1 ORDER BY name ASC`,
    [restaurantId]
  );
  return result.rows;
}

export async function updateStaff(id: string, data: Partial<{
  name: string;
  email: string;
  role: string;
  status: string;
  access: string[];
  lang: string;
  theme: string;
  mode: string;
  position: string;
  address: string;
  phone: string;
  start_date: string;
  end_date: string;
}>) {
  const allowedFields = [
    'name',
    'email',
    'role',
    'status',
    'access',
    'lang',
    'theme',
    'mode',
    'position',
    'address',
    'phone',
    'start_date',
    'end_date',
  ] as const;
  const updates = allowedFields.flatMap((key) => {
    const value = data[key];
    return value === undefined ? [] : [[key, value === '' ? null : value] as const];
  });
  if (updates.length === 0) return null;
  const setClause = updates.map(([key], i) => `${key} = $${i + 2}`).join(', ');
  const values = [id, ...updates.map(([, value]) => value)];
  const result = await pool.query(
    `UPDATE staff SET ${setClause}
     WHERE id = $1
     RETURNING id, restaurant_id, name, email, role, access, lang, theme, mode, status,
       position, address, phone, start_date, end_date, created_at`,
    values
  );
  return result.rows[0];
}

export async function deleteStaff(id: string) {
  await pool.query('DELETE FROM staff WHERE id = $1', [id]);
}

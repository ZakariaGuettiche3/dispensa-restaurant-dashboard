import { Pool } from 'pg';
import dotenv from 'dotenv';
dotenv.config();
export const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});
export async function query(text, params) {
    const start = Date.now();
    const res = await pool.query(text, params);
    const duration = Date.now() - start;
    console.log('Executed query', { text: text.substring(0, 60), duration, rows: res.rowCount });
    return res;
}
export async function connect() {
    return pool.connect();
}
export async function closePool() {
    await pool.end();
}
//# sourceMappingURL=db.js.map
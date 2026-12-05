import { pool } from '../config/db.js';
import { createHash } from 'node:crypto';

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function createRefreshToken(data: {
  staffId: string;
  token: string;
  expiresAt: Date;
}) {
  const result = await pool.query(
    `INSERT INTO refresh_tokens (staff_id, token_hash, expires_at)
     VALUES ($1, $2, $3) RETURNING *`,
    [data.staffId, hashRefreshToken(data.token), data.expiresAt]
  );
  return result.rows[0];
}

export async function findRefreshToken(staffId: string, token: string) {
  const result = await pool.query(
    `SELECT * FROM refresh_tokens
     WHERE staff_id = $1 AND token_hash IN ($2, $3)
       AND revoked_at IS NULL AND expires_at > NOW()`,
    [staffId, hashRefreshToken(token), token]
  );
  return result.rows[0];
}

export async function revokeRefreshToken(token: string) {
  await pool.query(
    'UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash IN ($1, $2)',
    [hashRefreshToken(token), token]
  );
}

export async function rotateRefreshToken(data: {
  staffId: string;
  oldToken: string;
  newToken: string;
  expiresAt: Date;
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const revoked = await client.query(
      `UPDATE refresh_tokens SET revoked_at = NOW()
       WHERE staff_id = $1 AND token_hash IN ($2, $3)
         AND revoked_at IS NULL AND expires_at > NOW()
       RETURNING id`,
      [data.staffId, hashRefreshToken(data.oldToken), data.oldToken]
    );
    if (!revoked.rowCount) {
      await client.query('ROLLBACK');
      return false;
    }
    await client.query(
      `INSERT INTO refresh_tokens (staff_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [data.staffId, hashRefreshToken(data.newToken), data.expiresAt]
    );
    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function revokeAllRefreshTokens(staffId: string) {
  await pool.query(
    'UPDATE refresh_tokens SET revoked_at = NOW() WHERE staff_id = $1 AND revoked_at IS NULL',
    [staffId]
  );
}

export async function cleanupExpiredRefreshTokens() {
  await pool.query(
    'DELETE FROM refresh_tokens WHERE expires_at < NOW() OR revoked_at IS NOT NULL'
  );
}

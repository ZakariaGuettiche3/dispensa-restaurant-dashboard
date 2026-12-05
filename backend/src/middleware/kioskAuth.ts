import { createHash } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { pool } from '../config/db.js';
import { asyncHandler, AppError } from './error.js';

export interface KioskDeviceIdentity {
  id: string;
  restaurantId: string;
  name: string;
  credentialVersion: number;
}

declare global {
  namespace Express {
    interface Request {
      kioskDevice?: KioskDeviceIdentity;
    }
  }
}

export const kioskCredentialHash = (credential: string) =>
  createHash('sha256').update(credential).digest('hex');

export function requireKioskOrigin(req: Request, _res: Response, next: NextFunction): void {
  const origin = req.get('origin');
  const configured = (process.env.KIOSK_ALLOWED_ORIGINS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  if (origin && configured.includes(origin)) {
    next();
    return;
  }

  if (process.env.NODE_ENV !== 'production' && origin) {
    try {
      if (new URL(origin).hostname === req.hostname) {
        next();
        return;
      }
    } catch {
      next(new AppError('Invalid kiosk origin', 403));
      return;
    }
  }

  if (!origin && req.get('sec-fetch-site') === 'same-origin') {
    next();
    return;
  }

  next(new AppError('Kiosk origin is not allowed', 403));
}

export const requireKioskDevice = asyncHandler(async (req, _res, next) => {
  const credential = req.cookies?.kiosk_session;
  if (!credential || typeof credential !== 'string') {
    throw new AppError('Kiosk device authentication required', 401);
  }

  const result = await pool.query(
    `SELECT id, restaurant_id, name, credential_version, status
     FROM kiosk_devices
     WHERE credential_hash = $1`,
    [kioskCredentialHash(credential)]
  );
  const device = result.rows[0];
  if (!device || device.status !== 'active') {
    throw new AppError('Kiosk device is disabled or revoked', 403);
  }

  req.kioskDevice = {
    id: device.id,
    restaurantId: device.restaurant_id,
    name: device.name,
    credentialVersion: device.credential_version,
  };
  await pool.query('UPDATE kiosk_devices SET last_seen_at = NOW() WHERE id = $1', [device.id]);
  next();
});

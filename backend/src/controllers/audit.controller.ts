import { Request, Response, NextFunction } from 'express';
import { listAuditEvents } from '../models/audit_event.model.js';
import { UUIDSchema } from '../utils/validation.js';
import { asyncHandler } from '../middleware/error.js';

export const listAuditEventsCtrl = asyncHandler(async (req: Request, res: Response) => {
  const restaurantId = req.query.restaurantId as string;
  if (!restaurantId) throw new Error('restaurantId required');
  const rows = await listAuditEvents(restaurantId);
  res.json({ success: true, data: rows });
});

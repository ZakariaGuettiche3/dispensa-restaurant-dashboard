import { Request, Response } from 'express';
import {
  createAdjustment,
  listAdjustments,
} from '../models/adjustment.model.js';
import {
  CreateAdjustmentSchema,
} from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { AuthRequest } from '../middleware/auth.js';
import { applyApprovedCorrection } from '../services/operations.service.js';

export const listAdjustmentsCtrl = asyncHandler(async (req: Request, res: Response) => {
  const restaurantId = req.query.restaurantId as string;
  if (!restaurantId) throw new AppError('restaurantId required', 400);
  const rows = await listAdjustments(restaurantId);
  res.json({ success: true, data: rows });
});

export const createAdjustmentCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const data = CreateAdjustmentSchema.parse(req.body);
  if (!data.request_id) throw new AppError('An approved request is required', 400);
  const row = await applyApprovedCorrection({
    restaurantId: req.staff.restaurantId,
    staffId: req.staff.staffId,
    requestId: data.request_id,
    outcome: data.outcome,
    ref: data.ref,
    date: new Date().toISOString().slice(0, 10),
  });
  res.status(201).json({ success: true, data: row });
});

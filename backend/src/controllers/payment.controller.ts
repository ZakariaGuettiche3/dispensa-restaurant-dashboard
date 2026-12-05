import { Request, Response } from 'express';
import {
  createPayment,
  listPayments,
  getPaymentById,
} from '../models/payment.model.js';
import {
  UUIDSchema,
  CreatePaymentSchema,
} from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { AuthRequest } from '../middleware/auth.js';
import { recordPayment } from '../services/operations.service.js';

export const listPaymentsCtrl = asyncHandler(async (req: Request, res: Response) => {
  const saleId = req.query.saleId as string | undefined;
  const restaurantId = req.query.restaurantId as string;
  const rows = await listPayments(restaurantId, saleId);
  res.json({ success: true, data: rows });
});

export const createPaymentCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const data = CreatePaymentSchema.parse(req.body);
  const row = await recordPayment({
    restaurantId: req.staff.restaurantId,
    staffId: req.staff.staffId,
    saleId: data.sale_id,
    cash: data.cash,
    card: data.card,
    date: data.date,
    ref: data.ref,
  });
  res.status(201).json({ success: true, data: row });
});

export const getPaymentCtrl = asyncHandler(async (req: Request, res: Response) => {
  const id = UUIDSchema.parse(req.params.id);
  const row = await getPaymentById(id);
  if (!row) throw new AppError('Payment not found', 404);
  res.json({ success: true, data: row });
});

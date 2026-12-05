import { Request, Response } from 'express';
import {
  createPurchaseOrder,
  listPurchaseOrders,
  getPurchaseOrderById,
  updatePurchaseOrder,
  deletePurchaseOrder,
} from '../models/purchase_order.model.js';
import {
  CreatePurchaseOrderSchema,
  UUIDSchema,
  PositiveNumericSchema,
} from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { AuthRequest } from '../middleware/auth.js';
import { savePurchaseOrder } from '../services/operations.service.js';

export const listPurchaseOrdersCtrl = asyncHandler(async (req: Request, res: Response) => {
  const restaurantId = req.query.restaurantId as string;
  if (!restaurantId) throw new AppError('restaurantId required', 400);
  const rows = await listPurchaseOrders(restaurantId);
  res.json({ success: true, data: rows });
});

export const createPurchaseOrderCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const data = CreatePurchaseOrderSchema.parse(req.body);
  const row = await savePurchaseOrder({
    restaurantId: req.staff.restaurantId,
    staffId: req.staff.staffId,
    supplierId: data.supplier_id,
    ingredientId: data.ingredient_id,
    qty: data.qty,
    price: data.price,
    date: data.date,
    expected: data.expected,
    note: data.note,
    submit: data.submit || data.status === 'pending',
  });
  res.status(201).json({ success: true, data: row });
});

export const getPurchaseOrderCtrl = asyncHandler(async (req: Request, res: Response) => {
  const id = UUIDSchema.parse(req.params.id);
  const row = await getPurchaseOrderById(id);
  if (!row) throw new AppError('Purchase order not found', 404);
  res.json({ success: true, data: row });
});

export const updatePurchaseOrderCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const id = UUIDSchema.parse(req.params.id);
  const data = PartialCreatePurchaseOrderSchema.parse(req.body);
  const current = await getPurchaseOrderById(id);
  if (!current) throw new AppError('Purchase order not found', 404);
  const row = await savePurchaseOrder({
    restaurantId: req.staff.restaurantId,
    staffId: req.staff.staffId,
    id,
    supplierId: data.supplier_id || current.supplier_id,
    ingredientId: data.ingredient_id || current.ingredient_id,
    qty: data.qty ?? Number(current.qty),
    price: data.price ?? Number(current.price),
    date: data.date || String(current.date).slice(0, 10),
    expected: data.expected ?? current.expected,
    note: data.note ?? current.note,
    submit: data.submit ?? false,
  });
  res.json({ success: true, data: row });
});

export const deletePurchaseOrderCtrl = asyncHandler(async (req: Request, res: Response) => {
  const id = UUIDSchema.parse(req.params.id);
  const row = await getPurchaseOrderById(id);
  if (!row) throw new AppError('Purchase order not found', 404);
  if (row.status !== 'draft') throw new AppError('Only draft purchase orders can be deleted', 409);
  await deletePurchaseOrder(id);
  res.json({ success: true, message: 'Deleted' });
});

const PartialCreatePurchaseOrderSchema = CreatePurchaseOrderSchema
  .omit({ restaurant_id: true, actor_id: true, status: true })
  .partial();

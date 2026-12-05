import { Request, Response } from 'express';
import {
  createSupplier,
  listSuppliers,
  getSupplierById,
  updateSupplier,
  deleteSupplier,
} from '../models/supplier.model.js';
import {
  CreateSupplierSchema,
  UUIDSchema,
} from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { AuthRequest } from '../middleware/auth.js';

export const listSuppliersCtrl = asyncHandler(async (req: Request, res: Response) => {
  const restaurantId = req.query.restaurantId as string;
  if (!restaurantId) throw new AppError('restaurantId required', 400);
  const rows = await listSuppliers(restaurantId);
  res.json({ success: true, data: rows });
});

export const createSupplierCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const data = CreateSupplierSchema.parse(req.body);
  const row = await createSupplier({ ...data, restaurant_id: req.staff.restaurantId });
  res.status(201).json({ success: true, data: row });
});

export const getSupplierCtrl = asyncHandler(async (req: Request, res: Response) => {
  const id = UUIDSchema.parse(req.params.id);
  const row = await getSupplierById(id);
  if (!row) throw new AppError('Supplier not found', 404);
  res.json({ success: true, data: row });
});

export const updateSupplierCtrl = asyncHandler(async (req: Request, res: Response) => {
  const id = UUIDSchema.parse(req.params.id);
  const data = PartialCreateSupplierSchema.parse(req.body);
  const row = await updateSupplier(id, data);
  if (!row) throw new AppError('Supplier not found', 404);
  res.json({ success: true, data: row });
});

export const deleteSupplierCtrl = asyncHandler(async (req: Request, res: Response) => {
  const id = UUIDSchema.parse(req.params.id);
  const row = await getSupplierById(id);
  if (!row) throw new AppError('Supplier not found', 404);
  await deleteSupplier(id);
  res.json({ success: true, message: 'Deleted' });
});

const PartialCreateSupplierSchema = CreateSupplierSchema.omit({ restaurant_id: true }).partial();

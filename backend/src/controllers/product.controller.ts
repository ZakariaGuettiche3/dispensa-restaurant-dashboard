import { Request, Response } from 'express';
import {
  listProducts,
  getProductById,
} from '../models/product.model.js';
import {
  CreateProductSchema,
  UUIDSchema,
} from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { AuthRequest } from '../middleware/auth.js';
import { saveProduct } from '../services/operations.service.js';

export const listProductsCtrl = asyncHandler(async (req: Request, res: Response) => {
  const restaurantId = req.query.restaurantId as string;
  if (!restaurantId) throw new AppError('restaurantId required', 400);
  const rows = await listProducts(restaurantId);
  res.json({ success: true, data: rows });
});

export const createProductCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const data = CreateProductSchema.parse(req.body);
  const row = await saveProduct({
    ...data,
    restaurantId: req.staff.restaurantId,
    staffId: req.staff.staffId,
  });
  res.status(201).json({ success: true, data: row });
});

export const getProductCtrl = asyncHandler(async (req: Request, res: Response) => {
  const id = UUIDSchema.parse(req.params.id);
  const restaurantId = req.query.restaurantId as string;
  if (!restaurantId) throw new AppError('restaurantId required', 400);
  const row = await getProductById(restaurantId, id);
  if (!row) throw new AppError('Product not found', 404);
  res.json({ success: true, data: row });
});

export const updateProductCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const id = UUIDSchema.parse(req.params.id);
  const data = PartialCreateProductSchema.parse(req.body);
  const row = await saveProduct({
    ...data,
    id,
    restaurantId: req.staff.restaurantId,
    staffId: req.staff.staffId,
  });
  if (!row) throw new AppError('Product not found', 404);
  res.json({ success: true, data: row });
});

export const deleteProductCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const id = UUIDSchema.parse(req.params.id);
  const row = await saveProduct({
    id,
    active: 0,
    restaurantId: req.staff.restaurantId,
    staffId: req.staff.staffId,
  });
  res.json({ success: true, data: row });
});

const PartialCreateProductSchema = CreateProductSchema.omit({ restaurant_id: true }).partial();

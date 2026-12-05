import { Request, Response } from 'express';
import {
  createStockMove,
  listStockMoves,
  getStockMoveById,
} from '../models/stock_move.model.js';
import {
  CreateStockMoveSchema,
  UUIDSchema,
} from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { AuthRequest } from '../middleware/auth.js';
import { createStockMovement } from '../services/operations.service.js';

export const listStockMovesCtrl = asyncHandler(async (req: Request, res: Response) => {
  const restaurantId = req.query.restaurantId as string;
  const ingredientId = req.query.ingredientId as string | undefined;
  if (!restaurantId) throw new AppError('restaurantId required', 400);
  const rows = await listStockMoves(restaurantId, ingredientId);
  res.json({ success: true, data: rows });
});

export const createStockMoveCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const data = CreateStockMoveSchema.parse(req.body);
  if (data.type === 'delivery') throw new AppError('Deliveries must be recorded through receiving', 409);
  const row = await createStockMovement({
    restaurantId: req.staff.restaurantId,
    staffId: req.staff.staffId,
    ingredientId: data.ingredient_id,
    type: data.type,
    qty: data.qty,
    actual: data.actual,
    expected: data.expected,
    date: data.date,
    note: data.note,
    price: data.price,
    refId: data.ref_id,
  });
  res.status(201).json({ success: true, data: row });
});

export const getStockMoveCtrl = asyncHandler(async (req: Request, res: Response) => {
  const id = UUIDSchema.parse(req.params.id);
  const row = await getStockMoveById(id);
  if (!row) throw new AppError('Stock move not found', 404);
  res.json({ success: true, data: row });
});

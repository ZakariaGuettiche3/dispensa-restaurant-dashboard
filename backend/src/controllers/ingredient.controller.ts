import { Request, Response, NextFunction } from 'express';
import {
  createIngredient,
  listIngredients,
  getIngredientById,
  updateIngredient,
} from '../models/ingredient.model.js';
import {
  CreateIngredientSchema,
  UUIDSchema,
} from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { AuthRequest } from '../middleware/auth.js';
import { ImportIngredientsSchema } from '../utils/validation.js';
import {
  deactivateIngredient,
  importIngredients,
} from '../services/operations.service.js';

export const listIngredientsCtrl = asyncHandler(async (req: Request, res: Response) => {
  const restaurantId = req.query.restaurantId as string;
  if (!restaurantId) throw new AppError('restaurantId required', 400);
  const rows = await listIngredients(restaurantId);
  res.json({ success: true, data: rows });
});

export const createIngredientCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const data = CreateIngredientSchema.parse(req.body);
  const row = await createIngredient({ ...data, restaurant_id: req.staff.restaurantId, qty: 0, avg_cost: 0 });
  res.status(201).json({ success: true, data: row });
});

export const importIngredientsCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const data = ImportIngredientsSchema.parse(req.body);
  const result = await importIngredients({
    restaurantId: req.staff.restaurantId,
    staffId: req.staff.staffId,
    rows: data.rows,
  });
  res.status(201).json({ success: true, data: result });
});

export const getIngredientCtrl = asyncHandler(async (req: Request, res: Response) => {
  const id = UUIDSchema.parse(req.params.id);
  const row = await getIngredientById(id);
  if (!row) throw new AppError('Ingredient not found', 404);
  res.json({ success: true, data: row });
});

export const updateIngredientCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const id = UUIDSchema.parse(req.params.id);
  const data = PartialCreateIngredientSchema.parse(req.body);
  if (data.active === 0) {
    const row = await deactivateIngredient({
      restaurantId: req.staff.restaurantId,
      staffId: req.staff.staffId,
      ingredientId: id,
    });
    res.json({ success: true, data: row });
    return;
  }
  const row = await updateIngredient(id, data);
  if (!row) throw new AppError('Ingredient not found', 404);
  res.json({ success: true, data: row });
});

export const deleteIngredientCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const id = UUIDSchema.parse(req.params.id);
  const row = await deactivateIngredient({
    restaurantId: req.staff.restaurantId,
    staffId: req.staff.staffId,
    ingredientId: id,
  });
  res.json({ success: true, data: row });
});

const PartialCreateIngredientSchema = CreateIngredientSchema
  .omit({ restaurant_id: true, qty: true, avg_cost: true })
  .partial();

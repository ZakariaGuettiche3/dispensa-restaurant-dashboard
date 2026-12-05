import { Request, Response, NextFunction } from 'express';
import {
  createIngredientUsage,
  listIngredientUsage,
  deleteIngredientUsage,
} from '../models/ingredient_usage.model.js';
import {
  UUIDSchema,
  CreateIngredientUsageSchema,
} from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';

export const listIngredientUsageCtrl = asyncHandler(async (req: Request, res: Response) => {
  const recipeId = req.params.recipeId as string;
  if (!recipeId) throw new AppError('recipeId required', 400);
  const rows = await listIngredientUsage(recipeId);
  res.json({ success: true, data: rows });
});

export const createIngredientUsageCtrl = asyncHandler(async (req: Request, res: Response) => {
  const data = CreateIngredientUsageSchema.parse({
    ...req.body,
    recipe_id: req.params.recipeId,
  });
  const row = await createIngredientUsage(data);
  res.status(201).json({ success: true, data: row });
});

export const deleteIngredientUsageCtrl = asyncHandler(async (req: Request, res: Response) => {
  const id = UUIDSchema.parse(req.params.id);
  await deleteIngredientUsage(id);
  res.json({ success: true, message: 'Deleted' });
});

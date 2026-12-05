import { Request, Response, NextFunction } from 'express';
import {
  createRecipe,
  listRecipes,
  deleteRecipe,
} from '../models/recipe.model.js';
import {
  CreateRecipeSchema,
  UUIDSchema,
  PositiveNumericSchema,
} from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';

export const listRecipesCtrl = asyncHandler(async (req: Request, res: Response) => {
  const productId = req.query.productId as string;
  if (!productId) throw new AppError('productId required', 400);
  const rows = await listRecipes(productId);
  res.json({ success: true, data: rows });
});

export const createRecipeCtrl = asyncHandler(async (req: Request, res: Response) => {
  const data = CreateRecipeSchema.parse(req.body);
  const row = await createRecipe(data);
  res.status(201).json({ success: true, data: row });
});

export const deleteRecipeCtrl = asyncHandler(async (req: Request, res: Response) => {
  const id = UUIDSchema.parse(req.params.id);
  await deleteRecipe(id);
  res.json({ success: true, message: 'Deleted' });
});

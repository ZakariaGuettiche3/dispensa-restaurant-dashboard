import { createIngredientUsage, listIngredientUsage, deleteIngredientUsage, } from '../models/ingredient_usage.model.js';
import { UUIDSchema, CreateIngredientUsageSchema, } from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
export const listIngredientUsageCtrl = asyncHandler(async (req, res) => {
    const recipeId = req.params.recipeId;
    if (!recipeId)
        throw new AppError('recipeId required', 400);
    const rows = await listIngredientUsage(recipeId);
    res.json({ success: true, data: rows });
});
export const createIngredientUsageCtrl = asyncHandler(async (req, res) => {
    const data = CreateIngredientUsageSchema.parse({
        ...req.body,
        recipe_id: req.params.recipeId,
    });
    const row = await createIngredientUsage(data);
    res.status(201).json({ success: true, data: row });
});
export const deleteIngredientUsageCtrl = asyncHandler(async (req, res) => {
    const id = UUIDSchema.parse(req.params.id);
    await deleteIngredientUsage(id);
    res.json({ success: true, message: 'Deleted' });
});
//# sourceMappingURL=ingredient_usage.controller.js.map
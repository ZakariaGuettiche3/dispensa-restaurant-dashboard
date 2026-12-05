import { AppError } from '../middleware/error.js';
import * as categoryModel from '../models/category.model.js';
import * as modifierModel from '../models/modifier.model.js';
import { z } from 'zod';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// Upload directory for category images
const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads', 'categories');
async function ensureUploadDir() {
    try {
        await fs.mkdir(UPLOAD_DIR, { recursive: true });
    }
    catch { }
}
async function saveUploadedImage(file) {
    await ensureUploadDir();
    const ext = path.extname(file.originalname) || '.jpg';
    const filename = `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`;
    const filepath = path.join(UPLOAD_DIR, filename);
    await fs.writeFile(filepath, file.buffer);
    return `/uploads/categories/${filename}`;
}
function getAuthContext(req) {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    return {
        restaurantId: req.staff.restaurantId,
        staffId: req.staff.staffId,
    };
}
const CreateCategorySchema = z.object({
    name: z.string().trim().min(1).max(80),
    display_name: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(500).optional(),
});
const UpdateCategorySchema = z.object({
    name: z.string().trim().min(1).max(80).optional(),
    display_name: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(500).optional(),
});
const DeleteCategorySchema = z.object({});
export { CreateCategorySchema, UpdateCategorySchema, DeleteCategorySchema };
const ApplyTemplateSchema = z.object({
    business_type_id: z.string().min(1).max(80),
});
const SetBusinessTypeSchema = z.object({
    business_type_id: z.string().min(1).max(80),
});
const CreateModifierGroupSchema = z.object({
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(500).optional(),
    min_select: z.number().int().min(0).max(20).optional(),
    max_select: z.number().int().min(0).max(20).optional(),
    active: z.boolean().optional(),
    sort_order: z.number().int().min(0).max(10000).optional(),
});
const UpdateModifierGroupSchema = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(500).optional(),
    min_select: z.number().int().min(0).max(20).optional(),
    max_select: z.number().int().min(0).max(20).optional(),
    active: z.boolean().optional(),
    sort_order: z.number().int().min(0).max(10000).optional(),
});
const CreateModifierOptionSchema = z.object({
    name: z.string().trim().min(1).max(120),
    price_delta: z.number().min(-100000).max(100000).optional(),
    active: z.boolean().optional(),
    sort_order: z.number().int().min(0).max(10000).optional(),
});
const UpdateModifierOptionSchema = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    price_delta: z.number().min(-100000).max(100000).optional(),
    active: z.boolean().optional(),
    sort_order: z.number().int().min(0).max(10000).optional(),
});
const AddModifierOptionIngredientSchema = z.object({
    ingredient_id: z.string().uuid(),
    quantity_delta: z.number().finite().refine((v) => v !== 0),
});
function validate(schema) {
    return (req, _res, next) => {
        const result = schema.safeParse(req.body);
        if (!result.success) {
            const message = result.error.issues.map((i) => i.message).join('; ');
            throw new AppError(message, 400);
        }
        req.body = result.data;
        next();
    };
}
export async function getBusinessTypes(req, res, next) {
    try {
        const types = await categoryModel.getBusinessTypes();
        res.json({ data: types });
    }
    catch (error) {
        next(error);
    }
}
export async function getCategoryTemplates(req, res, next) {
    try {
        const { businessTypeId } = req.params;
        const templates = await categoryModel.getCategoryTemplates(businessTypeId);
        res.json({ data: templates });
    }
    catch (error) {
        next(error);
    }
}
export async function getCategories(req, res, next) {
    try {
        const { restaurantId } = getAuthContext(req);
        const activeOnly = req.query.active === 'true';
        const categories = await categoryModel.getCategories(restaurantId, activeOnly);
        res.json({ data: categories });
    }
    catch (error) {
        next(error);
    }
}
export async function getCategory(req, res, next) {
    try {
        const { restaurantId } = getAuthContext(req);
        const { categoryId } = req.params;
        const category = await categoryModel.getCategory(restaurantId, categoryId);
        if (!category)
            throw new AppError('Category not found', 404);
        res.json({ data: category });
    }
    catch (error) {
        next(error);
    }
}
export async function createCategory(req, res, next) {
    try {
        const { restaurantId, staffId } = getAuthContext(req);
        const { display_name, ...rest } = req.body;
        let imageUrl;
        if (req.file) {
            imageUrl = await saveUploadedImage(req.file);
        }
        const category = await categoryModel.createCategory({
            restaurantId,
            staffId,
            ...rest,
            displayName: display_name,
            imageUrl
        });
        res.status(201).json({ data: category });
    }
    catch (error) {
        next(error);
    }
}
export async function updateCategory(req, res, next) {
    try {
        const { restaurantId, staffId } = getAuthContext(req);
        const { categoryId } = req.params;
        const { display_name, ...rest } = req.body;
        let imageUrl;
        if (req.file) {
            imageUrl = await saveUploadedImage(req.file);
        }
        const category = await categoryModel.updateCategory({
            restaurantId,
            staffId,
            categoryId,
            ...rest,
            displayName: display_name,
            imageUrl
        });
        res.json({ data: category });
    }
    catch (error) {
        next(error);
    }
}
export async function deleteCategory(req, res, next) {
    try {
        const { restaurantId, staffId } = getAuthContext(req);
        const { categoryId } = req.params;
        const result = await categoryModel.deleteCategory({ restaurantId, staffId, categoryId });
        res.json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
export async function applyCategoryTemplate(req, res, next) {
    try {
        const { restaurantId, staffId } = getAuthContext(req);
        const result = await categoryModel.applyCategoryTemplate({ restaurantId, staffId, businessTypeId: req.body.business_type_id });
        res.json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
export async function getRestaurantBusinessType(req, res, next) {
    try {
        const { restaurantId } = getAuthContext(req);
        const bt = await categoryModel.getRestaurantBusinessType(restaurantId);
        res.json({ data: bt });
    }
    catch (error) {
        next(error);
    }
}
export async function setRestaurantBusinessType(req, res, next) {
    try {
        const { restaurantId, staffId } = getAuthContext(req);
        const result = await categoryModel.setRestaurantBusinessType({ restaurantId, staffId, ...req.body });
        res.json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
// ============================================================
// Reusable Modifier Groups
// ============================================================
export async function getReusableModifierGroups(req, res, next) {
    try {
        const { restaurantId } = getAuthContext(req);
        const activeOnly = req.query.active === 'true';
        const groups = await modifierModel.getReusableModifierGroups(restaurantId, activeOnly);
        res.json({ data: groups });
    }
    catch (error) {
        next(error);
    }
}
export async function getReusableModifierGroup(req, res, next) {
    try {
        const { restaurantId } = getAuthContext(req);
        const { groupId } = req.params;
        const group = await modifierModel.getReusableModifierGroup(restaurantId, groupId);
        if (!group)
            throw new AppError('Modifier group not found', 404);
        const options = await modifierModel.getReusableModifierOptions(restaurantId, groupId);
        res.json({ data: { ...group, options } });
    }
    catch (error) {
        next(error);
    }
}
export async function createReusableModifierGroup(req, res, next) {
    try {
        const { restaurantId, staffId } = getAuthContext(req);
        const { min_select, max_select, sort_order, ...rest } = req.body;
        const group = await modifierModel.createReusableModifierGroup({
            restaurantId,
            staffId,
            ...rest,
            minSelect: min_select,
            maxSelect: max_select,
            sortOrder: sort_order
        });
        res.status(201).json({ data: group });
    }
    catch (error) {
        next(error);
    }
}
export async function updateReusableModifierGroup(req, res, next) {
    try {
        const { restaurantId, staffId } = getAuthContext(req);
        const { groupId } = req.params;
        const { min_select, max_select, sort_order, ...rest } = req.body;
        const group = await modifierModel.updateReusableModifierGroup({
            restaurantId,
            staffId,
            groupId,
            ...rest,
            minSelect: min_select,
            maxSelect: max_select,
            sortOrder: sort_order
        });
        res.json({ data: group });
    }
    catch (error) {
        next(error);
    }
}
export async function deleteReusableModifierGroup(req, res, next) {
    try {
        const { restaurantId, staffId } = getAuthContext(req);
        const { groupId } = req.params;
        const result = await modifierModel.deleteReusableModifierGroup({ restaurantId, staffId, groupId });
        res.json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
export async function createReusableModifierOption(req, res, next) {
    try {
        const { restaurantId, staffId } = getAuthContext(req);
        const { groupId } = req.params;
        const { price_delta, sort_order, ...rest } = req.body;
        const option = await modifierModel.createReusableModifierOption({
            restaurantId,
            staffId,
            groupId,
            ...rest,
            priceDelta: price_delta,
            sortOrder: sort_order
        });
        res.status(201).json({ data: option });
    }
    catch (error) {
        next(error);
    }
}
export async function updateReusableModifierOption(req, res, next) {
    try {
        const { restaurantId, staffId } = getAuthContext(req);
        const { optionId } = req.params;
        const { price_delta, sort_order, ...rest } = req.body;
        const option = await modifierModel.updateReusableModifierOption({
            restaurantId,
            staffId,
            optionId,
            ...rest,
            priceDelta: price_delta,
            sortOrder: sort_order
        });
        res.json({ data: option });
    }
    catch (error) {
        next(error);
    }
}
export async function deleteReusableModifierOption(req, res, next) {
    try {
        const { restaurantId, staffId } = getAuthContext(req);
        const { optionId } = req.params;
        const result = await modifierModel.deleteReusableModifierOption({ restaurantId, staffId, optionId });
        res.json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
export async function addReusableModifierOptionIngredient(req, res, next) {
    try {
        const { restaurantId, staffId } = getAuthContext(req);
        const { optionId } = req.params;
        const { quantity_delta, ...rest } = req.body;
        const result = await modifierModel.addReusableModifierOptionIngredient({
            restaurantId,
            staffId,
            optionId,
            ...rest,
            quantityDelta: quantity_delta
        });
        res.json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
export async function removeReusableModifierOptionIngredient(req, res, next) {
    try {
        const { restaurantId, staffId } = getAuthContext(req);
        const { optionId, ingredientId } = req.params;
        const result = await modifierModel.removeReusableModifierOptionIngredient({ restaurantId, staffId, optionId, ingredientId });
        res.json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
export async function attachModifierGroupToProduct(req, res, next) {
    try {
        const { restaurantId, staffId } = getAuthContext(req);
        const { productId } = req.params;
        const { group_id, min_select_override, max_select_override, active_override, sort_order_override, ...rest } = req.body;
        const result = await modifierModel.attachModifierGroupToProduct({
            restaurantId,
            staffId,
            productId,
            groupId: group_id,
            ...rest,
            minSelectOverride: min_select_override,
            maxSelectOverride: max_select_override,
            activeOverride: active_override,
            sortOrderOverride: sort_order_override
        });
        res.json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
export async function detachModifierGroupFromProduct(req, res, next) {
    try {
        const { restaurantId, staffId } = getAuthContext(req);
        const { productId, groupId } = req.params;
        const result = await modifierModel.detachModifierGroupFromProduct({ restaurantId, staffId, productId, groupId });
        res.json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
export async function getProductModifierGroups(req, res, next) {
    try {
        const { restaurantId } = getAuthContext(req);
        const { productId } = req.params;
        const activeOnly = req.query.active === 'true';
        const groups = await modifierModel.getProductModifierGroups(restaurantId, productId, activeOnly);
        res.json({ data: groups });
    }
    catch (error) {
        next(error);
    }
}
//# sourceMappingURL=category.controller.js.map
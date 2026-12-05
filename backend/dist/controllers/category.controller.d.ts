import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import { z } from 'zod';
declare const CreateCategorySchema: z.ZodObject<{
    name: z.ZodString;
    display_name: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    name: string;
    display_name?: string | undefined;
    description?: string | undefined;
}, {
    name: string;
    display_name?: string | undefined;
    description?: string | undefined;
}>;
declare const UpdateCategorySchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    display_name: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    name?: string | undefined;
    display_name?: string | undefined;
    description?: string | undefined;
}, {
    name?: string | undefined;
    display_name?: string | undefined;
    description?: string | undefined;
}>;
declare const DeleteCategorySchema: z.ZodObject<{}, "strip", z.ZodTypeAny, {}, {}>;
export { CreateCategorySchema, UpdateCategorySchema, DeleteCategorySchema };
export declare function getBusinessTypes(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function getCategoryTemplates(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function getCategories(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function getCategory(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function createCategory(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function updateCategory(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function deleteCategory(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function applyCategoryTemplate(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function getRestaurantBusinessType(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function setRestaurantBusinessType(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function getReusableModifierGroups(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function getReusableModifierGroup(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function createReusableModifierGroup(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function updateReusableModifierGroup(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function deleteReusableModifierGroup(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function createReusableModifierOption(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function updateReusableModifierOption(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function deleteReusableModifierOption(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function addReusableModifierOptionIngredient(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function removeReusableModifierOptionIngredient(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function attachModifierGroupToProduct(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function detachModifierGroupFromProduct(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function getProductModifierGroups(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
//# sourceMappingURL=category.controller.d.ts.map
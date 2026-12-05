import { z } from 'zod';
const UUID = z.string().uuid();
export const KioskSettingsSchema = z.object({
    enabled: z.boolean(),
    payment_mode: z.literal('pay_at_counter'),
    idle_timeout_seconds: z.number().int().min(30).max(900),
    pickup_instructions: z.string().trim().max(500),
    welcome_message: z.string().trim().max(240),
});
export const KioskMenuSchema = z.object({
    categories: z.array(z.object({
        category_key: z.string().trim().min(1).max(80),
        display_name: z.string().trim().min(1).max(120),
        visible: z.boolean(),
        sort_order: z.number().int().min(0).max(10000),
    })).max(100),
    items: z.array(z.object({
        product_id: UUID,
        visible: z.boolean(),
        sort_order: z.number().int().min(0).max(100000),
        description: z.string().trim().max(500),
    })).max(1000),
}).superRefine((data, ctx) => {
    const categories = data.categories.map((row) => row.category_key);
    const products = data.items.map((row) => row.product_id);
    if (new Set(categories).size !== categories.length) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['categories'], message: 'Category keys must be unique' });
    }
    if (new Set(products).size !== products.length) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['items'], message: 'Products must be unique' });
    }
});
const ModifierOptionSchema = z.object({
    id: UUID.optional(),
    name: z.string().trim().min(1).max(120),
    price_delta: z.number().min(-100000).max(100000),
    active: z.boolean(),
    sort_order: z.number().int().min(0).max(10000),
    ingredients: z.array(z.object({
        ingredient_id: UUID,
        quantity_delta: z.number().finite().refine((value) => value !== 0),
    })).max(100),
}).superRefine((data, ctx) => {
    const ingredients = data.ingredients.map((row) => row.ingredient_id);
    if (new Set(ingredients).size !== ingredients.length) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['ingredients'], message: 'Ingredient effects must be unique' });
    }
});
export const KioskModifiersSchema = z.object({
    groups: z.array(z.object({
        id: UUID.optional(),
        name: z.string().trim().min(1).max(120),
        min_select: z.number().int().min(0).max(20),
        max_select: z.number().int().min(0).max(20),
        active: z.boolean(),
        sort_order: z.number().int().min(0).max(10000),
        options: z.array(ModifierOptionSchema).max(100),
    }).superRefine((group, ctx) => {
        if (group.max_select < group.min_select || group.max_select > group.options.length) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['max_select'], message: 'Invalid modifier selection limits' });
        }
    })).max(50),
}).superRefine((data, ctx) => {
    const names = data.groups.map((group) => group.name.toLocaleLowerCase());
    if (new Set(names).size !== names.length) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['groups'], message: 'Modifier group names must be unique per product' });
    }
});
export const KioskPairSchema = z.object({
    code: z.string().regex(/^[a-f0-9]{20}$/i),
    name: z.string().trim().min(1).max(120),
});
export const KioskPairingCodeSchema = z.object({
    device_id: UUID.optional(),
});
export const KioskDeviceUpdateSchema = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    status: z.enum(['active', 'disabled']).optional(),
}).refine((data) => data.name !== undefined || data.status !== undefined);
export const KioskOrderSchema = z.object({
    lines: z.array(z.object({
        product_id: UUID,
        quantity: z.number().int().min(1).max(1000),
        modifier_ids: z.array(UUID).max(100),
    })).min(1).max(100),
});
export const KioskFulfillmentSchema = z.object({
    status: z.enum(['ready', 'completed']),
});
//# sourceMappingURL=kiosk.validation.js.map
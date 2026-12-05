import { z } from 'zod';
export { z };
export const RoleSchema = z.enum(['owner', 'manager', 'cashier', 'stock']);
export const StaffStatusSchema = z.enum(['active', 'inactive']);
export const SaleStatusSchema = z.enum(['draft', 'confirmed']);
export const StockMoveTypeSchema = z.enum(['opening', 'delivery', 'count', 'waste']);
export const UnitSchema = z.enum(['kg', 'l', 'pc', 'bt']);
export const RequestKindSchema = z.enum([
    'count', 'price', 'purchase', 'correction', 'discount', 'refund', 'cancel',
]);
export const RequestStatusSchema = z.enum(['pending', 'approved', 'rejected']);
export const ExpenseCategorySchema = z.enum([
    'electricity', 'water', 'rent', 'telecom', 'maintenance', 'equipment', 'wages', 'services', 'other'
]);
export const AdjustmentKindSchema = z.enum(['discount', 'refund', 'cancel']);
export const UUIDSchema = z.string().uuid();
export const PositiveNumericSchema = z.number().nonnegative();
export const EmailSchema = z.string().email();
export const PasswordSchema = z.string().min(6);
export const RegisterStaffSchema = z.object({
    restaurant_name: z.string().trim().min(1).max(180),
    name: z.string().min(1),
    email: EmailSchema,
    password: PasswordSchema,
});
export const CreateStaffSchema = z.object({
    name: z.string().trim().min(1).max(180),
    email: EmailSchema,
    password: PasswordSchema,
    role: RoleSchema,
    status: StaffStatusSchema.default('active'),
    access: z.array(z.string()).default([]),
    lang: z.string().default('en'),
    theme: z.string().default('olive'),
    mode: z.string().default('light'),
    position: z.string().max(180).optional(),
    address: z.string().max(300).optional(),
    phone: z.string().max(50).optional(),
    start_date: z.union([z.string().date(), z.literal('')]).optional(),
    end_date: z.union([z.string().date(), z.literal('')]).optional(),
});
export const LoginSchema = z.object({
    email: EmailSchema,
    password: z.string().min(1),
});
export const RefreshSchema = z.object({
    refresh_token: z.string().min(1).optional(),
}).optional();
export const CreateSaleSchema = z.object({
    restaurant_id: UUIDSchema.optional(),
    status: SaleStatusSchema.default('draft'),
    date: z.string().date().default(() => new Date().toISOString().slice(0, 10)),
    lines: z.array(z.object({
        product_id: UUIDSchema,
        qty: z.number().int().min(1).max(1000),
    })).min(1).max(100),
});
export const CreateSaleLineSchema = z.object({
    product_id: UUIDSchema,
    qty: z.number().int().min(1).max(1000),
});
export const CreateIngredientSchema = z.object({
    restaurant_id: UUIDSchema.optional(),
    name: z.string().trim().min(1).max(180),
    code: z.string().optional(),
    category: z.string().optional(),
    unit: UnitSchema.optional(),
    qty: z.literal(0).default(0),
    avg_cost: z.literal(0).default(0),
    tolerance: PositiveNumericSchema.default(0.5),
    min_qty: PositiveNumericSchema.default(0),
    active: z.number().int().min(0).max(1).default(1),
});
export const ImportIngredientsSchema = z.object({
    restaurant_id: UUIDSchema.optional(),
    rows: z.array(z.object({
        name: z.string().trim().min(1).max(180),
        code: z.string().trim().min(1).max(32),
        category: z.string().optional(),
        unit: UnitSchema,
        min_qty: PositiveNumericSchema.default(0),
        tolerance: PositiveNumericSchema.default(0.5),
    })).min(1).max(500),
});
export const CreateProductSchema = z.object({
    restaurant_id: UUIDSchema.optional(),
    name: z.string().trim().min(1).max(180),
    code: z.string().optional(),
    category_id: UUIDSchema.optional(),
    category: z.string().optional(),
    price: PositiveNumericSchema.default(0),
    edit_price: PositiveNumericSchema.default(0),
    active: z.number().int().min(0).max(1).default(1),
    recipe: z.array(z.object({
        ingredient_id: UUIDSchema,
        quantity: z.number().positive(),
    })).max(200).optional(),
});
export const CreateRecipeSchema = z.object({
    product_id: UUIDSchema,
    ingredient_id: UUIDSchema,
    quantity: z.number().positive(),
});
export const CreateSupplierSchema = z.object({
    restaurant_id: UUIDSchema.optional(),
    name: z.string().trim().min(1).max(180),
    contact: z.string().optional(),
    email: z.string().email().optional(),
    phone: z.string().optional(),
});
export const CreatePurchaseOrderSchema = z.object({
    restaurant_id: UUIDSchema.optional(),
    supplier_id: UUIDSchema,
    ingredient_id: UUIDSchema,
    qty: PositiveNumericSchema,
    price: PositiveNumericSchema,
    status: z.enum(['draft', 'pending']).optional(),
    submit: z.boolean().default(false),
    date: z.string().date(),
    expected: z.string().date().optional(),
    actor_id: UUIDSchema.optional(),
    note: z.string().optional(),
});
export const CreateReceiptSchema = z.object({
    restaurant_id: UUIDSchema.optional(),
    order_id: UUIDSchema,
    supplier_id: UUIDSchema.optional(),
    ingredient_id: UUIDSchema.optional(),
    qty: PositiveNumericSchema,
    price: PositiveNumericSchema,
    ref: z.string().optional(),
    date: z.string().date(),
    actor_id: UUIDSchema.optional(),
});
export const CreateStockMoveSchema = z.object({
    restaurant_id: UUIDSchema.optional(),
    ingredient_id: UUIDSchema,
    qty: PositiveNumericSchema.optional(),
    actual: PositiveNumericSchema.optional(),
    expected: PositiveNumericSchema.optional(),
    type: StockMoveTypeSchema,
    ref_id: UUIDSchema.optional(),
    actor_id: UUIDSchema.optional(),
    date: z.string().date(),
    note: z.string().optional(),
    price: PositiveNumericSchema.optional(),
}).superRefine((data, ctx) => {
    if (data.type === 'count' && data.actual === undefined) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['actual'], message: 'actual is required for stock counts' });
    }
    if (data.type !== 'count' && data.qty === undefined) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['qty'], message: 'qty is required for this movement' });
    }
});
export const CreateExpenseSchema = z.object({
    restaurant_id: UUIDSchema.optional(),
    category: ExpenseCategorySchema,
    amount: PositiveNumericSchema,
    date: z.string().date(),
    actor_id: UUIDSchema.optional(),
    note: z.string().optional(),
    title: z.string().max(180).optional(),
    status: z.enum(['draft', 'paid', 'unpaid']).optional(),
    due_date: z.string().date().optional(),
    paid_date: z.string().date().optional(),
    archived: z.literal(false).optional(),
});
export const CreateRequestSchema = z.object({
    restaurant_id: UUIDSchema.optional(),
    kind: RequestKindSchema,
    ref: UUIDSchema.optional(),
    impact: PositiveNumericSchema.default(0),
    details: z.record(z.unknown()).default({}),
    actor_id: UUIDSchema.optional(),
    date: z.string().date().default(() => new Date().toISOString().slice(0, 10)),
});
export const CreateQuoteSchema = z.object({
    restaurant_id: UUIDSchema.optional(),
    supplier_id: UUIDSchema,
    ingredient_id: UUIDSchema,
    price: PositiveNumericSchema,
    date: z.string().date(),
});
export const CreateIngredientUsageSchema = z.object({
    recipe_id: UUIDSchema,
    ingredient_id: UUIDSchema,
    quantity: z.number().positive(),
});
export const CreatePaymentSchema = z.object({
    sale_id: UUIDSchema,
    cash: PositiveNumericSchema.default(0),
    card: PositiveNumericSchema.default(0),
    date: z.string().date(),
    actor_id: UUIDSchema.optional(),
    ref: z.string().default(''),
});
export const CreateAdjustmentSchema = z.object({
    restaurant_id: UUIDSchema.optional(),
    request_id: UUIDSchema.optional(),
    sale_id: UUIDSchema.optional(),
    line_id: UUIDSchema.optional(),
    kind: AdjustmentKindSchema.optional(),
    amount: PositiveNumericSchema.optional(),
    impact: PositiveNumericSchema.optional(),
    outcome: z.enum(['consumed', 'returned', 'wasted']).default('consumed'),
    ref: z.string().max(120).optional(),
}).superRefine((data, ctx) => {
    if (!data.request_id && (!data.sale_id || !data.kind || data.amount === undefined || data.impact === undefined)) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['request_id'],
            message: 'An approved request is required for sale corrections',
        });
    }
});
export const CreateExpenseRuleSchema = z.object({
    restaurant_id: UUIDSchema.optional(),
    amount: PositiveNumericSchema,
    title: z.string().max(180).optional(),
    category: ExpenseCategorySchema.optional(),
    frequency: z.enum(['weekly', 'monthly', 'yearly']).optional(),
    mode: z.enum(['automatic', 'review']).default('review'),
    next_run: z.string().date().optional(),
    active: z.boolean().optional(),
});
export const CreateFileSchema = z.object({
    name: z.string().trim().min(1).max(255),
    mime: z.string().trim().min(1).max(255),
    size: z.number().int().nonnegative().max(2_147_483_647),
    path: z.string().trim().min(1).max(2048),
});
//# sourceMappingURL=validation.js.map
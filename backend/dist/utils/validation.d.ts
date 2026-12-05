import { z } from 'zod';
export { z };
export declare const RoleSchema: z.ZodEnum<["owner", "manager", "cashier", "stock"]>;
export declare const StaffStatusSchema: z.ZodEnum<["active", "inactive"]>;
export declare const SaleStatusSchema: z.ZodEnum<["draft", "confirmed"]>;
export declare const StockMoveTypeSchema: z.ZodEnum<["opening", "delivery", "count", "waste"]>;
export declare const UnitSchema: z.ZodEnum<["kg", "l", "pc", "bt"]>;
export declare const RequestKindSchema: z.ZodEnum<["count", "price", "purchase", "correction", "discount", "refund", "cancel"]>;
export declare const RequestStatusSchema: z.ZodEnum<["pending", "approved", "rejected"]>;
export declare const ExpenseCategorySchema: z.ZodEnum<["electricity", "water", "rent", "telecom", "maintenance", "equipment", "wages", "services", "other"]>;
export declare const AdjustmentKindSchema: z.ZodEnum<["discount", "refund", "cancel"]>;
export declare const UUIDSchema: z.ZodString;
export declare const PositiveNumericSchema: z.ZodNumber;
export declare const EmailSchema: z.ZodString;
export declare const PasswordSchema: z.ZodString;
export declare const RegisterStaffSchema: z.ZodObject<{
    restaurant_name: z.ZodString;
    name: z.ZodString;
    email: z.ZodString;
    password: z.ZodString;
}, "strip", z.ZodTypeAny, {
    email: string;
    name: string;
    restaurant_name: string;
    password: string;
}, {
    email: string;
    name: string;
    restaurant_name: string;
    password: string;
}>;
export declare const CreateStaffSchema: z.ZodObject<{
    name: z.ZodString;
    email: z.ZodString;
    password: z.ZodString;
    role: z.ZodEnum<["owner", "manager", "cashier", "stock"]>;
    status: z.ZodDefault<z.ZodEnum<["active", "inactive"]>>;
    access: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    lang: z.ZodDefault<z.ZodString>;
    theme: z.ZodDefault<z.ZodString>;
    mode: z.ZodDefault<z.ZodString>;
    position: z.ZodOptional<z.ZodString>;
    address: z.ZodOptional<z.ZodString>;
    phone: z.ZodOptional<z.ZodString>;
    start_date: z.ZodOptional<z.ZodUnion<[z.ZodString, z.ZodLiteral<"">]>>;
    end_date: z.ZodOptional<z.ZodUnion<[z.ZodString, z.ZodLiteral<"">]>>;
}, "strip", z.ZodTypeAny, {
    role: "owner" | "cashier" | "stock" | "manager";
    email: string;
    access: string[];
    name: string;
    status: "active" | "inactive";
    lang: string;
    theme: string;
    mode: string;
    password: string;
    position?: string | undefined;
    address?: string | undefined;
    phone?: string | undefined;
    start_date?: string | undefined;
    end_date?: string | undefined;
}, {
    role: "owner" | "cashier" | "stock" | "manager";
    email: string;
    name: string;
    password: string;
    access?: string[] | undefined;
    status?: "active" | "inactive" | undefined;
    lang?: string | undefined;
    theme?: string | undefined;
    mode?: string | undefined;
    position?: string | undefined;
    address?: string | undefined;
    phone?: string | undefined;
    start_date?: string | undefined;
    end_date?: string | undefined;
}>;
export declare const LoginSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodString;
}, "strip", z.ZodTypeAny, {
    email: string;
    password: string;
}, {
    email: string;
    password: string;
}>;
export declare const RefreshSchema: z.ZodOptional<z.ZodObject<{
    refresh_token: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    refresh_token?: string | undefined;
}, {
    refresh_token?: string | undefined;
}>>;
export declare const CreateSaleSchema: z.ZodObject<{
    restaurant_id: z.ZodOptional<z.ZodString>;
    status: z.ZodDefault<z.ZodEnum<["draft", "confirmed"]>>;
    date: z.ZodDefault<z.ZodString>;
    lines: z.ZodArray<z.ZodObject<{
        product_id: z.ZodString;
        qty: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        product_id: string;
        qty: number;
    }, {
        product_id: string;
        qty: number;
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    status: "draft" | "confirmed";
    date: string;
    lines: {
        product_id: string;
        qty: number;
    }[];
    restaurant_id?: string | undefined;
}, {
    lines: {
        product_id: string;
        qty: number;
    }[];
    status?: "draft" | "confirmed" | undefined;
    date?: string | undefined;
    restaurant_id?: string | undefined;
}>;
export declare const CreateSaleLineSchema: z.ZodObject<{
    product_id: z.ZodString;
    qty: z.ZodNumber;
}, "strip", z.ZodTypeAny, {
    product_id: string;
    qty: number;
}, {
    product_id: string;
    qty: number;
}>;
export declare const CreateIngredientSchema: z.ZodObject<{
    restaurant_id: z.ZodOptional<z.ZodString>;
    name: z.ZodString;
    code: z.ZodOptional<z.ZodString>;
    category: z.ZodOptional<z.ZodString>;
    unit: z.ZodOptional<z.ZodEnum<["kg", "l", "pc", "bt"]>>;
    qty: z.ZodDefault<z.ZodLiteral<0>>;
    avg_cost: z.ZodDefault<z.ZodLiteral<0>>;
    tolerance: z.ZodDefault<z.ZodNumber>;
    min_qty: z.ZodDefault<z.ZodNumber>;
    active: z.ZodDefault<z.ZodNumber>;
}, "strip", z.ZodTypeAny, {
    active: number;
    name: string;
    qty: 0;
    avg_cost: 0;
    tolerance: number;
    min_qty: number;
    code?: string | undefined;
    restaurant_id?: string | undefined;
    category?: string | undefined;
    unit?: "kg" | "l" | "pc" | "bt" | undefined;
}, {
    name: string;
    active?: number | undefined;
    code?: string | undefined;
    restaurant_id?: string | undefined;
    qty?: 0 | undefined;
    category?: string | undefined;
    unit?: "kg" | "l" | "pc" | "bt" | undefined;
    avg_cost?: 0 | undefined;
    tolerance?: number | undefined;
    min_qty?: number | undefined;
}>;
export declare const ImportIngredientsSchema: z.ZodObject<{
    restaurant_id: z.ZodOptional<z.ZodString>;
    rows: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        code: z.ZodString;
        category: z.ZodOptional<z.ZodString>;
        unit: z.ZodEnum<["kg", "l", "pc", "bt"]>;
        min_qty: z.ZodDefault<z.ZodNumber>;
        tolerance: z.ZodDefault<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        name: string;
        code: string;
        unit: "kg" | "l" | "pc" | "bt";
        tolerance: number;
        min_qty: number;
        category?: string | undefined;
    }, {
        name: string;
        code: string;
        unit: "kg" | "l" | "pc" | "bt";
        category?: string | undefined;
        tolerance?: number | undefined;
        min_qty?: number | undefined;
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    rows: {
        name: string;
        code: string;
        unit: "kg" | "l" | "pc" | "bt";
        tolerance: number;
        min_qty: number;
        category?: string | undefined;
    }[];
    restaurant_id?: string | undefined;
}, {
    rows: {
        name: string;
        code: string;
        unit: "kg" | "l" | "pc" | "bt";
        category?: string | undefined;
        tolerance?: number | undefined;
        min_qty?: number | undefined;
    }[];
    restaurant_id?: string | undefined;
}>;
export declare const CreateProductSchema: z.ZodObject<{
    restaurant_id: z.ZodOptional<z.ZodString>;
    name: z.ZodString;
    code: z.ZodOptional<z.ZodString>;
    category_id: z.ZodOptional<z.ZodString>;
    category: z.ZodOptional<z.ZodString>;
    price: z.ZodDefault<z.ZodNumber>;
    edit_price: z.ZodDefault<z.ZodNumber>;
    active: z.ZodDefault<z.ZodNumber>;
    recipe: z.ZodOptional<z.ZodArray<z.ZodObject<{
        ingredient_id: z.ZodString;
        quantity: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        ingredient_id: string;
        quantity: number;
    }, {
        ingredient_id: string;
        quantity: number;
    }>, "many">>;
}, "strip", z.ZodTypeAny, {
    active: number;
    name: string;
    price: number;
    edit_price: number;
    code?: string | undefined;
    restaurant_id?: string | undefined;
    category?: string | undefined;
    category_id?: string | undefined;
    recipe?: {
        ingredient_id: string;
        quantity: number;
    }[] | undefined;
}, {
    name: string;
    active?: number | undefined;
    price?: number | undefined;
    code?: string | undefined;
    restaurant_id?: string | undefined;
    category?: string | undefined;
    category_id?: string | undefined;
    edit_price?: number | undefined;
    recipe?: {
        ingredient_id: string;
        quantity: number;
    }[] | undefined;
}>;
export declare const CreateRecipeSchema: z.ZodObject<{
    product_id: z.ZodString;
    ingredient_id: z.ZodString;
    quantity: z.ZodNumber;
}, "strip", z.ZodTypeAny, {
    product_id: string;
    ingredient_id: string;
    quantity: number;
}, {
    product_id: string;
    ingredient_id: string;
    quantity: number;
}>;
export declare const CreateSupplierSchema: z.ZodObject<{
    restaurant_id: z.ZodOptional<z.ZodString>;
    name: z.ZodString;
    contact: z.ZodOptional<z.ZodString>;
    email: z.ZodOptional<z.ZodString>;
    phone: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    name: string;
    email?: string | undefined;
    phone?: string | undefined;
    restaurant_id?: string | undefined;
    contact?: string | undefined;
}, {
    name: string;
    email?: string | undefined;
    phone?: string | undefined;
    restaurant_id?: string | undefined;
    contact?: string | undefined;
}>;
export declare const CreatePurchaseOrderSchema: z.ZodObject<{
    restaurant_id: z.ZodOptional<z.ZodString>;
    supplier_id: z.ZodString;
    ingredient_id: z.ZodString;
    qty: z.ZodNumber;
    price: z.ZodNumber;
    status: z.ZodOptional<z.ZodEnum<["draft", "pending"]>>;
    submit: z.ZodDefault<z.ZodBoolean>;
    date: z.ZodString;
    expected: z.ZodOptional<z.ZodString>;
    actor_id: z.ZodOptional<z.ZodString>;
    note: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    price: number;
    date: string;
    qty: number;
    ingredient_id: string;
    supplier_id: string;
    submit: boolean;
    status?: "draft" | "pending" | undefined;
    expected?: string | undefined;
    restaurant_id?: string | undefined;
    actor_id?: string | undefined;
    note?: string | undefined;
}, {
    price: number;
    date: string;
    qty: number;
    ingredient_id: string;
    supplier_id: string;
    status?: "draft" | "pending" | undefined;
    expected?: string | undefined;
    restaurant_id?: string | undefined;
    submit?: boolean | undefined;
    actor_id?: string | undefined;
    note?: string | undefined;
}>;
export declare const CreateReceiptSchema: z.ZodObject<{
    restaurant_id: z.ZodOptional<z.ZodString>;
    order_id: z.ZodString;
    supplier_id: z.ZodOptional<z.ZodString>;
    ingredient_id: z.ZodOptional<z.ZodString>;
    qty: z.ZodNumber;
    price: z.ZodNumber;
    ref: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    actor_id: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    price: number;
    date: string;
    qty: number;
    order_id: string;
    restaurant_id?: string | undefined;
    ingredient_id?: string | undefined;
    supplier_id?: string | undefined;
    actor_id?: string | undefined;
    ref?: string | undefined;
}, {
    price: number;
    date: string;
    qty: number;
    order_id: string;
    restaurant_id?: string | undefined;
    ingredient_id?: string | undefined;
    supplier_id?: string | undefined;
    actor_id?: string | undefined;
    ref?: string | undefined;
}>;
export declare const CreateStockMoveSchema: z.ZodEffects<z.ZodObject<{
    restaurant_id: z.ZodOptional<z.ZodString>;
    ingredient_id: z.ZodString;
    qty: z.ZodOptional<z.ZodNumber>;
    actual: z.ZodOptional<z.ZodNumber>;
    expected: z.ZodOptional<z.ZodNumber>;
    type: z.ZodEnum<["opening", "delivery", "count", "waste"]>;
    ref_id: z.ZodOptional<z.ZodString>;
    actor_id: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    note: z.ZodOptional<z.ZodString>;
    price: z.ZodOptional<z.ZodNumber>;
}, "strip", z.ZodTypeAny, {
    type: "count" | "opening" | "delivery" | "waste";
    date: string;
    ingredient_id: string;
    price?: number | undefined;
    expected?: number | undefined;
    restaurant_id?: string | undefined;
    qty?: number | undefined;
    actor_id?: string | undefined;
    note?: string | undefined;
    actual?: number | undefined;
    ref_id?: string | undefined;
}, {
    type: "count" | "opening" | "delivery" | "waste";
    date: string;
    ingredient_id: string;
    price?: number | undefined;
    expected?: number | undefined;
    restaurant_id?: string | undefined;
    qty?: number | undefined;
    actor_id?: string | undefined;
    note?: string | undefined;
    actual?: number | undefined;
    ref_id?: string | undefined;
}>, {
    type: "count" | "opening" | "delivery" | "waste";
    date: string;
    ingredient_id: string;
    price?: number | undefined;
    expected?: number | undefined;
    restaurant_id?: string | undefined;
    qty?: number | undefined;
    actor_id?: string | undefined;
    note?: string | undefined;
    actual?: number | undefined;
    ref_id?: string | undefined;
}, {
    type: "count" | "opening" | "delivery" | "waste";
    date: string;
    ingredient_id: string;
    price?: number | undefined;
    expected?: number | undefined;
    restaurant_id?: string | undefined;
    qty?: number | undefined;
    actor_id?: string | undefined;
    note?: string | undefined;
    actual?: number | undefined;
    ref_id?: string | undefined;
}>;
export declare const CreateExpenseSchema: z.ZodObject<{
    restaurant_id: z.ZodOptional<z.ZodString>;
    category: z.ZodEnum<["electricity", "water", "rent", "telecom", "maintenance", "equipment", "wages", "services", "other"]>;
    amount: z.ZodNumber;
    date: z.ZodString;
    actor_id: z.ZodOptional<z.ZodString>;
    note: z.ZodOptional<z.ZodString>;
    title: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<["draft", "paid", "unpaid"]>>;
    due_date: z.ZodOptional<z.ZodString>;
    paid_date: z.ZodOptional<z.ZodString>;
    archived: z.ZodOptional<z.ZodLiteral<false>>;
}, "strip", z.ZodTypeAny, {
    date: string;
    category: "electricity" | "water" | "rent" | "telecom" | "maintenance" | "equipment" | "wages" | "services" | "other";
    amount: number;
    status?: "draft" | "paid" | "unpaid" | undefined;
    restaurant_id?: string | undefined;
    actor_id?: string | undefined;
    note?: string | undefined;
    title?: string | undefined;
    due_date?: string | undefined;
    paid_date?: string | undefined;
    archived?: false | undefined;
}, {
    date: string;
    category: "electricity" | "water" | "rent" | "telecom" | "maintenance" | "equipment" | "wages" | "services" | "other";
    amount: number;
    status?: "draft" | "paid" | "unpaid" | undefined;
    restaurant_id?: string | undefined;
    actor_id?: string | undefined;
    note?: string | undefined;
    title?: string | undefined;
    due_date?: string | undefined;
    paid_date?: string | undefined;
    archived?: false | undefined;
}>;
export declare const CreateRequestSchema: z.ZodObject<{
    restaurant_id: z.ZodOptional<z.ZodString>;
    kind: z.ZodEnum<["count", "price", "purchase", "correction", "discount", "refund", "cancel"]>;
    ref: z.ZodOptional<z.ZodString>;
    impact: z.ZodDefault<z.ZodNumber>;
    details: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
    actor_id: z.ZodOptional<z.ZodString>;
    date: z.ZodDefault<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    date: string;
    kind: "count" | "purchase" | "discount" | "refund" | "cancel" | "price" | "correction";
    impact: number;
    details: Record<string, unknown>;
    restaurant_id?: string | undefined;
    actor_id?: string | undefined;
    ref?: string | undefined;
}, {
    kind: "count" | "purchase" | "discount" | "refund" | "cancel" | "price" | "correction";
    date?: string | undefined;
    restaurant_id?: string | undefined;
    actor_id?: string | undefined;
    ref?: string | undefined;
    impact?: number | undefined;
    details?: Record<string, unknown> | undefined;
}>;
export declare const CreateQuoteSchema: z.ZodObject<{
    restaurant_id: z.ZodOptional<z.ZodString>;
    supplier_id: z.ZodString;
    ingredient_id: z.ZodString;
    price: z.ZodNumber;
    date: z.ZodString;
}, "strip", z.ZodTypeAny, {
    price: number;
    date: string;
    ingredient_id: string;
    supplier_id: string;
    restaurant_id?: string | undefined;
}, {
    price: number;
    date: string;
    ingredient_id: string;
    supplier_id: string;
    restaurant_id?: string | undefined;
}>;
export declare const CreateIngredientUsageSchema: z.ZodObject<{
    recipe_id: z.ZodString;
    ingredient_id: z.ZodString;
    quantity: z.ZodNumber;
}, "strip", z.ZodTypeAny, {
    ingredient_id: string;
    quantity: number;
    recipe_id: string;
}, {
    ingredient_id: string;
    quantity: number;
    recipe_id: string;
}>;
export declare const CreatePaymentSchema: z.ZodObject<{
    sale_id: z.ZodString;
    cash: z.ZodDefault<z.ZodNumber>;
    card: z.ZodDefault<z.ZodNumber>;
    date: z.ZodString;
    actor_id: z.ZodOptional<z.ZodString>;
    ref: z.ZodDefault<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    date: string;
    ref: string;
    sale_id: string;
    cash: number;
    card: number;
    actor_id?: string | undefined;
}, {
    date: string;
    sale_id: string;
    actor_id?: string | undefined;
    ref?: string | undefined;
    cash?: number | undefined;
    card?: number | undefined;
}>;
export declare const CreateAdjustmentSchema: z.ZodEffects<z.ZodObject<{
    restaurant_id: z.ZodOptional<z.ZodString>;
    request_id: z.ZodOptional<z.ZodString>;
    sale_id: z.ZodOptional<z.ZodString>;
    line_id: z.ZodOptional<z.ZodString>;
    kind: z.ZodOptional<z.ZodEnum<["discount", "refund", "cancel"]>>;
    amount: z.ZodOptional<z.ZodNumber>;
    impact: z.ZodOptional<z.ZodNumber>;
    outcome: z.ZodDefault<z.ZodEnum<["consumed", "returned", "wasted"]>>;
    ref: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    outcome: "consumed" | "returned" | "wasted";
    restaurant_id?: string | undefined;
    ref?: string | undefined;
    amount?: number | undefined;
    kind?: "discount" | "refund" | "cancel" | undefined;
    impact?: number | undefined;
    sale_id?: string | undefined;
    request_id?: string | undefined;
    line_id?: string | undefined;
}, {
    restaurant_id?: string | undefined;
    ref?: string | undefined;
    amount?: number | undefined;
    kind?: "discount" | "refund" | "cancel" | undefined;
    impact?: number | undefined;
    sale_id?: string | undefined;
    request_id?: string | undefined;
    line_id?: string | undefined;
    outcome?: "consumed" | "returned" | "wasted" | undefined;
}>, {
    outcome: "consumed" | "returned" | "wasted";
    restaurant_id?: string | undefined;
    ref?: string | undefined;
    amount?: number | undefined;
    kind?: "discount" | "refund" | "cancel" | undefined;
    impact?: number | undefined;
    sale_id?: string | undefined;
    request_id?: string | undefined;
    line_id?: string | undefined;
}, {
    restaurant_id?: string | undefined;
    ref?: string | undefined;
    amount?: number | undefined;
    kind?: "discount" | "refund" | "cancel" | undefined;
    impact?: number | undefined;
    sale_id?: string | undefined;
    request_id?: string | undefined;
    line_id?: string | undefined;
    outcome?: "consumed" | "returned" | "wasted" | undefined;
}>;
export declare const CreateExpenseRuleSchema: z.ZodObject<{
    restaurant_id: z.ZodOptional<z.ZodString>;
    amount: z.ZodNumber;
    title: z.ZodOptional<z.ZodString>;
    category: z.ZodOptional<z.ZodEnum<["electricity", "water", "rent", "telecom", "maintenance", "equipment", "wages", "services", "other"]>>;
    frequency: z.ZodOptional<z.ZodEnum<["weekly", "monthly", "yearly"]>>;
    mode: z.ZodDefault<z.ZodEnum<["automatic", "review"]>>;
    next_run: z.ZodOptional<z.ZodString>;
    active: z.ZodOptional<z.ZodBoolean>;
}, "strip", z.ZodTypeAny, {
    mode: "automatic" | "review";
    amount: number;
    active?: boolean | undefined;
    restaurant_id?: string | undefined;
    category?: "electricity" | "water" | "rent" | "telecom" | "maintenance" | "equipment" | "wages" | "services" | "other" | undefined;
    title?: string | undefined;
    frequency?: "weekly" | "monthly" | "yearly" | undefined;
    next_run?: string | undefined;
}, {
    amount: number;
    active?: boolean | undefined;
    mode?: "automatic" | "review" | undefined;
    restaurant_id?: string | undefined;
    category?: "electricity" | "water" | "rent" | "telecom" | "maintenance" | "equipment" | "wages" | "services" | "other" | undefined;
    title?: string | undefined;
    frequency?: "weekly" | "monthly" | "yearly" | undefined;
    next_run?: string | undefined;
}>;
export declare const CreateFileSchema: z.ZodObject<{
    name: z.ZodString;
    mime: z.ZodString;
    size: z.ZodNumber;
    path: z.ZodString;
}, "strip", z.ZodTypeAny, {
    name: string;
    path: string;
    mime: string;
    size: number;
}, {
    name: string;
    path: string;
    mime: string;
    size: number;
}>;
//# sourceMappingURL=validation.d.ts.map
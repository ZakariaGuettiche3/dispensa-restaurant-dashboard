import { PoolClient } from 'pg';
export declare function audit(client: PoolClient, restaurantId: string, staffId: string | null, action: string, ref: string | null, before: unknown, after: unknown): Promise<void>;
type SaleLineInput = {
    product_id: string;
    qty: number;
};
export declare function saveSale(input: {
    restaurantId: string;
    staffId: string;
    lines: SaleLineInput[];
    status: 'draft' | 'confirmed';
    date: string;
}): Promise<any>;
export declare function createKioskSale(input: {
    restaurantId: string;
    deviceId: string;
    idempotencyKey: string;
    lines: Array<{
        product_id: string;
        quantity: number;
        modifier_ids: string[];
    }>;
}): Promise<{
    sale: any;
    replayed: boolean;
}>;
export declare function confirmExistingSale(restaurantId: string, staffId: string, saleId: string, date: string): Promise<any>;
export declare function addSaleLineToDraft(input: {
    restaurantId: string;
    staffId: string;
    saleId: string;
    productId: string;
    qty: number;
}): Promise<any>;
export declare function createStockMovement(input: {
    restaurantId: string;
    staffId: string;
    ingredientId: string;
    type: 'opening' | 'delivery' | 'count' | 'waste';
    qty?: number;
    actual?: number;
    expected?: number;
    date: string;
    note?: string;
    price?: number;
    refId?: string;
}): Promise<any>;
export declare function deactivateIngredient(input: {
    restaurantId: string;
    staffId: string;
    ingredientId: string;
}): Promise<any>;
export declare function receivePurchaseOrder(input: {
    restaurantId: string;
    staffId: string;
    orderId: string;
    qty: number;
    price: number;
    date: string;
    ref?: string;
    supplierId?: string;
    ingredientId?: string;
}): Promise<any>;
export declare function recordPayment(input: {
    restaurantId: string;
    staffId: string;
    saleId: string;
    cash: number;
    card: number;
    date: string;
    ref?: string;
}): Promise<any>;
export declare function saveProduct(input: {
    restaurantId: string;
    staffId: string;
    id?: string;
    name?: string;
    code?: string;
    category?: string;
    category_id?: string;
    price?: number;
    edit_price?: number;
    active?: number;
    recipe?: Array<{
        ingredient_id: string;
        quantity: number;
    }>;
}): Promise<any>;
export declare function savePurchaseOrder(input: {
    restaurantId: string;
    staffId: string;
    id?: string;
    supplierId: string;
    ingredientId: string;
    qty: number;
    price: number;
    date: string;
    expected?: string;
    note?: string;
    submit: boolean;
}): Promise<any>;
export declare function decideRequest(input: {
    restaurantId: string;
    staffId: string;
    requestId: string;
    status: 'approved' | 'rejected';
    date: string;
}): Promise<any>;
export declare function createApprovalRequest(input: {
    restaurantId: string;
    staffId: string;
    kind: string;
    ref?: string;
    impact: number;
    details: Record<string, unknown>;
    date: string;
}): Promise<any>;
export declare function applyApprovedCorrection(input: {
    restaurantId: string;
    staffId: string;
    requestId: string;
    outcome: 'consumed' | 'returned' | 'wasted';
    ref?: string;
    date: string;
}): Promise<any>;
export declare function importIngredients(input: {
    restaurantId: string;
    staffId: string;
    rows: Array<{
        name: string;
        code: string;
        category?: string;
        unit: string;
        min_qty: number;
        tolerance: number;
    }>;
}): Promise<{
    created: number;
    rows: any[];
}>;
export declare function runExpenseRule(input: {
    restaurantId: string;
    staffId: string;
    ruleId: string;
    date: string;
}): Promise<any>;
export declare function saveExpenseRule(input: {
    restaurantId: string;
    staffId: string;
    id?: string;
    amount?: number;
    title?: string;
    category?: string;
    frequency?: string;
    nextRun?: string;
    mode?: 'automatic' | 'review';
    active?: boolean;
}): Promise<any>;
export declare function saveExpense(input: {
    restaurantId: string;
    staffId: string;
    id?: string;
    category?: string;
    amount?: number;
    date?: string;
    title?: string;
    note?: string;
    status?: 'draft' | 'paid' | 'unpaid';
    due_date?: string;
    paid_date?: string;
}): Promise<any>;
export declare function archiveExpense(restaurantId: string, staffId: string, expenseId: string): Promise<any>;
export {};
//# sourceMappingURL=operations.service.d.ts.map
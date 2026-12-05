export interface Restaurant {
    id: string;
    name: string;
    city?: string;
    timezone: string;
    default_lang: string;
    tolerance: number;
    created_at: Date;
}
export interface Staff {
    id: string;
    restaurant_id: string;
    name: string;
    email: string;
    role: 'owner' | 'manager' | 'cashier' | 'stock';
    status: 'active' | 'inactive';
    access: string[];
    lang: string;
    theme: string;
    mode: string;
    position?: string | null;
    address?: string | null;
    phone?: string | null;
    start_date?: string | null;
    end_date?: string | null;
    password_hash: string;
    created_at: Date;
}
export interface Ingredient {
    id: string;
    restaurant_id: string;
    name: string;
    code?: string;
    category?: string;
    unit?: 'kg' | 'l' | 'pc' | 'bt';
    qty: number;
    avg_cost: number;
    tolerance: number;
    active: number;
    last_count?: number;
    count_date?: Date;
    created_at: Date;
}
export interface Product {
    id: string;
    restaurant_id: string;
    name: string;
    code?: string;
    category?: string;
    price: number;
    edit_price: number;
    active: number;
    created_at: Date;
}
export interface Sale {
    id: string;
    restaurant_id: string;
    staff_id: string;
    status: 'draft' | 'confirmed';
    total: number;
    paid: number;
    date: Date;
    created_at: Date;
}
export interface SaleLine {
    id: string;
    sale_id: string;
    ingredient_id: string;
    qty: number;
    unit: number;
    qty_reversed: number;
    created_at: Date;
}
export interface Payment {
    id: string;
    sale_id: string;
    cash: number;
    card: number;
    date: Date;
    actor_id: string;
    ref: string;
    created_at: Date;
}
export interface PurchaseOrder {
    id: string;
    restaurant_id: string;
    supplier_id: string;
    ingredient_id: string;
    qty: number;
    price: number;
    received: number;
    status: 'draft' | 'pending' | 'partial' | 'received';
    date: Date;
    expected?: Date;
    actor_id: string;
    note?: string;
    created_at: Date;
}
export interface Receipt {
    id: string;
    restaurant_id: string;
    order_id: string;
    supplier_id?: string;
    ingredient_id?: string;
    qty: number;
    price: number;
    ref?: string;
    date: Date;
    actor_id: string;
    created_at: Date;
}
export interface StockMove {
    id: string;
    restaurant_id: string;
    ingredient_id: string;
    qty: number;
    type: 'opening' | 'delivery' | 'count' | 'waste';
    ref_id?: string;
    actor_id?: string;
    date: Date;
    note?: string;
    price?: number;
    created_at: Date;
}
export interface Expense {
    id: string;
    restaurant_id: string;
    category: string;
    amount: number;
    date: Date;
    actor_id: string;
    note?: string;
    file_id?: string;
    remove_file: number;
    created_at: Date;
}
export interface Supplier {
    id: string;
    restaurant_id: string;
    name: string;
    contact?: string;
    email?: string;
    phone?: string;
    active: number;
    created_at: Date;
}
export interface Request {
    id: string;
    restaurant_id: string;
    kind: 'count' | 'price' | 'purchase' | 'correction';
    ref?: string;
    status: 'pending' | 'approved' | 'rejected';
    impact: number;
    details: Record<string, unknown>;
    actor_id: string;
    date: Date;
    created_at: Date;
}
export interface AuditEvent {
    id: string;
    restaurant_id: string;
    staff_id: string;
    action: string;
    ref?: string;
    at: Date;
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    created_at: Date;
}
//# sourceMappingURL=types.d.ts.map
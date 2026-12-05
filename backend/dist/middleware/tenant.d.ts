import { NextFunction, Response } from 'express';
import { AuthRequest } from './auth.js';
declare const ownershipQueries: {
    readonly restaurant: "SELECT 1 FROM restaurants WHERE id = $1 AND id = $2";
    readonly staff: "SELECT 1 FROM staff WHERE id = $1 AND restaurant_id = $2";
    readonly ingredient: "SELECT 1 FROM ingredients WHERE id = $1 AND restaurant_id = $2";
    readonly product: "SELECT 1 FROM products WHERE id = $1 AND restaurant_id = $2";
    readonly supplier: "SELECT 1 FROM suppliers WHERE id = $1 AND restaurant_id = $2";
    readonly quote: "SELECT 1 FROM quotes WHERE id = $1 AND restaurant_id = $2";
    readonly purchaseOrder: "SELECT 1 FROM purchase_orders WHERE id = $1 AND restaurant_id = $2";
    readonly receipt: "SELECT 1 FROM receipts WHERE id = $1 AND restaurant_id = $2";
    readonly stockMove: "SELECT 1 FROM stock_moves WHERE id = $1 AND restaurant_id = $2";
    readonly sale: "SELECT 1 FROM sales WHERE id = $1 AND restaurant_id = $2";
    readonly saleLine: "SELECT 1 FROM sale_lines sl JOIN sales s ON s.id = sl.sale_id\n             WHERE sl.id = $1 AND s.restaurant_id = $2";
    readonly payment: "SELECT 1 FROM payments p JOIN sales s ON s.id = p.sale_id\n            WHERE p.id = $1 AND s.restaurant_id = $2";
    readonly adjustment: "SELECT 1 FROM adjustments WHERE id = $1 AND restaurant_id = $2";
    readonly expense: "SELECT 1 FROM expenses WHERE id = $1 AND restaurant_id = $2";
    readonly expenseRule: "SELECT 1 FROM expense_rules WHERE id = $1 AND restaurant_id = $2";
    readonly file: "SELECT 1 FROM files WHERE id = $1 AND restaurant_id = $2";
    readonly request: "SELECT 1 FROM requests WHERE id = $1 AND restaurant_id = $2";
    readonly recipe: "SELECT 1 FROM recipes r JOIN products p ON p.id = r.product_id\n           WHERE r.id = $1 AND p.restaurant_id = $2";
    readonly ingredientUsage: "SELECT 1 FROM ingredient_usage u\n                    JOIN recipes r ON r.id = u.recipe_id\n                    JOIN products p ON p.id = r.product_id\n                    WHERE u.id = $1 AND p.restaurant_id = $2";
};
type Resource = keyof typeof ownershipQueries;
export declare function requireOwnedResource(resource: Resource, paramName?: string): (req: AuthRequest, _res: Response, next: NextFunction) => Promise<void>;
export declare function requireTenantBody(req: AuthRequest, _res: Response, next: NextFunction): void;
declare const referenceQueries: {
    readonly staff: "SELECT 1 FROM staff WHERE id = $1 AND restaurant_id = $2";
    readonly ingredient: "SELECT 1 FROM ingredients WHERE id = $1 AND restaurant_id = $2";
    readonly product: "SELECT 1 FROM products WHERE id = $1 AND restaurant_id = $2";
    readonly supplier: "SELECT 1 FROM suppliers WHERE id = $1 AND restaurant_id = $2";
    readonly purchaseOrder: "SELECT 1 FROM purchase_orders WHERE id = $1 AND restaurant_id = $2";
    readonly sale: "SELECT 1 FROM sales WHERE id = $1 AND restaurant_id = $2";
    readonly recipe: "SELECT 1 FROM recipes r JOIN products p ON p.id = r.product_id\n           WHERE r.id = $1 AND p.restaurant_id = $2";
};
type Reference = keyof typeof referenceQueries;
export declare function requireTenantReferences(...references: Array<{
    field: string;
    resource: Reference;
    optional?: boolean;
}>): (req: AuthRequest, _res: Response, next: NextFunction) => Promise<void>;
export declare function requireTenantQuery(field: string, resource: Reference): (req: AuthRequest, _res: Response, next: NextFunction) => Promise<void>;
export {};
//# sourceMappingURL=tenant.d.ts.map
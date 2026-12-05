import { pool } from '../config/db.js';
import { AppError } from './error.js';
import { assertAreaAccess } from './auth.js';
const ownershipQueries = {
    restaurant: 'SELECT 1 FROM restaurants WHERE id = $1 AND id = $2',
    staff: 'SELECT 1 FROM staff WHERE id = $1 AND restaurant_id = $2',
    ingredient: 'SELECT 1 FROM ingredients WHERE id = $1 AND restaurant_id = $2',
    product: 'SELECT 1 FROM products WHERE id = $1 AND restaurant_id = $2',
    supplier: 'SELECT 1 FROM suppliers WHERE id = $1 AND restaurant_id = $2',
    quote: 'SELECT 1 FROM quotes WHERE id = $1 AND restaurant_id = $2',
    purchaseOrder: 'SELECT 1 FROM purchase_orders WHERE id = $1 AND restaurant_id = $2',
    receipt: 'SELECT 1 FROM receipts WHERE id = $1 AND restaurant_id = $2',
    stockMove: 'SELECT 1 FROM stock_moves WHERE id = $1 AND restaurant_id = $2',
    sale: 'SELECT 1 FROM sales WHERE id = $1 AND restaurant_id = $2',
    saleLine: `SELECT 1 FROM sale_lines sl JOIN sales s ON s.id = sl.sale_id
             WHERE sl.id = $1 AND s.restaurant_id = $2`,
    payment: `SELECT 1 FROM payments p JOIN sales s ON s.id = p.sale_id
            WHERE p.id = $1 AND s.restaurant_id = $2`,
    adjustment: 'SELECT 1 FROM adjustments WHERE id = $1 AND restaurant_id = $2',
    expense: 'SELECT 1 FROM expenses WHERE id = $1 AND restaurant_id = $2',
    expenseRule: 'SELECT 1 FROM expense_rules WHERE id = $1 AND restaurant_id = $2',
    file: 'SELECT 1 FROM files WHERE id = $1 AND restaurant_id = $2',
    request: 'SELECT 1 FROM requests WHERE id = $1 AND restaurant_id = $2',
    recipe: `SELECT 1 FROM recipes r JOIN products p ON p.id = r.product_id
           WHERE r.id = $1 AND p.restaurant_id = $2`,
    ingredientUsage: `SELECT 1 FROM ingredient_usage u
                    JOIN recipes r ON r.id = u.recipe_id
                    JOIN products p ON p.id = r.product_id
                    WHERE u.id = $1 AND p.restaurant_id = $2`,
};
export function requireOwnedResource(resource, paramName = 'id') {
    return async (req, _res, next) => {
        try {
            if (!req.staff)
                throw new AppError('Not authenticated', 401);
            assertAreaAccess(req);
            const id = req.params[paramName];
            const result = await pool.query(ownershipQueries[resource], [id, req.staff.restaurantId]);
            if (!result.rowCount)
                throw new AppError('Resource not found', 404);
            next();
        }
        catch (error) {
            next(error);
        }
    };
}
export function requireTenantBody(req, _res, next) {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    assertAreaAccess(req);
    const restaurantId = req.body?.restaurant_id;
    if (restaurantId && restaurantId !== req.staff.restaurantId) {
        throw new AppError('Access denied to this restaurant', 403);
    }
    next();
}
const referenceQueries = {
    staff: 'SELECT 1 FROM staff WHERE id = $1 AND restaurant_id = $2',
    ingredient: 'SELECT 1 FROM ingredients WHERE id = $1 AND restaurant_id = $2',
    product: 'SELECT 1 FROM products WHERE id = $1 AND restaurant_id = $2',
    supplier: 'SELECT 1 FROM suppliers WHERE id = $1 AND restaurant_id = $2',
    purchaseOrder: 'SELECT 1 FROM purchase_orders WHERE id = $1 AND restaurant_id = $2',
    sale: 'SELECT 1 FROM sales WHERE id = $1 AND restaurant_id = $2',
    recipe: `SELECT 1 FROM recipes r JOIN products p ON p.id = r.product_id
           WHERE r.id = $1 AND p.restaurant_id = $2`,
};
export function requireTenantReferences(...references) {
    return async (req, _res, next) => {
        try {
            if (!req.staff)
                throw new AppError('Not authenticated', 401);
            assertAreaAccess(req);
            for (const reference of references) {
                const id = req.body?.[reference.field];
                if (!id && reference.optional)
                    continue;
                if (!id)
                    throw new AppError(`${reference.field} is required`, 400);
                const result = await pool.query(referenceQueries[reference.resource], [
                    id,
                    req.staff.restaurantId,
                ]);
                if (!result.rowCount)
                    throw new AppError(`${reference.field} is not in this restaurant`, 404);
            }
            next();
        }
        catch (error) {
            next(error);
        }
    };
}
export function requireTenantQuery(field, resource) {
    return async (req, _res, next) => {
        try {
            if (!req.staff)
                throw new AppError('Not authenticated', 401);
            const id = req.query[field];
            if (typeof id !== 'string')
                throw new AppError(`${field} required`, 400);
            const result = await pool.query(referenceQueries[resource], [id, req.staff.restaurantId]);
            if (!result.rowCount)
                throw new AppError(`${field} is not in this restaurant`, 404);
            next();
        }
        catch (error) {
            next(error);
        }
    };
}
//# sourceMappingURL=tenant.js.map
import { verifyAccessToken, verifyRefreshToken, classifyTokenError } from '../utils/jwt.js';
import { pool } from '../config/db.js';
import { AppError } from './error.js';
export function authenticate(req, _res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw new AppError('Missing or invalid authorization header', 401);
    }
    const token = authHeader.slice(7);
    try {
        const payload = verifyAccessToken(token);
        req.staff = payload;
        next();
    }
    catch (err) {
        throw classifyTokenError(err);
    }
}
export function checkRole(...allowedRoles) {
    return (req, _res, next) => {
        if (!req.staff) {
            throw new AppError('Not authenticated', 401);
        }
        if (!allowedRoles.includes(req.staff.role)) {
            throw new AppError('Insufficient role permissions', 403);
        }
        assertAreaAccess(req);
        next();
    };
}
export function assertAreaAccess(req) {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    // Owners have implicit access to all areas
    if (req.staff.role === 'owner')
        return;
    const area = requiredArea(req);
    if (area && !req.staff.access?.includes(area)) {
        throw new AppError('This account does not have access to this area', 403);
    }
}
function requiredArea(req) {
    const path = req.path;
    if (path.startsWith('/kiosk/orders'))
        return req.method === 'GET' ? 'sales' : 'cashier';
    if (path.startsWith('/kiosk'))
        return 'organization';
    if (path.startsWith('/restaurants'))
        return 'organization';
    if (path.startsWith('/staff'))
        return 'staff';
    if (path.startsWith('/ingredients'))
        return 'ingredients';
    if (path.startsWith('/products') || path.startsWith('/recipes') || path.startsWith('/usage'))
        return 'products';
    if (/^\/(suppliers|quotes|purchase-orders|receipts)/.test(path))
        return 'purchases';
    if (path.startsWith('/stock-moves'))
        return 'stock';
    if (path.startsWith('/sales'))
        return req.method === 'GET' ? 'sales' : 'cashier';
    if (/^\/(payments|adjustments)/.test(path))
        return 'cashier';
    if (/^\/(expenses|expense-rules|files)/.test(path))
        return 'expenses';
    if (path.startsWith('/requests')) {
        if (req.method === 'POST') {
            if (req.body?.kind === 'count')
                return 'stock';
            if (req.body?.kind === 'purchase')
                return 'purchases';
            if (['discount', 'refund', 'cancel'].includes(req.body?.kind))
                return 'cashier';
        }
        return 'approvals';
    }
    if (path.startsWith('/audit'))
        return 'audit';
    return null;
}
export function checkRestaurantAccess(req, _res, next) {
    if (!req.staff) {
        throw new AppError('Not authenticated', 401);
    }
    const { restaurantId } = req.query;
    if (restaurantId && String(restaurantId) !== req.staff.restaurantId) {
        throw new AppError('Access denied to this restaurant', 403);
    }
    assertAreaAccess(req);
    req.query.restaurantId = req.staff.restaurantId;
    next();
}
export async function refreshTokenMiddleware(req, res, next) {
    const { refresh_token } = req.body;
    if (!refresh_token) {
        throw new AppError('Refresh token is required', 400);
    }
    try {
        const payload = verifyRefreshToken(refresh_token);
        // Verify the refresh token exists in DB and is not revoked/expired
        const result = await pool.query('SELECT * FROM refresh_tokens WHERE staff_id = $1 AND token_hash = $2 AND revoked_at IS NULL AND expires_at > NOW()', [payload.staffId, refresh_token]);
        if (result.rowCount === 0) {
            throw new AppError('Invalid or revoked refresh token', 401);
        }
        req.staff = payload;
        next();
    }
    catch (err) {
        throw classifyTokenError(err);
    }
}
export function optionalAuth(req, _res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        next();
        return;
    }
    const token = authHeader.slice(7);
    try {
        const payload = verifyAccessToken(token);
        req.staff = payload;
    }
    catch {
        // ignore invalid tokens for optional auth
    }
    next();
}
//# sourceMappingURL=auth.js.map
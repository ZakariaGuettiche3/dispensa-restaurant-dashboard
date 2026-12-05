import { createStaff, listStaff as listStaffModel, getStaffById, updateStaff, } from '../models/staff.model.js';
import { CreateStaffSchema, UUIDSchema, z } from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { pool } from '../config/db.js';
import { revokeAllRefreshTokens } from '../models/refresh_token.model.js';
export const listStaffCtrl = asyncHandler(async (req, res) => {
    const restaurantId = req.query.restaurantId;
    if (!restaurantId)
        throw new AppError('restaurantId required', 400);
    const rows = await listStaffModel(restaurantId);
    res.json({ success: true, data: rows });
});
export const getStaffCtrl = asyncHandler(async (req, res) => {
    const id = UUIDSchema.parse(req.params.id);
    const row = await getStaffById(id);
    if (!row)
        throw new AppError('Staff not found', 404);
    res.json({ success: true, data: row });
});
export const createStaffCtrl = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    const data = CreateStaffSchema.parse(req.body);
    if (req.staff.role !== 'owner' && ['owner', 'manager'].includes(data.role)) {
        throw new AppError('Managers may only create cashier or stock accounts', 403);
    }
    if (req.staff.role !== 'owner' && data.status !== 'active') {
        throw new AppError('Managers may only create active staff accounts', 403);
    }
    const existing = await pool.query('SELECT 1 FROM staff WHERE LOWER(email) = LOWER($1) LIMIT 1', [data.email]);
    if (existing.rowCount)
        throw new AppError('Email already registered', 409);
    const row = await createStaff({ ...data, restaurant_id: req.staff.restaurantId });
    res.status(201).json({ success: true, data: row });
});
export const updateStaffCtrl = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    const id = UUIDSchema.parse(req.params.id);
    const parsed = PartialStaffSchema.safeParse(req.body);
    if (!parsed.success)
        throw new AppError('Invalid staff data', 400);
    const data = parsed.data;
    if (req.staff.role !== 'owner' && (data.role || data.status || data.access)) {
        throw new AppError('Managers may not change staff roles, status, or access', 403);
    }
    const row = await updateStaff(id, data);
    if (!row)
        throw new AppError('Staff not found', 404);
    res.json({ success: true, data: row });
});
export const updateOwnPreferencesCtrl = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    const data = z.object({
        lang: z.enum(['en', 'it']).optional(),
        theme: z.string().max(40).optional(),
        mode: z.enum(['light', 'dark']).optional(),
    }).parse(req.body);
    const row = await updateStaff(req.staff.staffId, data);
    if (!row)
        throw new AppError('Staff account not found', 404);
    res.json({ success: true, data: row });
});
export const deleteStaffCtrl = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    const id = UUIDSchema.parse(req.params.id);
    const row = await getStaffById(id);
    if (!row)
        throw new AppError('Staff not found', 404);
    if (row.id === req.staff.staffId)
        throw new AppError('You cannot delete your own account', 409);
    if (row.role === 'owner') {
        const owners = await pool.query(`SELECT COUNT(*)::int AS count FROM staff
       WHERE restaurant_id = $1 AND role = 'owner' AND status = 'active'`, [req.staff.restaurantId]);
        if (owners.rows[0].count <= 1)
            throw new AppError('The last active owner cannot be deleted', 409);
    }
    const updated = await updateStaff(id, { status: 'inactive' });
    if (!updated)
        throw new AppError('Staff not found', 404);
    await revokeAllRefreshTokens(id);
    res.json({ success: true, data: updated });
});
const PartialStaffSchema = z.object({
    name: z.string().trim().min(1).optional(),
    email: z.string().email().optional(),
    role: z.enum(['owner', 'manager', 'cashier', 'stock']).optional(),
    status: z.enum(['active', 'inactive']).optional(),
    access: z.array(z.string()).optional(),
    lang: z.string().optional(),
    theme: z.string().optional(),
    mode: z.string().optional(),
    position: z.string().max(180).optional(),
    address: z.string().max(300).optional(),
    phone: z.string().max(50).optional(),
    start_date: z.union([z.string().date(), z.literal('')]).optional(),
    end_date: z.union([z.string().date(), z.literal('')]).optional(),
});
//# sourceMappingURL=staff.controller.js.map
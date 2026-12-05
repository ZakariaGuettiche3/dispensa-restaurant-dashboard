import { getStaffByEmail, getStaffById, } from '../models/staff.model.js';
import { createRefreshToken, findRefreshToken, revokeRefreshToken, revokeAllRefreshTokens, rotateRefreshToken, hashRefreshToken, } from '../models/refresh_token.model.js';
import { comparePassword, hashPassword } from '../utils/password.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken, classifyTokenError, } from '../utils/jwt.js';
import { AppError } from '../middleware/error.js';
import { pool } from '../config/db.js';
import { LoginSchema, RegisterStaffSchema } from '../utils/validation.js';
import { asyncHandler } from '../middleware/error.js';
const REFRESH_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
};
export const register = asyncHandler(async (req, res) => {
    const data = RegisterStaffSchema.parse(req.body);
    const client = await pool.connect();
    let staff;
    try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [data.email.toLowerCase()]);
        const existing = await client.query('SELECT 1 FROM staff WHERE LOWER(email) = LOWER($1) LIMIT 1', [data.email]);
        if (existing.rowCount)
            throw new AppError('Email already registered', 409);
        const restaurant = await client.query('INSERT INTO restaurants (name) VALUES ($1) RETURNING id', [data.restaurant_name]);
        const passwordHash = await hashPassword(data.password);
        const result = await client.query(`INSERT INTO staff (restaurant_id, name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, 'owner')
       RETURNING id, restaurant_id, name, email, role, access, lang, theme, mode, status, created_at`, [restaurant.rows[0].id, data.name, data.email, passwordHash]);
        staff = result.rows[0];
        const payload = {
            staffId: staff.id,
            restaurantId: staff.restaurant_id,
            role: staff.role,
            email: staff.email,
            access: staff.access || [],
        };
        const refreshToken = signRefreshToken(payload);
        await client.query(`INSERT INTO refresh_tokens (staff_id, token_hash, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '7 days')`, [staff.id, hashRefreshToken(refreshToken)]);
        await client.query('COMMIT');
        const accessToken = signAccessToken(payload);
        res.cookie('refresh_token', refreshToken, REFRESH_COOKIE_OPTIONS);
        res.status(201).json({ success: true, data: { staff, accessToken } });
    }
    catch (error) {
        await client.query('ROLLBACK');
        throw error;
    }
    finally {
        client.release();
    }
});
export const login = asyncHandler(async (req, res) => {
    const data = LoginSchema.parse(req.body);
    const staff = await getStaffByEmail(data.email);
    if (!staff || staff.status !== 'active') {
        throw new AppError('Invalid credentials', 401);
    }
    const valid = await comparePassword(data.password, staff.password_hash);
    if (!valid)
        throw new AppError('Invalid credentials', 401);
    const payload = {
        staffId: staff.id,
        restaurantId: staff.restaurant_id,
        role: staff.role,
        email: staff.email,
        access: staff.access || [],
    };
    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);
    await createRefreshToken({
        staffId: staff.id,
        token: refreshToken,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    res.cookie('refresh_token', refreshToken, REFRESH_COOKIE_OPTIONS);
    const { password_hash: _passwordHash, ...safeStaff } = staff;
    res.json({ success: true, data: { staff: safeStaff, accessToken } });
});
export const refresh = asyncHandler(async (req, res) => {
    const refreshToken = req.cookies?.refresh_token;
    if (!refreshToken)
        throw new AppError('Refresh cookie required', 401);
    let payload;
    try {
        payload = verifyRefreshToken(refreshToken);
    }
    catch (err) {
        throw classifyTokenError(err);
    }
    const stored = await findRefreshToken(payload.staffId, refreshToken);
    if (!stored)
        throw new AppError('Invalid or revoked refresh token', 401);
    const staff = await getStaffById(payload.staffId);
    if (!staff || staff.status !== 'active')
        throw new AppError('Account inactive', 401);
    const tokenPayload = {
        staffId: staff.id,
        restaurantId: staff.restaurant_id,
        role: staff.role,
        email: staff.email,
        access: staff.access || [],
    };
    const accessToken = signAccessToken(tokenPayload);
    const newRefreshToken = signRefreshToken(tokenPayload);
    const rotated = await rotateRefreshToken({
        staffId: staff.id,
        oldToken: refreshToken,
        newToken: newRefreshToken,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    if (!rotated)
        throw new AppError('Invalid or revoked refresh token', 401);
    res.cookie('refresh_token', newRefreshToken, REFRESH_COOKIE_OPTIONS);
    res.json({ success: true, data: { accessToken } });
});
export const logout = asyncHandler(async (req, res) => {
    const refreshToken = req.cookies?.refresh_token;
    if (refreshToken) {
        await revokeRefreshToken(refreshToken);
    }
    res.clearCookie('refresh_token', { path: '/' });
    res.json({ success: true, message: 'Logged out' });
});
export const logoutAll = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    await revokeAllRefreshTokens(req.staff.staffId);
    res.clearCookie('refresh_token', { path: '/' });
    res.json({ success: true, message: 'All sessions logged out' });
});
export const me = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    const staff = await getStaffById(req.staff.staffId);
    if (!staff)
        throw new AppError('Staff not found', 404);
    res.json({ success: true, data: { staff } });
});
//# sourceMappingURL=auth.controller.js.map
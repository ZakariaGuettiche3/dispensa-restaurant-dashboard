import jwt from 'jsonwebtoken';
import { randomBytes, randomUUID } from 'node:crypto';
function secret(name) {
    const configured = process.env[name];
    if (configured)
        return configured;
    if (process.env.NODE_ENV === 'production') {
        throw new Error(`${name} must be configured in production`);
    }
    console.warn(`${name} is unset; using a process-local development secret`);
    return randomBytes(32).toString('hex');
}
const ACCESS_SECRET = secret('ACCESS_TOKEN_SECRET');
const REFRESH_SECRET = secret('REFRESH_TOKEN_SECRET');
const ACCESS_TTL = (process.env.ACCESS_TOKEN_TTL || '15m');
const REFRESH_TTL = (process.env.REFRESH_TOKEN_TTL || '7d');
export function signAccessToken(payload) {
    return jwt.sign(payload, ACCESS_SECRET, { expiresIn: ACCESS_TTL, issuer: 'dispensa' });
}
export function signRefreshToken(payload) {
    return jwt.sign(payload, REFRESH_SECRET, {
        expiresIn: REFRESH_TTL,
        issuer: 'dispensa',
        jwtid: randomUUID(),
    });
}
export function verifyAccessToken(token) {
    return jwt.verify(token, ACCESS_SECRET, { issuer: 'dispensa' });
}
export function verifyRefreshToken(token) {
    return jwt.verify(token, REFRESH_SECRET, { issuer: 'dispensa' });
}
export class TokenError extends Error {
    statusCode = 401;
    isOperational = true;
    constructor(message) {
        super(message);
        this.name = 'TokenError';
    }
}
export function classifyTokenError(err) {
    if (err instanceof jwt.TokenExpiredError)
        return new TokenError('token_expired');
    if (err instanceof jwt.JsonWebTokenError)
        return new TokenError('invalid_token');
    return new TokenError('token_error');
}
//# sourceMappingURL=jwt.js.map
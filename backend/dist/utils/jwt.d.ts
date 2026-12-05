import { JwtPayload } from 'jsonwebtoken';
export interface TokenPayload extends JwtPayload {
    staffId: string;
    restaurantId: string;
    role: string;
    email: string;
    access: string[];
}
export interface TokenPair {
    accessToken: string;
    refreshToken: string;
}
export declare function signAccessToken(payload: Omit<TokenPayload, 'iat' | 'exp'>): string;
export declare function signRefreshToken(payload: Omit<TokenPayload, 'iat' | 'exp'>): string;
export declare function verifyAccessToken(token: string): TokenPayload;
export declare function verifyRefreshToken(token: string): TokenPayload;
export declare class TokenError extends Error {
    statusCode: number;
    isOperational: boolean;
    constructor(message: string);
}
export declare function classifyTokenError(err: unknown): TokenError;
//# sourceMappingURL=jwt.d.ts.map
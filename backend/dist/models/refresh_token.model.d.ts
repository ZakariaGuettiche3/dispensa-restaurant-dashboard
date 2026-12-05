export declare function hashRefreshToken(token: string): string;
export declare function createRefreshToken(data: {
    staffId: string;
    token: string;
    expiresAt: Date;
}): Promise<any>;
export declare function findRefreshToken(staffId: string, token: string): Promise<any>;
export declare function revokeRefreshToken(token: string): Promise<void>;
export declare function rotateRefreshToken(data: {
    staffId: string;
    oldToken: string;
    newToken: string;
    expiresAt: Date;
}): Promise<boolean>;
export declare function revokeAllRefreshTokens(staffId: string): Promise<void>;
export declare function cleanupExpiredRefreshTokens(): Promise<void>;
//# sourceMappingURL=refresh_token.model.d.ts.map
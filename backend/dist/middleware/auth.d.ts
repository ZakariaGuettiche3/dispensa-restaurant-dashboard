import { Request, Response, NextFunction } from 'express';
import { TokenPayload } from '../utils/jwt.js';
export interface AuthRequest extends Request {
    staff?: TokenPayload;
}
export declare function authenticate(req: AuthRequest, _res: Response, next: NextFunction): void;
export declare function checkRole(...allowedRoles: string[]): (req: AuthRequest, _res: Response, next: NextFunction) => void;
export declare function assertAreaAccess(req: AuthRequest): void;
export declare function checkRestaurantAccess(req: AuthRequest, _res: Response, next: NextFunction): void;
export declare function refreshTokenMiddleware(req: AuthRequest, res: Response, next: NextFunction): Promise<void>;
export declare function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction): void;
//# sourceMappingURL=auth.d.ts.map
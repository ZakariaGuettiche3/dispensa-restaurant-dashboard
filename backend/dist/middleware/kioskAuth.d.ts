import { NextFunction, Request, Response } from 'express';
export interface KioskDeviceIdentity {
    id: string;
    restaurantId: string;
    name: string;
    credentialVersion: number;
}
declare global {
    namespace Express {
        interface Request {
            kioskDevice?: KioskDeviceIdentity;
        }
    }
}
export declare const kioskCredentialHash: (credential: string) => string;
export declare function requireKioskOrigin(req: Request, _res: Response, next: NextFunction): void;
export declare const requireKioskDevice: (req: Request, res: Response, next: NextFunction) => void;
//# sourceMappingURL=kioskAuth.d.ts.map
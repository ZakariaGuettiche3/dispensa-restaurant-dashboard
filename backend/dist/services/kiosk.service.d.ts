export declare function listKioskDevices(restaurantId: string): Promise<any[]>;
export declare function createKioskPairingCode(restaurantId: string, staffId: string, deviceId?: string): Promise<any>;
export declare function pairKioskDevice(input: {
    code: string;
    name: string;
    ip: string;
}): Promise<{
    device: {
        id: any;
        name: string;
        credential_version: any;
        status: string;
    };
    credential: any;
    credential_expires_in_seconds: number;
}>;
export declare function createKioskSale(input: {
    restaurantId: string;
    deviceId: string;
    idempotencyKey: string;
    lines: Array<{
        product_id: string;
        quantity: number;
        modifier_ids: string[];
    }>;
}): Promise<{
    sale: any;
    replayed: boolean;
}>;
export declare function getKioskMenuConfig(restaurantId: string): Promise<{
    settings: any;
    categories: {
        category_key: any;
        display_name: any;
        visible: any;
        sort_order: any;
    }[];
    products: any[];
    modifier_groups: Record<string, unknown>[];
    ingredients: any[];
}>;
export declare function updateKioskMenu(restaurantId: string, staffId: string, data: {
    categories: Array<{
        category_key: string;
        display_name: string;
        visible: boolean;
        sort_order: number;
    }>;
    items: Array<{
        product_id: string;
        visible: boolean;
        sort_order: number;
        description: string;
    }>;
}): Promise<{
    settings: any;
    categories: {
        category_key: any;
        display_name: any;
        visible: any;
        sort_order: any;
    }[];
    products: any[];
    modifier_groups: Record<string, unknown>[];
    ingredients: any[];
}>;
export declare function updateProductModifiers(restaurantId: string, staffId: string, productId: string, data: {
    groups: Array<{
        name: string;
        min_select: number;
        max_select: number;
        active: boolean;
        sort_order: number;
        options: Array<{
            name: string;
            price_delta: number;
            active: boolean;
            sort_order: number;
            ingredients: Array<{
                ingredient_id: string;
                quantity_delta: number;
            }>;
        }>;
    }>;
}): Promise<Record<string, unknown>[]>;
export declare function getKioskMenu(restaurantId: string): Promise<{
    enabled: boolean;
    categories: {
        category_key: any;
        display_name: any;
        visible: any;
        sort_order: any;
    }[];
    products: any[];
}>;
export declare function listKioskOrders(restaurantId: string): Promise<any[]>;
export declare function getDeviceOrder(deviceId: string, restaurantId: string, saleId: string): Promise<any>;
export declare function updateKioskFulfillment(restaurantId: string, staffId: string, saleId: string, status: 'queued' | 'ready' | 'completed'): Promise<any>;
export declare function getKioskDeviceConfig(deviceId: string, restaurantId: string): Promise<{
    restaurant: {
        id: any;
        name: any;
    };
    device: {
        id: any;
        name: any;
        credential_version: any;
        status: any;
    };
    settings: {
        enabled: any;
        payment_mode: any;
        idle_timeout_seconds: any;
        pickup_instructions: any;
        welcome_message: any;
    };
} | null>;
export declare function unpairKioskDevice(deviceId: string, restaurantId: string): Promise<void>;
export declare function getKioskSettings(restaurantId: string): Promise<any>;
export declare function updateKioskSettings(restaurantId: string, staffId: string, data: {
    enabled?: boolean;
    payment_mode?: string;
    idle_timeout_seconds?: number;
    pickup_instructions?: string;
    welcome_message?: string;
}): Promise<any>;
export declare function updateKioskDevice(restaurantId: string, staffId: string, deviceId: string, data: {
    name?: string;
    status?: 'active' | 'disabled' | 'revoked';
}): Promise<void>;
export declare function revokeKioskDevice(restaurantId: string, staffId: string, deviceId: string): Promise<void>;
//# sourceMappingURL=kiosk.service.d.ts.map
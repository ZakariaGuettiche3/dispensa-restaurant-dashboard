import { z } from 'zod';
export declare const KioskSettingsSchema: z.ZodObject<{
    enabled: z.ZodBoolean;
    payment_mode: z.ZodLiteral<"pay_at_counter">;
    idle_timeout_seconds: z.ZodNumber;
    pickup_instructions: z.ZodString;
    welcome_message: z.ZodString;
}, "strip", z.ZodTypeAny, {
    enabled: boolean;
    payment_mode: "pay_at_counter";
    idle_timeout_seconds: number;
    pickup_instructions: string;
    welcome_message: string;
}, {
    enabled: boolean;
    payment_mode: "pay_at_counter";
    idle_timeout_seconds: number;
    pickup_instructions: string;
    welcome_message: string;
}>;
export declare const KioskMenuSchema: z.ZodEffects<z.ZodObject<{
    categories: z.ZodArray<z.ZodObject<{
        category_key: z.ZodString;
        display_name: z.ZodString;
        visible: z.ZodBoolean;
        sort_order: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        sort_order: number;
        category_key: string;
        display_name: string;
        visible: boolean;
    }, {
        sort_order: number;
        category_key: string;
        display_name: string;
        visible: boolean;
    }>, "many">;
    items: z.ZodArray<z.ZodObject<{
        product_id: z.ZodString;
        visible: z.ZodBoolean;
        sort_order: z.ZodNumber;
        description: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        product_id: string;
        sort_order: number;
        visible: boolean;
        description: string;
    }, {
        product_id: string;
        sort_order: number;
        visible: boolean;
        description: string;
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    categories: {
        sort_order: number;
        category_key: string;
        display_name: string;
        visible: boolean;
    }[];
    items: {
        product_id: string;
        sort_order: number;
        visible: boolean;
        description: string;
    }[];
}, {
    categories: {
        sort_order: number;
        category_key: string;
        display_name: string;
        visible: boolean;
    }[];
    items: {
        product_id: string;
        sort_order: number;
        visible: boolean;
        description: string;
    }[];
}>, {
    categories: {
        sort_order: number;
        category_key: string;
        display_name: string;
        visible: boolean;
    }[];
    items: {
        product_id: string;
        sort_order: number;
        visible: boolean;
        description: string;
    }[];
}, {
    categories: {
        sort_order: number;
        category_key: string;
        display_name: string;
        visible: boolean;
    }[];
    items: {
        product_id: string;
        sort_order: number;
        visible: boolean;
        description: string;
    }[];
}>;
export declare const KioskModifiersSchema: z.ZodEffects<z.ZodObject<{
    groups: z.ZodArray<z.ZodEffects<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        name: z.ZodString;
        min_select: z.ZodNumber;
        max_select: z.ZodNumber;
        active: z.ZodBoolean;
        sort_order: z.ZodNumber;
        options: z.ZodArray<z.ZodEffects<z.ZodObject<{
            id: z.ZodOptional<z.ZodString>;
            name: z.ZodString;
            price_delta: z.ZodNumber;
            active: z.ZodBoolean;
            sort_order: z.ZodNumber;
            ingredients: z.ZodArray<z.ZodObject<{
                ingredient_id: z.ZodString;
                quantity_delta: z.ZodEffects<z.ZodNumber, number, number>;
            }, "strip", z.ZodTypeAny, {
                ingredient_id: string;
                quantity_delta: number;
            }, {
                ingredient_id: string;
                quantity_delta: number;
            }>, "many">;
        }, "strip", z.ZodTypeAny, {
            ingredients: {
                ingredient_id: string;
                quantity_delta: number;
            }[];
            active: boolean;
            name: string;
            price_delta: number;
            sort_order: number;
            id?: string | undefined;
        }, {
            ingredients: {
                ingredient_id: string;
                quantity_delta: number;
            }[];
            active: boolean;
            name: string;
            price_delta: number;
            sort_order: number;
            id?: string | undefined;
        }>, {
            ingredients: {
                ingredient_id: string;
                quantity_delta: number;
            }[];
            active: boolean;
            name: string;
            price_delta: number;
            sort_order: number;
            id?: string | undefined;
        }, {
            ingredients: {
                ingredient_id: string;
                quantity_delta: number;
            }[];
            active: boolean;
            name: string;
            price_delta: number;
            sort_order: number;
            id?: string | undefined;
        }>, "many">;
    }, "strip", z.ZodTypeAny, {
        active: boolean;
        name: string;
        options: {
            ingredients: {
                ingredient_id: string;
                quantity_delta: number;
            }[];
            active: boolean;
            name: string;
            price_delta: number;
            sort_order: number;
            id?: string | undefined;
        }[];
        min_select: number;
        max_select: number;
        sort_order: number;
        id?: string | undefined;
    }, {
        active: boolean;
        name: string;
        options: {
            ingredients: {
                ingredient_id: string;
                quantity_delta: number;
            }[];
            active: boolean;
            name: string;
            price_delta: number;
            sort_order: number;
            id?: string | undefined;
        }[];
        min_select: number;
        max_select: number;
        sort_order: number;
        id?: string | undefined;
    }>, {
        active: boolean;
        name: string;
        options: {
            ingredients: {
                ingredient_id: string;
                quantity_delta: number;
            }[];
            active: boolean;
            name: string;
            price_delta: number;
            sort_order: number;
            id?: string | undefined;
        }[];
        min_select: number;
        max_select: number;
        sort_order: number;
        id?: string | undefined;
    }, {
        active: boolean;
        name: string;
        options: {
            ingredients: {
                ingredient_id: string;
                quantity_delta: number;
            }[];
            active: boolean;
            name: string;
            price_delta: number;
            sort_order: number;
            id?: string | undefined;
        }[];
        min_select: number;
        max_select: number;
        sort_order: number;
        id?: string | undefined;
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    groups: {
        active: boolean;
        name: string;
        options: {
            ingredients: {
                ingredient_id: string;
                quantity_delta: number;
            }[];
            active: boolean;
            name: string;
            price_delta: number;
            sort_order: number;
            id?: string | undefined;
        }[];
        min_select: number;
        max_select: number;
        sort_order: number;
        id?: string | undefined;
    }[];
}, {
    groups: {
        active: boolean;
        name: string;
        options: {
            ingredients: {
                ingredient_id: string;
                quantity_delta: number;
            }[];
            active: boolean;
            name: string;
            price_delta: number;
            sort_order: number;
            id?: string | undefined;
        }[];
        min_select: number;
        max_select: number;
        sort_order: number;
        id?: string | undefined;
    }[];
}>, {
    groups: {
        active: boolean;
        name: string;
        options: {
            ingredients: {
                ingredient_id: string;
                quantity_delta: number;
            }[];
            active: boolean;
            name: string;
            price_delta: number;
            sort_order: number;
            id?: string | undefined;
        }[];
        min_select: number;
        max_select: number;
        sort_order: number;
        id?: string | undefined;
    }[];
}, {
    groups: {
        active: boolean;
        name: string;
        options: {
            ingredients: {
                ingredient_id: string;
                quantity_delta: number;
            }[];
            active: boolean;
            name: string;
            price_delta: number;
            sort_order: number;
            id?: string | undefined;
        }[];
        min_select: number;
        max_select: number;
        sort_order: number;
        id?: string | undefined;
    }[];
}>;
export declare const KioskPairSchema: z.ZodObject<{
    code: z.ZodString;
    name: z.ZodString;
}, "strip", z.ZodTypeAny, {
    name: string;
    code: string;
}, {
    name: string;
    code: string;
}>;
export declare const KioskPairingCodeSchema: z.ZodObject<{
    device_id: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    device_id?: string | undefined;
}, {
    device_id?: string | undefined;
}>;
export declare const KioskDeviceUpdateSchema: z.ZodEffects<z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<["active", "disabled"]>>;
}, "strip", z.ZodTypeAny, {
    name?: string | undefined;
    status?: "active" | "disabled" | undefined;
}, {
    name?: string | undefined;
    status?: "active" | "disabled" | undefined;
}>, {
    name?: string | undefined;
    status?: "active" | "disabled" | undefined;
}, {
    name?: string | undefined;
    status?: "active" | "disabled" | undefined;
}>;
export declare const KioskOrderSchema: z.ZodObject<{
    lines: z.ZodArray<z.ZodObject<{
        product_id: z.ZodString;
        quantity: z.ZodNumber;
        modifier_ids: z.ZodArray<z.ZodString, "many">;
    }, "strip", z.ZodTypeAny, {
        product_id: string;
        quantity: number;
        modifier_ids: string[];
    }, {
        product_id: string;
        quantity: number;
        modifier_ids: string[];
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    lines: {
        product_id: string;
        quantity: number;
        modifier_ids: string[];
    }[];
}, {
    lines: {
        product_id: string;
        quantity: number;
        modifier_ids: string[];
    }[];
}>;
export declare const KioskFulfillmentSchema: z.ZodObject<{
    status: z.ZodEnum<["ready", "completed"]>;
}, "strip", z.ZodTypeAny, {
    status: "ready" | "completed";
}, {
    status: "ready" | "completed";
}>;
//# sourceMappingURL=kiosk.validation.d.ts.map
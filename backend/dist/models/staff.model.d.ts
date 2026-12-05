export declare function createStaff(data: {
    restaurant_id: string;
    name: string;
    email: string;
    password: string;
    role: string;
    status?: string;
    access?: string[];
    lang?: string;
    theme?: string;
    mode?: string;
    position?: string;
    address?: string;
    phone?: string;
    start_date?: string;
    end_date?: string;
}): Promise<any>;
export declare function getStaffByEmail(email: string): Promise<any>;
export declare function getStaffById(id: string): Promise<any>;
export declare function listStaff(restaurantId: string): Promise<any[]>;
export declare function updateStaff(id: string, data: Partial<{
    name: string;
    email: string;
    role: string;
    status: string;
    access: string[];
    lang: string;
    theme: string;
    mode: string;
    position: string;
    address: string;
    phone: string;
    start_date: string;
    end_date: string;
}>): Promise<any>;
export declare function deleteStaff(id: string): Promise<void>;
//# sourceMappingURL=staff.model.d.ts.map
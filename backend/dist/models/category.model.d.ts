export declare function getBusinessTypes(): Promise<any[]>;
export declare function getCategoryTemplates(businessTypeId: string): Promise<any[]>;
export declare function getCategories(restaurantId: string, _activeOnly?: boolean): Promise<any[]>;
export declare function getCategory(restaurantId: string, categoryId: string): Promise<any>;
export declare function createCategory(input: {
    restaurantId: string;
    staffId: string;
    name: string;
    displayName?: string;
    description?: string;
    imageUrl?: string;
}): Promise<any>;
export declare function updateCategory(input: {
    restaurantId: string;
    staffId: string;
    categoryId: string;
    name?: string;
    displayName?: string;
    description?: string;
    imageUrl?: string;
}): Promise<any>;
export declare function deleteCategory(input: {
    restaurantId: string;
    staffId: string;
    categoryId: string;
}): Promise<{
    deleted: boolean;
}>;
export declare function applyCategoryTemplate(input: {
    restaurantId: string;
    staffId: string;
    businessTypeId: string;
}): Promise<{
    created: any[];
}>;
export declare function getRestaurantBusinessType(restaurantId: string): Promise<any>;
export declare function setRestaurantBusinessType(input: {
    restaurantId: string;
    staffId: string;
    businessTypeId: string;
}): Promise<{
    success: boolean;
}>;
//# sourceMappingURL=category.model.d.ts.map
export declare function getReusableModifierGroups(restaurantId: string, activeOnly?: boolean): Promise<any[]>;
export declare function getReusableModifierGroup(restaurantId: string, groupId: string): Promise<any>;
export declare function getReusableModifierOptions(restaurantId: string, groupId: string, activeOnly?: boolean): Promise<any[]>;
export declare function getReusableModifierOptionIngredients(restaurantId: string, optionId: string): Promise<any[]>;
export declare function createReusableModifierGroup(input: {
    restaurantId: string;
    staffId: string;
    name: string;
    description?: string;
    minSelect?: number;
    maxSelect?: number;
    active?: boolean;
    sortOrder?: number;
}): Promise<any>;
export declare function updateReusableModifierGroup(input: {
    restaurantId: string;
    staffId: string;
    groupId: string;
    name?: string;
    description?: string;
    minSelect?: number;
    maxSelect?: number;
    active?: boolean;
    sortOrder?: number;
}): Promise<any>;
export declare function deleteReusableModifierGroup(input: {
    restaurantId: string;
    staffId: string;
    groupId: string;
}): Promise<{
    deleted: boolean;
}>;
export declare function createReusableModifierOption(input: {
    restaurantId: string;
    staffId: string;
    groupId: string;
    name: string;
    priceDelta?: number;
    active?: boolean;
    sortOrder?: number;
}): Promise<any>;
export declare function updateReusableModifierOption(input: {
    restaurantId: string;
    staffId: string;
    optionId: string;
    name?: string;
    priceDelta?: number;
    active?: boolean;
    sortOrder?: number;
}): Promise<any>;
export declare function deleteReusableModifierOption(input: {
    restaurantId: string;
    staffId: string;
    optionId: string;
}): Promise<{
    deleted: boolean;
}>;
export declare function addReusableModifierOptionIngredient(input: {
    restaurantId: string;
    staffId: string;
    optionId: string;
    ingredientId: string;
    quantityDelta: number;
}): Promise<{
    success: boolean;
}>;
export declare function removeReusableModifierOptionIngredient(input: {
    restaurantId: string;
    staffId: string;
    optionId: string;
    ingredientId: string;
}): Promise<{
    deleted: boolean;
}>;
export declare function attachModifierGroupToProduct(input: {
    restaurantId: string;
    staffId: string;
    productId: string;
    groupId: string;
    minSelectOverride?: number;
    maxSelectOverride?: number;
    activeOverride?: boolean;
    sortOrderOverride?: number;
}): Promise<{
    success: boolean;
}>;
export declare function detachModifierGroupFromProduct(input: {
    restaurantId: string;
    staffId: string;
    productId: string;
    groupId: string;
}): Promise<{
    deleted: boolean;
}>;
export declare function getProductModifierGroups(restaurantId: string, productId: string, activeOnly?: boolean): Promise<any[]>;
//# sourceMappingURL=modifier.model.d.ts.map
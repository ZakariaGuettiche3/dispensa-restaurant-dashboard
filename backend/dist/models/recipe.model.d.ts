export declare function createRecipe(data: {
    product_id: string;
    ingredient_id: string;
    quantity: number;
}): Promise<any>;
export declare function listRecipes(productId: string): Promise<any[]>;
export declare function deleteRecipe(id: string): Promise<void>;
//# sourceMappingURL=recipe.model.d.ts.map
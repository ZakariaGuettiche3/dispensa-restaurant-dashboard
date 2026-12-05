import { create } from 'zustand';
import {
  ingredientService,
  productService,
  recipeService,
  supplierService,
  purchaseOrderService,
  receiptService,
  stockService,
  saleService,
  saleLineService,
  paymentService,
  adjustmentService,
  expenseService,
  expenseRuleService,
  requestService,
  fileService,
  auditService,
  staffService,
  restaurantService,
} from '../api/index.js';

export const useRestaurantStore = create((set, get) => ({
  restaurant: null,
  restaurantId: null,

  staff: [],
  ingredients: [],
  products: [],
  recipes: [],
  suppliers: [],
  purchaseOrders: [],
  receipts: [],
  stockMoves: [],
  sales: [],
  saleLines: [],
  payments: [],
  expenses: [],
  adjustments: [],
  requests: [],
  files: [],
  auditEvents: [],

  isLoading: false,
  error: null,

  setRestaurant: (restaurant) => {
    set({ restaurant, restaurantId: restaurant.id });
  },

  clearRestaurant: () => {
    set({
      restaurant: null,
      restaurantId: null,
      staff: [],
      ingredients: [],
      products: [],
      recipes: [],
      suppliers: [],
      purchaseOrders: [],
      receipts: [],
      stockMoves: [],
      sales: [],
      saleLines: [],
      payments: [],
      expenses: [],
      adjustments: [],
      requests: [],
      files: [],
      auditEvents: [],
    });
  },

  fetchRestaurantData: async (restaurantId) => {
    set({ isLoading: true, error: null });
    try {
      const [staffRes, ingredientsRes, productsRes, suppliersRes] =
        await Promise.all([
          staffService.list(restaurantId),
          ingredientService.list(restaurantId),
          productService.list(restaurantId),
          supplierService.list(restaurantId),
        ]);

      set({
        staff: staffRes.data || [],
        ingredients: ingredientsRes.data || [],
        products: productsRes.data || [],
        suppliers: suppliersRes.data || [],
        restaurantId,
        isLoading: false,
      });
    } catch (err) {
      set({ isLoading: false, error: err.message });
      throw err;
    }
  },

  fetchSales: async (restaurantId) => {
    try {
      const res = await saleService.list(restaurantId);
      set({ sales: res.data || [] });
    } catch (err) {
      set({ error: err.message });
    }
  },

  fetchStockMoves: async (restaurantId, ingredientId) => {
    try {
      const res = await stockService.list(restaurantId, ingredientId);
      set({ stockMoves: res.data || [] });
    } catch (err) {
      set({ error: err.message });
    }
  },

  fetchExpenses: async (restaurantId) => {
    try {
      const res = await expenseService.list(restaurantId);
      set({ expenses: res.data || [] });
    } catch (err) {
      set({ error: err.message });
    }
  },

  fetchRequests: async (restaurantId) => {
    try {
      const res = await requestService.list(restaurantId);
      set({ requests: res.data || [] });
    } catch (err) {
      set({ error: err.message });
    }
  },

  createIngredient: async (data) => {
    const res = await ingredientService.create(data);
    set((state) => ({
      ingredients: [...state.ingredients, res.data],
    }));
    return res.data;
  },

  updateIngredient: async (id, data) => {
    const res = await ingredientService.update(id, data);
    set((state) => ({
      ingredients: state.ingredients.map((i) =>
        i.id === id ? res.data : i
      ),
    }));
    return res.data;
  },

  deleteIngredient: async (id) => {
    await ingredientService.delete(id);
    set((state) => ({
      ingredients: state.ingredients.filter((i) => i.id !== id),
    }));
  },

  createProduct: async (data) => {
    const res = await productService.create(data);
    set((state) => ({
      products: [...state.products, res.data],
    }));
    return res.data;
  },

  updateProduct: async (id, data) => {
    const res = await productService.update(id, data);
    set((state) => ({
      products: state.products.map((p) =>
        p.id === id ? res.data : p
      ),
    }));
    return res.data;
  },

  deleteProduct: async (id) => {
    await productService.delete(id);
    set((state) => ({
      products: state.products.filter((p) => p.id !== id),
    }));
  },

  createSupplier: async (data) => {
    const res = await supplierService.create(data);
    set((state) => ({
      suppliers: [...state.suppliers, res.data],
    }));
    return res.data;
  },

  updateSupplier: async (id, data) => {
    const res = await supplierService.update(id, data);
    set((state) => ({
      suppliers: state.suppliers.map((s) =>
        s.id === id ? res.data : s
      ),
    }));
    return res.data;
  },

  deleteSupplier: async (id) => {
    await supplierService.delete(id);
    set((state) => ({
      suppliers: state.suppliers.filter((s) => s.id !== id),
    }));
  },

  createPurchaseOrder: async (data) => {
    const res = await purchaseOrderService.create(data);
    set((state) => ({
      purchaseOrders: [...state.purchaseOrders, res.data],
    }));
    return res.data;
  },

  updatePurchaseOrder: async (id, data) => {
    const res = await purchaseOrderService.update(id, data);
    set((state) => ({
      purchaseOrders: state.purchaseOrders.map((po) =>
        po.id === id ? res.data : po
      ),
    }));
    return res.data;
  },

  deletePurchaseOrder: async (id) => {
    await purchaseOrderService.delete(id);
    set((state) => ({
      purchaseOrders: state.purchaseOrders.filter((po) => po.id !== id),
    }));
  },

  createReceipt: async (data) => {
    const res = await receiptService.create(data);
    set((state) => ({
      receipts: [...state.receipts, res.data],
    }));
    return res.data;
  },

  createStockMove: async (data) => {
    const res = await stockService.create(data);
    set((state) => ({
      stockMoves: [...state.stockMoves, res.data],
    }));
    return res.data;
  },

  createSale: async (data) => {
    const res = await saleService.create(data);
    set((state) => ({
      sales: [...state.sales, res.data],
    }));
    return res.data;
  },

  updateSale: async (id, data) => {
    const res = await saleService.update(id, data);
    set((state) => ({
      sales: state.sales.map((s) =>
        s.id === id ? res.data : s
      ),
    }));
    return res.data;
  },

  deleteSale: async (id) => {
    await saleService.delete(id);
    set((state) => ({
      sales: state.sales.filter((s) => s.id !== id),
    }));
  },

  createSaleLine: async (saleId, data) => {
    const res = await saleLineService.create(saleId, data);
    set((state) => ({
      saleLines: [...state.saleLines, res.data],
    }));
    return res.data;
  },

  createPayment: async (data) => {
    const res = await paymentService.create(data);
    set((state) => ({
      payments: [...state.payments, res.data],
    }));
    return res.data;
  },

  createExpense: async (data) => {
    const res = await expenseService.create(data);
    set((state) => ({
      expenses: [...state.expenses, res.data],
    }));
    return res.data;
  },

  updateExpense: async (id, data) => {
    const res = await expenseService.update(id, data);
    set((state) => ({
      expenses: state.expenses.map((e) =>
        e.id === id ? res.data : e
      ),
    }));
    return res.data;
  },

  deleteExpense: async (id) => {
    await expenseService.delete(id);
    set((state) => ({
      expenses: state.expenses.filter((e) => e.id !== id),
    }));
  },

  createRequest: async (data) => {
    const res = await requestService.create(data);
    set((state) => ({
      requests: [...state.requests, res.data],
    }));
    return res.data;
  },

  updateRequestStatus: async (id, status) => {
    const res = await requestService.updateStatus(id, status);
    set((state) => ({
      requests: state.requests.map((r) =>
        r.id === id ? res.data : r
      ),
    }));
    return res.data;
  },

  clearError: () => set({ error: null }),
}));

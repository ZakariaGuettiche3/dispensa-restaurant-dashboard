import { Router } from 'express';
import multer from 'multer';
import {
  register, login, refresh, logout, logoutAll, me,
} from '../controllers/auth.controller.js';
import {
  listIngredientsCtrl, createIngredientCtrl, importIngredientsCtrl, getIngredientCtrl,
  updateIngredientCtrl, deleteIngredientCtrl,
} from '../controllers/ingredient.controller.js';
import {
  listProductsCtrl, createProductCtrl, getProductCtrl,
  updateProductCtrl, deleteProductCtrl,
} from '../controllers/product.controller.js';
import {
  listRecipesCtrl, createRecipeCtrl, deleteRecipeCtrl,
} from '../controllers/recipe.controller.js';
import {
  listIngredientUsageCtrl, createIngredientUsageCtrl, deleteIngredientUsageCtrl,
} from '../controllers/ingredient_usage.controller.js';
import {
  listQuotesCtrl, createQuoteCtrl, getQuoteCtrl,
  updateQuoteCtrl, deleteQuoteCtrl,
} from '../controllers/quote.controller.js';
import {
  listSuppliersCtrl, createSupplierCtrl, getSupplierCtrl,
  updateSupplierCtrl, deleteSupplierCtrl,
} from '../controllers/supplier.controller.js';
import {
  listPurchaseOrdersCtrl, createPurchaseOrderCtrl, getPurchaseOrderCtrl,
  updatePurchaseOrderCtrl, deletePurchaseOrderCtrl,
} from '../controllers/purchase_order.controller.js';
import {
  listReceiptsCtrl, createReceiptCtrl, getReceiptCtrl,
} from '../controllers/receipt.controller.js';
import {
  listStockMovesCtrl, createStockMoveCtrl, getStockMoveCtrl,
} from '../controllers/stock_move.controller.js';
import {
  listSalesCtrl, createSaleCtrl, getSaleCtrl, updateSaleCtrl, deleteSaleCtrl,
  listSaleLinesCtrl, createSaleLineCtrl,
} from '../controllers/sale.controller.js';
import {
  listPaymentsCtrl, createPaymentCtrl, getPaymentCtrl,
} from '../controllers/payment.controller.js';
import {
  listExpensesCtrl, createExpenseCtrl, getExpenseCtrl,
  updateExpenseCtrl, deleteExpenseCtrl,
} from '../controllers/expense.controller.js';
import {
  listAdjustmentsCtrl, createAdjustmentCtrl,
} from '../controllers/adjustment.controller.js';
import {
  listExpenseRulesCtrl, createExpenseRuleCtrl, updateExpenseRuleCtrl, runExpenseRuleCtrl,
} from '../controllers/expense_rule.controller.js';
import {
  listFilesCtrl, createFileCtrl, getFileCtrl, deleteFileCtrl,
} from '../controllers/file.controller.js';
import {
  listRequestsCtrl, createRequestCtrl, getRequestCtrl, updateRequestStatusCtrl,
} from '../controllers/request.controller.js';
import {
  listStaffCtrl, getStaffCtrl, createStaffCtrl, updateStaffCtrl, deleteStaffCtrl,
  updateOwnPreferencesCtrl,
} from '../controllers/staff.controller.js';
import {
  listAuditEventsCtrl,
} from '../controllers/audit.controller.js';
import {
  createKioskOrderCtrl, createKioskPairingCodeCtrl, getKioskDeviceConfigCtrl,
  getKioskDeviceOrderCtrl, getKioskMenuConfigCtrl, getKioskMenuCtrl,
  getKioskSettingsCtrl, listKioskDevicesCtrl, listKioskOrdersCtrl,
  pairKioskDeviceCtrl, revokeKioskDeviceCtrl, unpairKioskDeviceCtrl,
  updateKioskDeviceCtrl, updateKioskFulfillmentCtrl, updateKioskMenuCtrl,
  updateKioskSettingsCtrl, updateProductModifiersCtrl,
} from '../controllers/kiosk.controller.js';
import {
  getBusinessTypes, getCategoryTemplates, getCategories, getCategory,
  createCategory, updateCategory, deleteCategory, applyCategoryTemplate,
  getRestaurantBusinessType, setRestaurantBusinessType,
  getReusableModifierGroups, getReusableModifierGroup,
  createReusableModifierGroup, updateReusableModifierGroup, deleteReusableModifierGroup,
  createReusableModifierOption, updateReusableModifierOption, deleteReusableModifierOption,
  addReusableModifierOptionIngredient, removeReusableModifierOptionIngredient,
  attachModifierGroupToProduct, detachModifierGroupFromProduct,
  getProductModifierGroups,
} from '../controllers/category.controller.js';
import { authenticate, checkRole, checkRestaurantAccess, AuthRequest } from '../middleware/auth.js';
import {
  requireOwnedResource as own,
  requireTenantBody as tenantBody,
  requireTenantReferences as refs,
  requireTenantQuery as tenantQuery,
} from '../middleware/tenant.js';
import { validate } from '../middleware/validate.js';
import {
  LoginSchema, RegisterStaffSchema, CreateStaffSchema,
  CreateIngredientSchema, CreateProductSchema, CreateSupplierSchema,
  CreatePurchaseOrderSchema, CreateReceiptSchema, CreateStockMoveSchema,
  CreateSaleSchema, CreateSaleLineSchema, CreateExpenseSchema,
  CreateRequestSchema, CreateRecipeSchema, CreateQuoteSchema,
  CreatePaymentSchema, CreateAdjustmentSchema,
  ImportIngredientsSchema,
  CreateExpenseRuleSchema, UUIDSchema, z,
  CreateFileSchema,
} from '../utils/validation.js';
import { CreateCategorySchema, UpdateCategorySchema } from '../controllers/category.controller.js';
import { asyncHandler } from '../middleware/error.js';
import { requireKioskDevice, requireKioskOrigin } from '../middleware/kioskAuth.js';
import { KioskPairSchema } from '../utils/kiosk.validation.js';

// Multer configuration for category image uploads
const categoryImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files are allowed'));
  },
});

const router = Router();

// ---------- Auth (public) ----------
router.post('/auth/register', validate(RegisterStaffSchema), register);
router.post('/auth/login', validate(LoginSchema), login);
router.post('/auth/refresh', refresh);
router.post('/auth/logout', logout);
router.post('/auth/logout-all', authenticate, logoutAll);
router.get('/auth/me', authenticate, me);

// ---------- Restaurants ----------
router.get('/restaurants', authenticate, asyncHandler(async (req: AuthRequest, res) => {
  if (!req.staff) throw new Error('Authenticated staff context missing');
  const { pool } = await import('../config/db.js');
  const result = await pool.query('SELECT * FROM restaurants WHERE id = $1', [req.staff!.restaurantId]);
  res.json({ success: true, data: result.rows });
}));

router.put('/restaurants/:id', authenticate, checkRole('owner'), own('restaurant'), asyncHandler(async (req: AuthRequest, res) => {
  if (!req.staff) throw new Error('Authenticated staff context missing');
  const { pool } = await import('../config/db.js');
  const schema = z.object({
    name: z.string().trim().min(1).max(180),
    city: z.string().optional(),
    timezone: z.string().default('Europe/Rome'),
    default_lang: z.string().default('en'),
    tolerance: z.number().nonnegative().default(500),
  });
  const data = schema.parse(req.body);
  const result = await pool.query(
    `UPDATE restaurants SET name = $1, city = $2, timezone = $3,
       default_lang = $4, tolerance = $5 WHERE id = $6 RETURNING *`,
    [data.name, data.city, data.timezone, data.default_lang, data.tolerance, req.staff!.restaurantId]
  );
  res.json({ success: true, data: result.rows[0] });
}));

// ---------- Staff ----------
router.get('/staff', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, listStaffCtrl);
router.post('/staff', authenticate, checkRole('owner', 'manager'), validate(CreateStaffSchema), createStaffCtrl);
router.put('/staff/me/preferences', authenticate, updateOwnPreferencesCtrl);
router.get('/staff/:id', authenticate, checkRole('owner', 'manager'), own('staff'), getStaffCtrl);
router.put('/staff/:id', authenticate, checkRole('owner', 'manager'), own('staff'), updateStaffCtrl);
router.delete('/staff/:id', authenticate, checkRole('owner'), own('staff'), deleteStaffCtrl);

// ---------- Ingredients ----------
router.get('/ingredients', authenticate, checkRole('owner', 'manager', 'stock'), checkRestaurantAccess, listIngredientsCtrl);
router.post('/ingredients', authenticate, checkRole('owner', 'manager', 'stock'), validate(CreateIngredientSchema), tenantBody, createIngredientCtrl);
router.post('/ingredients/import', authenticate, checkRole('owner', 'manager', 'stock'), validate(ImportIngredientsSchema), tenantBody, importIngredientsCtrl);
router.get('/ingredients/:id', authenticate, checkRole('owner', 'manager', 'stock'), own('ingredient'), getIngredientCtrl);
router.put('/ingredients/:id', authenticate, checkRole('owner', 'manager', 'stock'), own('ingredient'), updateIngredientCtrl);
router.delete('/ingredients/:id', authenticate, checkRole('owner'), own('ingredient'), deleteIngredientCtrl);

// ---------- Products ----------
router.get('/products', authenticate, checkRole('owner', 'manager', 'cashier', 'stock'), checkRestaurantAccess, listProductsCtrl);
router.post('/products', authenticate, checkRole('owner', 'manager'), validate(CreateProductSchema), tenantBody, createProductCtrl);
router.get('/products/:id', authenticate, checkRole('owner', 'manager', 'cashier', 'stock'), own('product'), getProductCtrl);
router.put('/products/:id', authenticate, checkRole('owner', 'manager'), own('product'), updateProductCtrl);
router.delete('/products/:id', authenticate, checkRole('owner'), own('product'), deleteProductCtrl);

// ---------- Recipes ----------
router.get('/recipes', authenticate, checkRole('owner', 'manager', 'stock'), checkRestaurantAccess, tenantQuery('productId', 'product'), listRecipesCtrl);
router.post('/recipes', authenticate, checkRole('owner', 'manager'), validate(CreateRecipeSchema), refs(
  { field: 'product_id', resource: 'product' },
  { field: 'ingredient_id', resource: 'ingredient' },
), createRecipeCtrl);
router.delete('/recipes/:id', authenticate, checkRole('owner'), own('recipe'), deleteRecipeCtrl);

// ---------- Recipe / Ingredient Usage ----------
router.get('/recipes/:recipeId/usage', authenticate, checkRole('owner', 'manager', 'stock'), own('recipe', 'recipeId'), listIngredientUsageCtrl);
router.post(
  '/recipes/:recipeId/usage',
  authenticate,
  checkRole('owner', 'manager'),
  own('recipe', 'recipeId'),
  validate(z.object({ ingredient_id: UUIDSchema, quantity: z.number().positive() })),
  refs({ field: 'ingredient_id', resource: 'ingredient' }),
  createIngredientUsageCtrl
);
router.delete('/usage/:id', authenticate, checkRole('owner'), own('ingredientUsage'), deleteIngredientUsageCtrl);

// ---------- Quotes ----------
router.get('/quotes', authenticate, checkRole('owner', 'manager', 'stock'), checkRestaurantAccess, listQuotesCtrl);
router.post('/quotes', authenticate, checkRole('owner', 'manager', 'stock'), validate(CreateQuoteSchema), tenantBody, refs(
  { field: 'supplier_id', resource: 'supplier' },
  { field: 'ingredient_id', resource: 'ingredient' },
), createQuoteCtrl);
router.get('/quotes/:id', authenticate, checkRole('owner', 'manager', 'stock'), own('quote'), getQuoteCtrl);
router.put('/quotes/:id', authenticate, checkRole('owner', 'manager', 'stock'), own('quote'), refs(
  { field: 'supplier_id', resource: 'supplier', optional: true },
  { field: 'ingredient_id', resource: 'ingredient', optional: true },
), updateQuoteCtrl);
router.delete('/quotes/:id', authenticate, checkRole('owner'), own('quote'), deleteQuoteCtrl);

// ---------- Suppliers ----------
router.get('/suppliers', authenticate, checkRole('owner', 'manager', 'stock'), checkRestaurantAccess, listSuppliersCtrl);
router.post('/suppliers', authenticate, checkRole('owner', 'manager'), validate(CreateSupplierSchema), tenantBody, createSupplierCtrl);
router.get('/suppliers/:id', authenticate, checkRole('owner', 'manager', 'stock'), own('supplier'), getSupplierCtrl);
router.put('/suppliers/:id', authenticate, checkRole('owner', 'manager'), own('supplier'), updateSupplierCtrl);
router.delete('/suppliers/:id', authenticate, checkRole('owner'), own('supplier'), deleteSupplierCtrl);

// ---------- Purchase Orders ----------
router.get('/purchase-orders', authenticate, checkRole('owner', 'manager', 'stock'), checkRestaurantAccess, listPurchaseOrdersCtrl);
router.post('/purchase-orders', authenticate, checkRole('owner', 'manager', 'stock'), validate(CreatePurchaseOrderSchema), tenantBody, refs(
  { field: 'supplier_id', resource: 'supplier' },
  { field: 'ingredient_id', resource: 'ingredient' },
), createPurchaseOrderCtrl);
router.get('/purchase-orders/:id', authenticate, checkRole('owner', 'manager', 'stock'), own('purchaseOrder'), getPurchaseOrderCtrl);
router.put('/purchase-orders/:id', authenticate, checkRole('owner', 'manager'), own('purchaseOrder'), refs(
  { field: 'supplier_id', resource: 'supplier', optional: true },
  { field: 'ingredient_id', resource: 'ingredient', optional: true },
), updatePurchaseOrderCtrl);
router.delete('/purchase-orders/:id', authenticate, checkRole('owner'), own('purchaseOrder'), deletePurchaseOrderCtrl);

// ---------- Receipts ----------
router.get('/receipts', authenticate, checkRole('owner', 'manager', 'stock'), checkRestaurantAccess, listReceiptsCtrl);
router.post('/receipts', authenticate, checkRole('owner', 'manager', 'stock'), validate(CreateReceiptSchema), tenantBody, refs(
  { field: 'order_id', resource: 'purchaseOrder' },
), createReceiptCtrl);
router.get('/receipts/:id', authenticate, checkRole('owner', 'manager', 'stock'), own('receipt'), getReceiptCtrl);

// ---------- Stock Moves ----------
router.get('/stock-moves', authenticate, checkRole('owner', 'manager', 'stock'), checkRestaurantAccess, listStockMovesCtrl);
router.post('/stock-moves', authenticate, checkRole('owner', 'manager', 'stock'), validate(CreateStockMoveSchema), tenantBody, refs(
  { field: 'ingredient_id', resource: 'ingredient' },
), createStockMoveCtrl);
router.get('/stock-moves/:id', authenticate, checkRole('owner', 'manager', 'stock'), own('stockMove'), getStockMoveCtrl);

// ---------- Sales ----------
router.get('/sales', authenticate, checkRole('owner', 'manager', 'cashier'), checkRestaurantAccess, listSalesCtrl);
router.post('/sales', authenticate, checkRole('owner', 'manager', 'cashier'), validate(CreateSaleSchema), tenantBody, createSaleCtrl);
router.get('/sales/:id', authenticate, checkRole('owner', 'manager', 'cashier'), own('sale'), getSaleCtrl);
router.put('/sales/:id', authenticate, checkRole('owner', 'manager', 'cashier'), own('sale'), updateSaleCtrl);
router.delete('/sales/:id', authenticate, checkRole('owner'), own('sale'), deleteSaleCtrl);

// ---------- Sale Lines ----------
router.get('/sales/:saleId/lines', authenticate, checkRole('owner', 'manager', 'cashier'), own('sale', 'saleId'), listSaleLinesCtrl);
router.post('/sales/:saleId/lines', authenticate, checkRole('owner', 'manager', 'cashier'), own('sale', 'saleId'), validate(CreateSaleLineSchema), createSaleLineCtrl);

// ---------- Payments ----------
router.get('/payments', authenticate, checkRole('owner', 'manager', 'cashier'), checkRestaurantAccess, listPaymentsCtrl);
router.post('/payments', authenticate, checkRole('owner', 'manager', 'cashier'), validate(CreatePaymentSchema), refs(
  { field: 'sale_id', resource: 'sale' },
), createPaymentCtrl);
router.get('/payments/:id', authenticate, checkRole('owner', 'manager', 'cashier'), own('payment'), getPaymentCtrl);

// ---------- Adjustments ----------
router.get('/adjustments', authenticate, checkRole('owner', 'manager', 'cashier'), checkRestaurantAccess, listAdjustmentsCtrl);
router.post('/adjustments', authenticate, checkRole('owner', 'manager', 'cashier'), validate(CreateAdjustmentSchema), tenantBody, refs(
  { field: 'sale_id', resource: 'sale', optional: true },
), createAdjustmentCtrl);

// ---------- Expenses ----------
router.get('/expenses', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, listExpensesCtrl);
router.post('/expenses', authenticate, checkRole('owner', 'manager'), validate(CreateExpenseSchema), tenantBody, refs(
), createExpenseCtrl);
router.get('/expenses/:id', authenticate, checkRole('owner', 'manager'), own('expense'), getExpenseCtrl);
router.put('/expenses/:id', authenticate, checkRole('owner', 'manager'), own('expense'), updateExpenseCtrl);
router.delete('/expenses/:id', authenticate, checkRole('owner'), own('expense'), deleteExpenseCtrl);

// ---------- Expense Rules ----------
router.get('/expense-rules', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, listExpenseRulesCtrl);
router.post('/expense-rules', authenticate, checkRole('owner', 'manager'), validate(CreateExpenseRuleSchema), tenantBody, createExpenseRuleCtrl);
router.put('/expense-rules/:id', authenticate, checkRole('owner', 'manager'), own('expenseRule'), updateExpenseRuleCtrl);
router.post('/expense-rules/:id/run', authenticate, checkRole('owner', 'manager'), own('expenseRule'), runExpenseRuleCtrl);

// ---------- Files ----------
router.get('/files', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, listFilesCtrl);
router.post('/files', authenticate, checkRole('owner', 'manager'), tenantBody, validate(CreateFileSchema), createFileCtrl);
router.get('/files/:id', authenticate, checkRole('owner', 'manager'), own('file'), getFileCtrl);
router.delete('/files/:id', authenticate, checkRole('owner'), own('file'), deleteFileCtrl);

// ---------- Requests ----------
router.get('/requests', authenticate, checkRole('owner', 'manager', 'stock', 'cashier'), checkRestaurantAccess, listRequestsCtrl);
router.post('/requests', authenticate, checkRole('owner', 'manager', 'stock', 'cashier'), validate(CreateRequestSchema), tenantBody, refs(
), createRequestCtrl);
router.get('/requests/:id', authenticate, checkRole('owner', 'manager', 'stock', 'cashier'), own('request'), getRequestCtrl);
router.patch('/requests/:id/status', authenticate, checkRole('owner'), own('request'), updateRequestStatusCtrl);

// ---------- Audit ----------
router.get('/audit', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, listAuditEventsCtrl);

// ---------- Business Types & Categories ----------
router.get('/business-types', authenticate, checkRestaurantAccess, getBusinessTypes);
router.get('/business-types/:businessTypeId/templates', authenticate, checkRestaurantAccess, getCategoryTemplates);
router.get('/restaurant/business-type', authenticate, checkRole('owner'), checkRestaurantAccess, getRestaurantBusinessType);
router.put('/restaurant/business-type', authenticate, checkRole('owner'), checkRestaurantAccess, setRestaurantBusinessType);

router.get('/categories', authenticate, checkRole('owner', 'manager', 'cashier', 'stock'), checkRestaurantAccess, getCategories);
router.get('/categories/:categoryId', authenticate, checkRole('owner', 'manager', 'cashier', 'stock'), checkRestaurantAccess, getCategory);
router.post('/categories', authenticate, checkRole('owner'), checkRestaurantAccess, categoryImageUpload.single('image'), validate(CreateCategorySchema), createCategory);
router.put('/categories/:categoryId', authenticate, checkRole('owner'), checkRestaurantAccess, categoryImageUpload.single('image'), validate(UpdateCategorySchema), updateCategory);
router.delete('/categories/:categoryId', authenticate, checkRole('owner'), checkRestaurantAccess, deleteCategory);
router.post('/categories/template', authenticate, checkRole('owner'), checkRestaurantAccess, applyCategoryTemplate);

// ---------- Reusable Modifier Groups ----------
router.get('/modifier-groups', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, getReusableModifierGroups);
router.get('/modifier-groups/:groupId', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, getReusableModifierGroup);
router.post('/modifier-groups', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, createReusableModifierGroup);
router.put('/modifier-groups/:groupId', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, updateReusableModifierGroup);
router.delete('/modifier-groups/:groupId', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, deleteReusableModifierGroup);

router.post('/modifier-groups/:groupId/options', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, createReusableModifierOption);
router.put('/modifier-options/:optionId', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, updateReusableModifierOption);
router.delete('/modifier-options/:optionId', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, deleteReusableModifierOption);

router.post('/modifier-options/:optionId/ingredients', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, addReusableModifierOptionIngredient);
router.delete('/modifier-options/:optionId/ingredients/:ingredientId', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, removeReusableModifierOptionIngredient);

router.post('/products/:productId/modifier-groups', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, attachModifierGroupToProduct);
router.delete('/products/:productId/modifier-groups/:groupId', authenticate, checkRole('owner', 'manager'), checkRestaurantAccess, detachModifierGroupFromProduct);
router.get('/products/:productId/modifier-groups', authenticate, checkRole('owner', 'manager', 'cashier', 'stock'), checkRestaurantAccess, getProductModifierGroups);

// ---------- Self-Service Kiosk (employee-managed) ----------
router.get('/kiosk/settings', authenticate, checkRole('owner'), getKioskSettingsCtrl);
router.put('/kiosk/settings', authenticate, checkRole('owner'), updateKioskSettingsCtrl);
router.get('/kiosk/menu-config', authenticate, checkRole('owner'), getKioskMenuConfigCtrl);
router.put('/kiosk/menu-config', authenticate, checkRole('owner'), updateKioskMenuCtrl);
router.put('/kiosk/products/:productId/modifiers', authenticate, checkRole('owner'), updateProductModifiersCtrl);
router.get('/kiosk/devices', authenticate, checkRole('owner'), listKioskDevicesCtrl);
router.post('/kiosk/pairing-codes', authenticate, checkRole('owner'), createKioskPairingCodeCtrl);
router.post('/kiosk/devices/:deviceId/rotate', authenticate, checkRole('owner'), createKioskPairingCodeCtrl);
router.patch('/kiosk/devices/:deviceId', authenticate, checkRole('owner'), updateKioskDeviceCtrl);
router.delete('/kiosk/devices/:deviceId', authenticate, checkRole('owner'), revokeKioskDeviceCtrl);
router.get('/kiosk/orders', authenticate, checkRole('owner', 'manager', 'cashier'), listKioskOrdersCtrl);
router.patch('/kiosk/orders/:saleId/fulfillment', authenticate, checkRole('owner', 'manager', 'cashier'), updateKioskFulfillmentCtrl);

// ---------- Kiosk device API (separate from employee authentication) ----------
router.post('/kiosk/pair', requireKioskOrigin, validate(KioskPairSchema), pairKioskDeviceCtrl);
router.get('/kiosk/device/config', requireKioskOrigin, requireKioskDevice, getKioskDeviceConfigCtrl);
router.get('/kiosk/device/menu', requireKioskOrigin, requireKioskDevice, getKioskMenuCtrl);
router.post('/kiosk/device/unpair', requireKioskOrigin, requireKioskDevice, unpairKioskDeviceCtrl);
router.post('/kiosk/device/orders', requireKioskOrigin, requireKioskDevice, createKioskOrderCtrl);
router.get('/kiosk/device/orders/:saleId', requireKioskOrigin, requireKioskDevice, getKioskDeviceOrderCtrl);

export default router;

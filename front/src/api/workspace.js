import { api } from './client.js';
import {
  adjustmentFromApi,
  auditFromApi,
  expenseFromApi,
  ingredientFromApi,
  moveFromApi,
  orderFromApi,
  paymentFromApi,
  productFromApi,
  quoteFromApi,
  recipeFromApi,
  receiptFromApi,
  requestFromApi,
  ruleFromApi,
  saleFromApi,
  saleLineFromApi,
  staffFromApi,
  toMicro,
  toMilli,
} from './adapters.js';
import { session } from '../state/session.js';

const rows = async (path) => {
  const result = await api.get(path);
  if (!Array.isArray(result.data)) throw new Error(`Expected a list response from ${path}`);
  return result.data;
};

const idOf = (result) => {
  const id = result?.data?.id;
  if (!id) throw new Error('The API did not return a persisted record ID');
  return id;
};
const today = (date) => date || session.today;

export const workspaceService = {
  async load(restaurantId, user) {
    if (!restaurantId || !user) throw new Error('An authenticated restaurant workspace is required');

    const owner = user.role === 'owner';
    const manager = user.role === 'manager';
    const stock = user.role === 'stock';
    const cashier = user.role === 'cashier';
    const catalog = owner || manager || stock || cashier;
    const inventory = owner || manager || stock;
    const purchasing = owner || manager || stock;
    const sales = owner || manager || cashier;
    const expenses = owner || manager;

    const [restaurants, staff, ingredients, products, suppliers, salesRows, orders, receipts,
      moves, expensesRows, requestsRows, events, files, paymentsRows, quotesRows, rulesRows,
      adjustmentsRows, categoriesRows] = await Promise.all([
      rows('/restaurants'),
      owner ? rows('/staff') : Promise.resolve([]),
      inventory ? rows('/ingredients') : Promise.resolve([]),
      catalog ? rows('/products') : Promise.resolve([]),
      purchasing ? rows('/suppliers') : Promise.resolve([]),
      sales ? rows('/sales') : Promise.resolve([]),
      purchasing ? rows('/purchase-orders') : Promise.resolve([]),
      purchasing ? rows('/receipts') : Promise.resolve([]),
      inventory ? rows('/stock-moves') : Promise.resolve([]),
      expenses ? rows('/expenses') : Promise.resolve([]),
      owner || cashier || stock ? rows('/requests') : Promise.resolve([]),
      owner || manager ? rows('/audit') : Promise.resolve([]),
      expenses ? rows('/files') : Promise.resolve([]),
      sales ? rows('/payments') : Promise.resolve([]),
      purchasing ? rows('/quotes') : Promise.resolve([]),
      expenses ? rows('/expense-rules') : Promise.resolve([]),
      sales ? rows('/adjustments') : Promise.resolve([]),
      catalog ? rows('/categories?active=false') : Promise.resolve([]),
    ]);

    if (!restaurants.length) throw new Error('The authenticated restaurant no longer exists');
    const recipes = inventory
      ? (await Promise.all(products.map((product) => rows(`/recipes?productId=${encodeURIComponent(product.id)}`)))).flat()
      : [];
    const adaptedSales = salesRows.map(saleFromApi);
    const saleLineGroups = await Promise.all(
      adaptedSales.map(async (sale) => (await rows(`/sales/${sale.id}/lines`)).map(saleLineFromApi))
    );
    const saleLines = saleLineGroups.flat();

    const use = [];
    for (const line of saleLines) {
      for (const component of line.recipe_snapshot || []) {
        use.push({
          line: line.id,
          ing: component.ingredient_id,
          qty: toMilli(component.quantity),
          avg: toMicro(component.unit_cost),
        });
      }
    }

    const adaptedExpenses = expensesRows.map(expenseFromApi);
    const expenseTotals = adaptedExpenses
      .filter((expense) => !expense.archived && expense.status !== 'draft')
      .map(({ id, date, amount, category }) => ({ id, date, amount, category }));

    return {
      config: restaurants[0],
      staff: staff.map(staffFromApi),
      ingredients: ingredients.map(ingredientFromApi),
      products: products.map(productFromApi),
      suppliers,
      sales: adaptedSales,
      saleLines: saleLines.map((line) => ({ ...line, sale: line.sale_id })),
      orders: orders.map(orderFromApi),
      receipts: receipts.map(receiptFromApi),
      moves: moves.map(moveFromApi),
      payments: paymentsRows.map(paymentFromApi),
      adjustments: adjustmentsRows.map(adjustmentFromApi),
      expenses: adaptedExpenses,
      expenseTotals,
      rules: rulesRows.map(ruleFromApi),
      requests: requestsRows.map(requestFromApi),
      events: events.map(auditFromApi),
      files,
      quotes: quotesRows.map(quoteFromApi),
      recipes: recipes.map(recipeFromApi),
      categories: categoriesRows,
      use,
      loadErrors: [],
    };
  },

  async call(key, v = {}) {
    const model = session.model;
    if (!model) throw new Error('Workspace not initialized. Please refresh the page.');
    const restaurantId = model.config?.id;
    const actorId = model.actor?.id;
    if (!restaurantId || !actorId) throw new Error('The active restaurant session is incomplete');

    const handlers = {
      staffSave: async () => {
        const owner = model.actor.role === 'owner';
        const body = {
          name: v.name,
          email: v.email,
          lang: v.lang || 'en',
          theme: v.theme || 'olive',
          mode: v.mode || 'light',
          position: v.position,
          address: v.address,
          phone: v.phone,
          start_date: v.start,
          end_date: v.end,
        };
        if (!v.id || owner) {
          body.role = v.role;
          body.access = v.access || [];
          body.status = v.status || 'active';
        }
        if (v.id) return idOf(await api.put(`/staff/${v.id}`, body));
        if (!v.password) throw new Error('A password is required for a new staff account');
        return idOf(await api.post('/staff', { ...body, password: v.password }));
      },
      staffDelete: async () => {
        await api.delete(`/staff/${v}`);
        return v;
      },
      ingredientSave: async () => {
        const body = {
          name: v.name,
          code: v.code,
          category: v.category || 'other',
          unit: v.unit || 'pc',
          qty: Number(v.qty || 0) / 1000,
          avg_cost: Number(v.avg_cost || 0) / 1_000_000,
          min_qty: Number(v.min || 0) / 1000,
          tolerance: Number(v.tolerance ?? 500) / 1000,
          active: v.active === undefined ? 1 : Number(v.active),
        };
        return idOf(v.id
          ? await api.put(`/ingredients/${v.id}`, body)
          : await api.post('/ingredients', { ...body, restaurant_id: restaurantId }));
      },
      ingredientDelete: async () => {
        await api.put(`/ingredients/${v}`, { active: 0 });
        return v;
      },
      productSave: async () => {
        const body = {
          name: v.name,
          code: v.code,
          category: v.category || 'other',
          price: Number(v.price || 0) / 100,
          edit_price: Number(v.edit_price || v.price || 0) / 100,
          active: 1,
          recipe: (v.recipe || []).map((component) => ({
            ingredient_id: component.ingredient_id || component.ing,
            quantity: Number(component.quantity ?? component.qty) / 1000,
          })),
        };
        return idOf(v.id
          ? await api.put(`/products/${v.id}`, body)
          : await api.post('/products', { ...body, restaurant_id: restaurantId }));
      },
      productDelete: async () => {
        await api.delete(`/products/${v}`);
        return v;
      },
      recipeSave: async () => {
        const result = await api.post('/recipes', {
          product_id: v.product_id || v.product,
          ingredient_id: v.ingredient_id || v.ing,
          quantity: Number(v.quantity ?? v.qty) / 1000,
        });
        return idOf(result);
      },
      supplierSave: async () => {
        const body = {
          name: v.name,
          contact: v.contact || '',
          email: v.email || '',
          phone: v.phone || '',
          active: v.active === undefined ? 1 : Number(v.active),
        };
        return idOf(v.id
          ? await api.put(`/suppliers/${v.id}`, body)
          : await api.post('/suppliers', { ...body, restaurant_id: restaurantId }));
      },
      supplierDelete: async () => {
        await api.delete(`/suppliers/${v}`);
        return v;
      },
      quoteSave: async () => idOf(await api.post('/quotes', {
        restaurant_id: restaurantId,
        supplier_id: v.supplier_id || v.supplier,
        ingredient_id: v.ingredient_id || v.ing,
        price: Number(v.price) / 1_000_000,
        date: today(v.date),
      })),
      usageList: async () => (await rows(`/recipes/${v.recipeId}/usage`)),
      orderSave: async () => {
        const body = {
          restaurant_id: restaurantId,
          supplier_id: v.supplier_id || v.supplier,
          ingredient_id: v.ingredient_id || v.ing,
          qty: Number(v.qty) / 1000,
          price: Number(v.price) / 1_000_000,
          submit: Boolean(v.submit),
          date: today(v.date),
          expected: v.expected || undefined,
          note: v.note || '',
        };
        return idOf(v.id
          ? await api.put(`/purchase-orders/${v.id}`, body)
          : await api.post('/purchase-orders', body));
      },
      orderDelete: async () => {
        await api.delete(`/purchase-orders/${v}`);
        return v;
      },
      receive: async () => {
        if (v.reason?.trim()) {
          throw new Error('Price-difference notes are not supported by this API');
        }
        return idOf(await api.post('/receipts', {
          restaurant_id: restaurantId,
          order_id: v.order_id || v.order,
          supplier_id: v.supplier_id || v.supplier,
          ingredient_id: v.ingredient_id || v.ing,
          qty: Number(v.qty) / 1000,
          price: Number(v.price) / 1_000_000,
          ref: v.ref,
          date: today(v.date),
        }));
      },
      opening: async () => idOf(await api.post('/stock-moves', {
        restaurant_id: restaurantId,
        ingredient_id: v.ingredient_id || v.ing,
        qty: Number(v.qty) / 1000,
        type: 'opening',
        date: today(v.date),
        note: v.note || '',
        price: Number(v.price || 0) / 1_000_000,
      })),
      count: async () => {
        const result = await api.post('/stock-moves', {
          restaurant_id: restaurantId,
          ingredient_id: v.ingredient_id || v.ing,
          actual: Number(v.actual) / 1000,
          expected: Number(v.expected) / 1000,
          type: 'count',
          date: today(v.date),
          note: v.note || '',
        });
        return result.data?.request?.id || result.data?.id;
      },
      waste: async () => idOf(await api.post('/stock-moves', {
        restaurant_id: restaurantId,
        ingredient_id: v.ingredient_id || v.ing,
        qty: Number(v.qty) / 1000,
        type: 'waste',
        date: today(v.date),
        note: v.note || '',
      })),
      draft: async () => idOf(await api.post('/sales', {
        restaurant_id: restaurantId,
        status: 'draft',
        date: today(v.date),
        lines: (v.lines || []).map((line) => ({
          product_id: line.product_id || line.product,
          qty: Number(line.qty),
        })),
      })),
      confirm: async () => {
        if (v.id) return idOf(await api.put(`/sales/${v.id}`, { status: 'confirmed' }));
        return idOf(await api.post('/sales', {
          restaurant_id: restaurantId,
          status: 'confirmed',
          date: today(v.date),
          lines: (v.lines || []).map((line) => ({
            product_id: line.product_id || line.product,
            qty: Number(line.qty),
          })),
        }));
      },
      pay: async () => {
        const result = await api.post('/payments', {
          sale_id: v.sale_id || v.id,
          cash: Number(v.cash || 0) / 100,
          card: Number(v.card || 0) / 100,
          date: today(v.date),
          ref: v.ref || '',
        });
        return result.data.sale_id;
      },
      requestCorrection: async () => idOf(await api.post('/requests', {
        restaurant_id: restaurantId,
        kind: v.kind,
        ref: v.sale || v.sale_id,
        impact: Number(v.amount || v.impact || 0) / 100,
        details: {
          line: v.line || v.line_id,
          qty: Number(v.qty || 1),
          reason: v.reason || '',
        },
        date: today(v.date),
      })),
      applyCorrection: async () => idOf(await api.post('/adjustments', {
        request_id: v.request_id || v.id,
        outcome: v.outcome || 'consumed',
        ref: v.ref,
      })),
      decision: async () => idOf(await api.patch(`/requests/${v.id}/status`, {
        status: v.approve ? 'approved' : 'rejected',
      })),
      expenseSave: async () => {
        if (v.file || v.removeFile) {
          throw new Error('Expense attachments are not supported by this API');
        }
        const status = ['draft', 'paid', 'unpaid'].includes(v.status) ? v.status : undefined;
        const body = {
          category: v.category,
          amount: Number(v.amount) / 100,
          date: today(v.date),
          title: v.title || v.text || '',
          note: v.note || v.text || '',
          ...(status ? { status } : {}),
          due_date: v.due || undefined,
          paid_date: v.paidDate || undefined,
        };
        return idOf(v.id
          ? await api.put(`/expenses/${v.id}`, body)
          : await api.post('/expenses', { ...body, restaurant_id: restaurantId }));
      },
      expenseDelete: async () => {
        await api.delete(`/expenses/${v}`);
        return v;
      },
      ruleSave: async () => {
        const body = {
          amount: Number(v.amount) / 100,
          title: v.title || v.text,
          category: v.category,
          frequency: v.frequency,
          next_run: v.next,
          mode: v.mode,
        };
        return idOf(v.id
          ? await api.put(`/expense-rules/${v.id}`, body)
          : await api.post('/expense-rules', { ...body, restaurant_id: restaurantId }));
      },
      runRule: async () => idOf(await api.post(`/expense-rules/${v.id}/run`, {})),
      preferences: async () => {
        const result = await api.put('/staff/me/preferences', {
          lang: v.lang || 'en',
          theme: v.theme || 'olive',
          mode: v.mode || 'light',
        });
        return result.data;
      },
      organization: async () => idOf(await api.put(`/restaurants/${restaurantId}`, {
        name: v.name,
        city: v.city || '',
        timezone: v.timezone || 'Europe/Rome',
        default_lang: v.default_lang || v.defaultLang || 'en',
        tolerance: Number(v.tolerance || 500),
      })),
      importItems: async () => {
        const result = await api.post('/ingredients/import', {
          restaurant_id: restaurantId,
          rows: (v.rows || []).map((item) => ({
            name: item.name,
            code: item.code,
            category: item.category || 'other',
            unit: item.unit || 'pc',
            min_qty: Number(item.min || 0) / 1000,
            tolerance: Number(item.tolerance ?? 500) / 1000,
          })),
        });
        return String(result.data.created);
      },
      categorySave: async () => {
        const formData = new FormData();
        formData.append('name', v.name);
        formData.append('display_name', v.display_name && v.display_name.trim() ? v.display_name.trim() : v.name);
        formData.append('description', v.description || '');
        if (v.image_url && v.image_url instanceof File) {
          formData.append('image', v.image_url);
        }
        if (v.id) {
          return idOf(await api.put(`/categories/${v.id}`, formData));
        }
        formData.append('restaurant_id', restaurantId);
        return idOf(await api.post('/categories', formData));
      },
      categoryDelete: async () => {
        const id = typeof v === 'string' ? v : (v?.id || v);
        await api.delete(`/categories/${id}`);
        return id;
      },
    };

    const handler = handlers[key];
    if (!handler) throw new Error(`Unknown command: ${key}`);
    return handler();
  },
};

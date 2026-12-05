import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://not-used:unused@127.0.0.1:1/not-used';
process.env.ACCESS_TOKEN_SECRET = 'post-creation-unit-access-secret';
process.env.REFRESH_TOKEN_SECRET = 'post-creation-unit-refresh-secret';

const [{ createApp }, { pool }, { signAccessToken }] = await Promise.all([
  import('../../src/app.ts'),
  import('../../src/config/db.ts'),
  import('../../src/utils/jwt.ts'),
]);

const ids = {
  restaurant: '10000000-0000-4000-8000-000000000001',
  staff: '10000000-0000-4000-8000-000000000002',
  ingredient: '10000000-0000-4000-8000-000000000003',
  product: '10000000-0000-4000-8000-000000000004',
  supplier: '10000000-0000-4000-8000-000000000005',
  order: '10000000-0000-4000-8000-000000000006',
  sale: '10000000-0000-4000-8000-000000000007',
  line: '10000000-0000-4000-8000-000000000008',
  request: '10000000-0000-4000-8000-000000000009',
  rule: '10000000-0000-4000-8000-000000000010',
  recipe: '10000000-0000-4000-8000-000000000011',
  foreign: '10000000-0000-4000-8000-000000000099',
};

const state = {
  sequence: 0,
  queries: [],
  products: [],
  duplicateRecipe: false,
  duplicateStaffEmail: false,
  saleStatus: 'confirmed',
};

const result = (rows = []) => ({ rows, rowCount: rows.length });
const empty = () => result();

function nextId() {
  state.sequence += 1;
  return `20000000-0000-4000-8000-${String(state.sequence).padStart(12, '0')}`;
}

function fixtureRow(table, params = []) {
  const id = nextId();
  switch (table) {
    case 'restaurants':
      return { id, name: params[0] };
    case 'staff':
      return {
        id,
        restaurant_id: params[0] || ids.restaurant,
        name: params[1] || 'Test Owner',
        email: params[2] || 'owner@test.invalid',
        role: params[4] || 'owner',
        access: ['organization', 'staff', 'ingredients', 'products', 'purchases', 'stock', 'sales', 'cashier', 'expenses', 'approvals', 'audit'],
        lang: 'en',
        theme: 'olive',
        mode: 'light',
        position: params[9] ?? null,
        address: params[10] ?? null,
        phone: params[11] ?? null,
        start_date: params[12] || null,
        end_date: params[13] || null,
        status: params[14] || 'active',
      };
    case 'products': {
      // New schema: restaurant_id, name, code, category, category_id, price, edit_price, active
      const row = {
        id,
        restaurant_id: params[0] || ids.restaurant,
        name: params[1] || 'Test product',
        code: params[2] || null,
        category: params[3] || 'food',
        category_id: params[4] || null,
        price: params[5] ?? 10,
        edit_price: params[6] ?? 10,
        active: params[7] ?? 1,
      };
      state.products.push(row);
      return row;
    }
    case 'purchase_orders':
      return {
        id,
        restaurant_id: params[0] || ids.restaurant,
        supplier_id: params[1] || ids.supplier,
        ingredient_id: params[2] || ids.ingredient,
        qty: params[3] ?? 5,
        price: params[4] ?? 2,
        status: params[5] || 'draft',
      };
    case 'ingredients':
      return {
        id,
        restaurant_id: params[0] || ids.restaurant,
        name: params[1] || 'Test ingredient',
        code: params[2] || 'TEST',
        category: params[3] || 'other',
        unit: params[4] || 'kg',
        qty: 0,
        avg_cost: 0,
        min_qty: params[7] ?? 0,
        tolerance: params[8] ?? 0.5,
        active: 1,
      };
    case 'expense_rules':
      return { id, active: params[7] ?? true };
    case 'sales':
      return { id, restaurant_id: ids.restaurant, status: 'draft', total: params[2] ?? 0, paid: 0 };
    case 'recipes':
      return { id, product_id: params[0], ingredient_id: params[1], quantity: params[2] };
    default:
      return { id };
  }
}

async function fakeQuery(text, params = []) {
  const sql = String(text).replace(/\s+/g, ' ').trim().toLowerCase();
  state.queries.push(sql);

  if (/^(begin|commit|rollback)$/.test(sql) || sql.startsWith('select pg_advisory_xact_lock')) {
    return empty();
  }
  if (sql.includes('select 1 from staff where lower(email)')) {
    return state.duplicateStaffEmail ? result([{ exists: 1 }]) : empty();
  }
  if (sql.includes('select 1 from ingredients where restaurant_id') && sql.includes('lower(code)')) {
    return empty();
  }
  if (sql.includes('select 1 from receipts where')) return empty();
  if (sql.includes('select 1 from stock_moves where')) return empty();
  if (sql.startsWith('select exists(')) {
    return result([{ supplier_ok: true, ingredient_ok: true }]);
  }
  if (sql.includes('from products') && sql.includes('where p.restaurant_id = $1') && sql.includes('order by')) {
    return result(state.products);
  }
  if (sql.includes('from products')) {
    if (params[0] === ids.foreign) return empty();
    return result([{
      id: ids.product,
      restaurant_id: ids.restaurant,
      name: 'Test product',
      price: 10,
      active: 1,
    }]);
  }
  if (sql.includes('from ingredients')) {
    if (params[0] === ids.foreign) return empty();
    return result([{
      id: ids.ingredient,
      restaurant_id: ids.restaurant,
      name: 'Test ingredient',
      qty: 0,
      avg_cost: 0,
      tolerance: 0.5,
      active: 1,
    }]);
  }
  if (sql.includes('from purchase_orders')) {
    return result([{
      id: ids.order,
      restaurant_id: ids.restaurant,
      supplier_id: ids.supplier,
      ingredient_id: ids.ingredient,
      qty: 5,
      received: 0,
      price: 2,
      status: 'approved',
    }]);
  }
  if (sql.includes('from sales')) {
    return result([{
      id: ids.sale,
      restaurant_id: ids.restaurant,
      status: state.saleStatus,
      total: 10,
      paid: 0,
    }]);
  }
  if (sql.includes('from requests')) {
    return result([{
      id: ids.request,
      restaurant_id: ids.restaurant,
      status: 'approved',
      kind: 'discount',
      ref: ids.sale,
      impact: 1,
      details: { line: ids.line, qty: 1 },
    }]);
  }
  if (sql.includes('from sale_lines')) {
    return result([{ id: ids.line, sale_id: ids.sale, qty: 1, qty_reversed: 0, recipe_snapshot: [] }]);
  }
  if (sql.includes('from expense_rules')) {
    return result([{
      id: ids.rule,
      restaurant_id: ids.restaurant,
      amount: 10,
      title: 'Test rule',
      category: 'rent',
      frequency: 'monthly',
      mode: 'review',
      next_run: new Date().toISOString().slice(0, 10),
      active: true,
    }]);
  }
  if (sql.startsWith('select 1 from')) {
    if (params[0] === ids.foreign) return empty();
    return result([{ exists: 1 }]);
  }
  if (sql.includes('insert into recipes') && state.duplicateRecipe) {
    const error = new Error('duplicate key value violates unique constraint');
    error.code = '23505';
    throw error;
  }
  if (sql.startsWith('insert into')) {
    const table = sql.match(/^insert into ([a-z_]+)/)?.[1];
    const row = fixtureRow(table, params);
    return sql.includes('returning') ? result([row]) : empty();
  }
  if (sql.startsWith('update') && sql.includes('returning')) {
    return result([{ id: params.at(-1) || nextId() }]);
  }
  return empty();
}

pool.query = fakeQuery;
pool.connect = async () => ({ query: fakeQuery, release() {} });

const app = createApp();
let server;
let baseUrl;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
});

function token(role = 'owner', access = role === 'owner' 
  ? ['organization', 'staff', 'ingredients', 'products', 'purchases', 'stock', 'sales', 'cashier', 'expenses', 'approvals', 'audit'] 
  : []) {
  return signAccessToken({
    staffId: ids.staff,
    restaurantId: ids.restaurant,
    role,
    email: `${role}@test.invalid`,
    access,
  });
}

async function request(path, body, authToken = token(), method = 'POST') {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(authToken ? { authorization: `Bearer ${authToken}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

const today = new Date().toISOString().slice(0, 10);
const creationCases = [
  {
    name: 'registration',
    path: '/auth/register',
    auth: null,
    body: { restaurant_name: 'Test restaurant', name: 'Test owner', email: 'new@test.invalid', password: 'secret12' },
    id: (body) => body.data.staff.id,
  },
  {
    name: 'staff',
    path: '/staff',
    body: {
      name: 'Test cashier',
      email: 'cashier@test.invalid',
      password: 'secret12',
      role: 'cashier',
      position: 'Head chef',
      address: '1 Test Street',
      phone: '+390001234',
      start_date: today,
      end_date: '',
      status: 'active',
    },
  },
  { name: 'ingredient', path: '/ingredients', body: { name: 'Tomato', code: 'TOM', unit: 'kg' } },
  { name: 'ingredient import', path: '/ingredients/import', body: { rows: [{ name: 'Onion', code: 'ONI', unit: 'kg' }] }, id: (body) => body.data.created },
  { name: 'product', path: '/products', body: { name: 'Soup', code: 'SOUP', price: 12.345, recipe: [{ ingredient_id: ids.ingredient, quantity: 0.25 }] } },
  { name: 'recipe', path: '/recipes', body: { product_id: ids.product, ingredient_id: ids.ingredient, quantity: 0.25 } },
  { name: 'recipe usage', path: `/recipes/${ids.recipe}/usage`, body: { ingredient_id: ids.ingredient, quantity: 0.25 } },
  { name: 'quote', path: '/quotes', body: { supplier_id: ids.supplier, ingredient_id: ids.ingredient, price: 2, date: today } },
  { name: 'supplier', path: '/suppliers', body: { name: 'Test supplier' } },
  { name: 'purchase order', path: '/purchase-orders', body: { supplier_id: ids.supplier, ingredient_id: ids.ingredient, qty: 5, price: 2, date: today } },
  { name: 'receipt', path: '/receipts', body: { order_id: ids.order, qty: 1, price: 2, date: today } },
  { name: 'stock movement', path: '/stock-moves', body: { ingredient_id: ids.ingredient, type: 'opening', qty: 1, date: today } },
  { name: 'sale', path: '/sales', body: { lines: [{ product_id: ids.product, qty: 1 }] } },
  { name: 'sale line', path: `/sales/${ids.sale}/lines`, body: { product_id: ids.product, qty: 1 } },
  { name: 'payment', path: '/payments', body: { sale_id: ids.sale, cash: 1, date: today } },
  { name: 'adjustment', path: '/adjustments', body: { request_id: ids.request } },
  { name: 'expense', path: '/expenses', body: { category: 'rent', amount: 10, date: today } },
  { name: 'expense rule', path: '/expense-rules', body: { amount: 10, title: 'Rent', category: 'rent', frequency: 'monthly', next_run: today, mode: 'review', active: false } },
  { name: 'file metadata', path: '/files', body: { name: 'receipt.pdf', mime: 'application/pdf', size: 12, path: 'uploads/receipt.pdf' } },
  { name: 'approval request', path: '/requests', body: { kind: 'count' } },
];

test('all persistent-resource POST routes execute their backend handlers with isolated SQL stubs', async () => {
  for (const current of creationCases) {
    state.sequence = 0;
    state.products = [];
    state.duplicateRecipe = false;
    state.duplicateStaffEmail = false;
    state.saleStatus = ['sale line'].includes(current.name) ? 'draft' : 'confirmed';
    const response = await request(current.path, current.body, current.auth === null ? null : token());
    assert.equal(response.status, 201, `${current.name}: ${JSON.stringify(response.body)}`);
    const createdId = current.id ? current.id(response.body) : response.body?.data?.id;
    assert.ok(createdId, `${current.name} response should identify or count the created resource`);

    if (current.name === 'product') {
      const products = await request('/products?restaurantId=' + ids.restaurant, undefined, token(), 'GET');
      assert.equal(products.status, 200);
      assert.equal(products.body.data[0].name, 'Soup');
      assert.equal(products.body.data[0].price, 12.35);
    }
    if (current.name === 'expense rule') assert.equal(response.body.data.active, false);
    if (current.name === 'staff') {
      assert.equal(response.body.data.position, current.body.position);
      assert.equal(response.body.data.address, current.body.address);
      assert.equal(response.body.data.phone, current.body.phone);
      assert.equal(response.body.data.start_date, current.body.start_date);
      assert.equal(response.body.data.end_date, null);
      assert.equal(response.body.data.status, 'active');
    }
  }
});

test('staff update rejects blank names before model SQL and allows omitted names', async () => {
  state.queries.length = 0;
  const invalid = await request(`/staff/${ids.staff}`, { name: ' \t ' }, token(), 'PUT');
  assert.equal(invalid.status, 400);
  assert.ok(state.queries.some((sql) => sql.startsWith('select 1 from staff')));
  assert.equal(state.queries.some((sql) => sql.startsWith('update staff set')), false);

  state.queries.length = 0;
  const partial = await request(`/staff/${ids.staff}`, { position: 'Head chef' }, token(), 'PUT');
  assert.equal(partial.status, 200);
  const update = state.queries.find((sql) => sql.startsWith('update staff set'));
  assert.ok(update);
  assert.match(update, /position = \$2/);
  assert.doesNotMatch(update, /name =/);
});

test('creation routes reject missing authentication and insufficient product permissions', async () => {
  const protectedRoutes = creationCases.filter((item) => item.auth !== null);
  for (const current of protectedRoutes) {
    const response = await request(current.path, current.body, null);
    assert.equal(response.status, 401, current.name);
  }

  const cashier = await request('/products', { name: 'Restricted', price: 1 }, token('cashier'));
  assert.equal(cashier.status, 403);

  const managerCreatingOwner = await request(
    '/staff',
    { name: 'Owner', email: 'owner2@test.invalid', password: 'secret12', role: 'owner' },
    token('manager'),
  );
  assert.equal(managerCreatingOwner.status, 403);

  const managerCreatingInactive = await request(
    '/staff',
    {
      name: 'Inactive cashier',
      email: 'inactive@test.invalid',
      password: 'secret12',
      role: 'cashier',
      status: 'inactive',
    },
    token('manager'),
  );
  assert.equal(managerCreatingInactive.status, 403);
});

test('creation validation rejects empty payloads, zero recipe quantities, and invalid references', async () => {
  for (const current of creationCases) {
    const response = await request(current.path, {});
    assert.equal(response.status, 400, `${current.name}: ${JSON.stringify(response.body)}`);
  }

  for (const path of ['/recipes', `/recipes/${ids.recipe}/usage`]) {
    const response = await request(path, {
      ...(path === '/recipes' ? { product_id: ids.product } : {}),
      ingredient_id: ids.ingredient,
      quantity: 0,
    });
    assert.equal(response.status, 400, path);
  }

  const invalidProductRecipe = await request('/products', {
    name: 'Zero recipe',
    price: 1,
    recipe: [{ ingredient_id: ids.ingredient, quantity: 0 }],
  });
  assert.equal(invalidProductRecipe.status, 400);

  const invalidFileSize = await request('/files', {
    name: 'large.bin',
    mime: 'application/octet-stream',
    size: 2_147_483_648,
    path: 'uploads/large.bin',
  });
  assert.equal(invalidFileSize.status, 400);

  const invalidRecipeReference = await request('/recipes', {
    product_id: ids.product,
    ingredient_id: ids.foreign,
    quantity: 1,
  });
  assert.equal(invalidRecipeReference.status, 404);

  const invalidPurchaseOrderState = await request('/purchase-orders', {
    supplier_id: ids.supplier,
    ingredient_id: ids.ingredient,
    qty: 1,
    price: 1,
    date: today,
    status: 'received',
  });
  assert.equal(invalidPurchaseOrderState.status, 400);

  const archivedExpense = await request('/expenses', {
    category: 'rent',
    amount: 10,
    date: today,
    archived: true,
  });
  assert.equal(archivedExpense.status, 400);
});

test('duplicate recipe constraints return a conflict response', async () => {
  state.duplicateRecipe = true;
  const response = await request('/recipes', {
    product_id: ids.product,
    ingredient_id: ids.ingredient,
    quantity: 1,
  }, token('owner', ['products']));
  assert.equal(response.status, 409);
  assert.equal(response.body.error, 'A record with the same unique value already exists');
  state.duplicateRecipe = false;
});

test('expense-rule creation honors an explicitly inactive state', async () => {
  const response = await request('/expense-rules', {
    amount: 10,
    title: 'Inactive rule',
    category: 'rent',
    frequency: 'monthly',
    next_run: today,
    mode: 'review',
    active: false,
  }, token('owner', ['expenses']));
  assert.equal(response.status, 201);
  assert.equal(response.body.data.active, false);
});

test('a pending purchase-order status follows the submission and approval workflow', async () => {
  const response = await request('/purchase-orders', {
    supplier_id: ids.supplier,
    ingredient_id: ids.ingredient,
    qty: 1,
    price: 1,
    date: today,
    status: 'pending',
  }, token('owner', ['purchases']));
  assert.equal(response.status, 201);
  assert.equal(response.body.data.status, 'pending');
});

test('running an expense rule is an action POST that creates an expense', async () => {
  const response = await request(`/expense-rules/${ids.rule}/run`, {}, token('owner', ['expenses']));
  assert.equal(response.status, 201);
  assert.ok(response.body.data.id);
});

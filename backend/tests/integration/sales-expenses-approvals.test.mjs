import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createIntegrationHarness } from './harness.mjs';

let harness;
let owner;
let otherOwner;
let cashier;
let ingredientId;
let productId;

before(async () => {
  harness = await createIntegrationHarness();
  owner = await harness.registerOwner('sales');
  otherOwner = await harness.registerOwner('other-sales');
  const staff = await harness.api('/staff', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      name: 'Integration Cashier',
      email: `sales-cashier-${Date.now()}@integration.test`,
      password: 'Cashier-password-2',
      role: 'cashier',
      access: ['cashier', 'sales'],
    },
  });
  assert.equal(staff.status, 201, staff.error);
  cashier = await harness.login(staff.data.email, 'Cashier-password-2');

  const ingredient = await harness.api('/ingredients', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      name: 'POS ingredient',
      code: 'POS-IT',
      unit: 'kg',
      tolerance: 0.5,
    },
  });
  assert.equal(ingredient.status, 201, ingredient.error);
  ingredientId = ingredient.data.id;

  const opening = await harness.api('/stock-moves', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      ingredient_id: ingredientId,
      type: 'opening',
      qty: 10,
      price: 2,
      date: '2026-12-01',
    },
  });
  assert.equal(opening.status, 201, opening.error);

  const product = await harness.api('/products', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      name: 'POS meal',
      code: 'POS-MEAL',
      category: 'food',
      price: 10,
      recipe: [{ ingredient_id: ingredientId, quantity: 0.5 }],
    },
  });
  assert.equal(product.status, 201, product.error);
  productId = product.data.id;
});

after(async () => {
  await harness?.close();
});

test('confirmed sale snapshots product and recipe, consumes stock, and rolls back on shortage', async () => {
  const unauthenticated = await harness.api('/sales', {
    method: 'POST',
    body: {
      status: 'confirmed',
      date: '2026-12-01',
      lines: [{ product_id: productId, qty: 2 }],
    },
  });
  assert.equal(unauthenticated.status, 401);

  const sale = await harness.api('/sales', {
    method: 'POST',
    token: cashier.accessToken,
    body: {
      status: 'confirmed',
      date: '2026-12-01',
      lines: [{ product_id: productId, qty: 2 }],
    },
  });
  assert.equal(sale.status, 201, sale.error);
  assert.equal(sale.data.status, 'confirmed');
  assert.equal(Number(sale.data.total), 20);
  assert.equal(Number(sale.data.cost_total), 2);

  const persistedSale = await harness.query(
    `SELECT status, total, paid, cost_total
     FROM sales WHERE id = $1 AND restaurant_id = $2`,
    [sale.data.id, owner.restaurantId],
  );
  assert.equal(persistedSale.rows[0].status, 'confirmed');
  assert.equal(Number(persistedSale.rows[0].total), 20);
  assert.equal(Number(persistedSale.rows[0].paid), 0);
  assert.equal(Number(persistedSale.rows[0].cost_total), 2);

  const lines = await harness.api(`/sales/${sale.data.id}/lines`, {
    token: cashier.accessToken,
  });
  assert.equal(lines.status, 200, lines.error);
  assert.equal(lines.data.length, 1);
  assert.equal(lines.data[0].product_id, productId);
  assert.equal(Number(lines.data[0].unit_price), 10);
  assert.equal(Number(lines.data[0].line_total), 20);
  assert.equal(lines.data[0].recipe_snapshot.length, 1);
  assert.equal(Number(lines.data[0].recipe_snapshot[0].quantity), 1);

  const crossTenantRead = await harness.api(`/sales/${sale.data.id}`, {
    token: otherOwner.accessToken,
  });
  assert.equal(crossTenantRead.status, 404);
  const crossTenantUpdate = await harness.api(`/sales/${sale.data.id}`, {
    method: 'PUT',
    token: otherOwner.accessToken,
    body: { status: 'confirmed' },
  });
  assert.equal(crossTenantUpdate.status, 404);
  const crossTenantLines = await harness.api(`/sales/${sale.data.id}/lines`, {
    token: otherOwner.accessToken,
  });
  assert.equal(crossTenantLines.status, 404);
  const crossTenantPayment = await harness.api('/payments', {
    method: 'POST',
    token: otherOwner.accessToken,
    body: {
      sale_id: sale.data.id,
      cash: 20,
      card: 0,
      date: '2026-12-01',
    },
  });
  assert.equal(crossTenantPayment.status, 404);
  const crossTenantPayments = await harness.query(
    'SELECT count(*)::int AS count FROM payments WHERE sale_id = $1',
    [sale.data.id],
  );
  assert.equal(crossTenantPayments.rows[0].count, 0);

  const stockAfterSale = await harness.query(
    'SELECT qty FROM ingredients WHERE id = $1',
    [ingredientId],
  );
  assert.equal(Number(stockAfterSale.rows[0].qty), 9);

  const consumption = await harness.query(
    `SELECT qty FROM stock_moves
     WHERE restaurant_id = $1 AND ref_id = $2 AND type = 'sale'`,
    [owner.restaurantId, sale.data.id],
  );
  assert.equal(consumption.rowCount, 1);
  assert.equal(Number(consumption.rows[0].qty), -1);

  const productWithoutStock = await harness.api('/products', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      name: 'Impossible stock meal',
      price: 4,
      recipe: [{ ingredient_id: ingredientId, quantity: 100 }],
    },
  });
  assert.equal(productWithoutStock.status, 201, productWithoutStock.error);
  const beforeFailedSale = await harness.query(
    `SELECT (SELECT count(*) FROM sales WHERE restaurant_id = $1)::int AS sales,
            (SELECT count(*) FROM sale_lines sl JOIN sales s ON s.id = sl.sale_id
             WHERE s.restaurant_id = $1)::int AS lines,
            (SELECT count(*) FROM audit_events
             WHERE restaurant_id = $1 AND action = 'sale.created')::int AS audits`,
    [owner.restaurantId],
  );
  const failedSale = await harness.api('/sales', {
    method: 'POST',
    token: cashier.accessToken,
    body: {
      status: 'confirmed',
      date: '2026-12-01',
      lines: [{ product_id: productWithoutStock.data.id, qty: 1 }],
    },
  });
  assert.equal(failedSale.status, 409);
  const afterFailedSale = await harness.query(
    `SELECT (SELECT count(*) FROM sales WHERE restaurant_id = $1)::int AS sales,
            (SELECT count(*) FROM sale_lines sl JOIN sales s ON s.id = sl.sale_id
             WHERE s.restaurant_id = $1)::int AS lines,
            (SELECT count(*) FROM audit_events
             WHERE restaurant_id = $1 AND action = 'sale.created')::int AS audits`,
    [owner.restaurantId],
  );
  assert.deepEqual(afterFailedSale.rows[0], beforeFailedSale.rows[0]);
  const stockAfterFailure = await harness.query(
    'SELECT qty FROM ingredients WHERE id = $1',
    [ingredientId],
  );
  assert.equal(Number(stockAfterFailure.rows[0].qty), 9);
});

test('approved discounts, payments, settlement, and expense CRUD remain consistent', async () => {
  const sale = await harness.api('/sales', {
    method: 'POST',
    token: cashier.accessToken,
    body: {
      status: 'confirmed',
      date: '2026-12-01',
      lines: [{ product_id: productId, qty: 1 }],
    },
  });
  assert.equal(sale.status, 201, sale.error);
  const line = await harness.query('SELECT id FROM sale_lines WHERE sale_id = $1', [sale.data.id]);
  const lineId = line.rows[0].id;

  const correction = await harness.api('/requests', {
    method: 'POST',
    token: cashier.accessToken,
    body: {
      kind: 'discount',
      ref: sale.data.id,
      impact: 5,
      details: { line: lineId, qty: 1, reason: 'integration test discount' },
      date: '2026-12-01',
    },
  });
  assert.equal(correction.status, 201, correction.error);
  assert.equal(correction.data.status, 'pending');

  const approved = await harness.api(`/requests/${correction.data.id}/status`, {
    method: 'PATCH',
    token: owner.accessToken,
    body: { status: 'approved' },
  });
  assert.equal(approved.status, 200, approved.error);
  const adjustment = await harness.api('/adjustments', {
    method: 'POST',
    token: cashier.accessToken,
    body: { request_id: correction.data.id, outcome: 'consumed' },
  });
  assert.equal(adjustment.status, 201, adjustment.error);
  assert.equal(adjustment.data.kind, 'discount');

  const adjustedSale = await harness.query(
    'SELECT total, paid, discount_total, settled_at FROM sales WHERE id = $1',
    [sale.data.id],
  );
  assert.equal(Number(adjustedSale.rows[0].total), 5);
  assert.equal(Number(adjustedSale.rows[0].paid), 0);
  assert.equal(Number(adjustedSale.rows[0].discount_total), 5);
  assert.equal(adjustedSale.rows[0].settled_at, null);

  const appliedRequest = await harness.query(
    'SELECT status FROM requests WHERE id = $1',
    [correction.data.id],
  );
  assert.equal(appliedRequest.rows[0].status, 'applied');

  const duplicateDecision = await harness.api(`/requests/${correction.data.id}/status`, {
    method: 'PATCH',
    token: owner.accessToken,
    body: { status: 'approved' },
  });
  assert.equal(duplicateDecision.status, 409);

  const payment = await harness.api('/payments', {
    method: 'POST',
    token: cashier.accessToken,
    body: {
      sale_id: sale.data.id,
      cash: 3,
      card: 0,
      date: '2026-12-01',
    },
  });
  assert.equal(payment.status, 201, payment.error);

  const partialSale = await harness.query(
    'SELECT paid, settled_at FROM sales WHERE id = $1',
    [sale.data.id],
  );
  assert.equal(Number(partialSale.rows[0].paid), 3);
  assert.equal(partialSale.rows[0].settled_at, null);

  const finalPayment = await harness.api('/payments', {
    method: 'POST',
    token: cashier.accessToken,
    body: {
      sale_id: sale.data.id,
      cash: 0,
      card: 2,
      date: '2026-12-01',
    },
  });
  assert.equal(finalPayment.status, 201, finalPayment.error);

  const settledSale = await harness.query(
    'SELECT total, paid, settled_at::text AS settled_at FROM sales WHERE id = $1',
    [sale.data.id],
  );
  const paymentTotals = await harness.query(
    `SELECT sum(cash) AS cash, sum(card) AS card, sum(cash + card) AS paid
     FROM payments WHERE sale_id = $1`,
    [sale.data.id],
  );
  assert.equal(Number(settledSale.rows[0].total), 5);
  assert.equal(Number(settledSale.rows[0].paid), 5);
  assert.equal(settledSale.rows[0].settled_at, '2026-12-01');
  assert.equal(Number(paymentTotals.rows[0].cash), 3);
  assert.equal(Number(paymentTotals.rows[0].card), 2);
  assert.equal(Number(paymentTotals.rows[0].paid), Number(settledSale.rows[0].paid));

  const paymentCountBeforeOverpay = await harness.query(
    'SELECT count(*)::int AS count FROM payments WHERE sale_id = $1',
    [sale.data.id],
  );
  const overpayment = await harness.api('/payments', {
    method: 'POST',
    token: cashier.accessToken,
    body: {
      sale_id: sale.data.id,
      cash: 0.01,
      card: 0,
      date: '2026-12-01',
    },
  });
  assert.equal(overpayment.status, 409);
  const paymentCountAfterOverpay = await harness.query(
    'SELECT count(*)::int AS count FROM payments WHERE sale_id = $1',
    [sale.data.id],
  );
  assert.equal(paymentCountAfterOverpay.rows[0].count, paymentCountBeforeOverpay.rows[0].count);

  const forbiddenExpense = await harness.api('/expenses', {
    method: 'POST',
    token: cashier.accessToken,
    body: {
      category: 'rent',
      amount: 100,
      date: '2026-12-01',
    },
  });
  assert.equal(forbiddenExpense.status, 403);

  const expense = await harness.api('/expenses', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      category: 'rent',
      amount: 100.5,
      date: '2026-12-01',
      title: 'Integration rent',
      status: 'unpaid',
      due_date: '2026-12-31',
    },
  });
  assert.equal(expense.status, 201, expense.error);

  const updatedExpense = await harness.api(`/expenses/${expense.data.id}`, {
    method: 'PUT',
    token: owner.accessToken,
    body: { amount: 125, status: 'paid', paid_date: '2026-12-02' },
  });
  assert.equal(updatedExpense.status, 200, updatedExpense.error);
  assert.equal(Number(updatedExpense.data.amount), 125);

  const persistedExpense = await harness.query(
    'SELECT amount, status, paid_date::text AS paid_date FROM expenses WHERE id = $1',
    [expense.data.id],
  );
  assert.equal(Number(persistedExpense.rows[0].amount), 125);
  assert.equal(persistedExpense.rows[0].status, 'paid');
  assert.equal(persistedExpense.rows[0].paid_date, '2026-12-02');

  const archived = await harness.api(`/expenses/${expense.data.id}`, {
    method: 'DELETE',
    token: owner.accessToken,
  });
  assert.equal(archived.status, 200, archived.error);
  const archivedRow = await harness.query('SELECT archived FROM expenses WHERE id = $1', [expense.data.id]);
  assert.equal(archivedRow.rows[0].archived, true);
});

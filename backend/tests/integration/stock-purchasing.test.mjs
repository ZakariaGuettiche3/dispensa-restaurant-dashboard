import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createIntegrationHarness } from './harness.mjs';

let harness;
let owner;
let ingredientId;
let supplierId;

before(async () => {
  harness = await createIntegrationHarness();
  owner = await harness.registerOwner('stock');

  const ingredient = await harness.api('/ingredients', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      name: 'Stock test ingredient',
      code: 'STOCK-IT',
      unit: 'kg',
      tolerance: 0.5,
    },
  });
  assert.equal(ingredient.status, 201, ingredient.error);
  ingredientId = ingredient.data.id;

  const supplier = await harness.api('/suppliers', {
    method: 'POST',
    token: owner.accessToken,
    body: { name: 'Stock test supplier' },
  });
  assert.equal(supplier.status, 201, supplier.error);
  supplierId = supplier.data.id;
});

after(async () => {
  await harness?.close();
});

test('opening, receiving, and approved stock counts persist correct inventory state', async () => {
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

  const openingState = await harness.query(
    'SELECT qty, avg_cost FROM ingredients WHERE id = $1',
    [ingredientId],
  );
  assert.equal(Number(openingState.rows[0].qty), 10);
  assert.equal(Number(openingState.rows[0].avg_cost), 2);

  const duplicateOpening = await harness.api('/stock-moves', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      ingredient_id: ingredientId,
      type: 'opening',
      qty: 1,
      price: 2,
      date: '2026-12-01',
    },
  });
  assert.equal(duplicateOpening.status, 409);

  const purchase = await harness.api('/purchase-orders', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      supplier_id: supplierId,
      ingredient_id: ingredientId,
      qty: 6,
      price: 3,
      date: '2026-12-01',
      submit: true,
    },
  });
  assert.equal(purchase.status, 201, purchase.error);
  assert.equal(purchase.data.status, 'pending');

  const pendingRequest = await harness.query(
    `SELECT id, status FROM requests WHERE restaurant_id = $1 AND ref = $2 AND kind = 'purchase'`,
    [owner.restaurantId, purchase.data.id],
  );
  assert.equal(pendingRequest.rowCount, 1);
  assert.equal(pendingRequest.rows[0].status, 'pending');

  const prematureReceipt = await harness.api('/receipts', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      order_id: purchase.data.id,
      qty: 1,
      price: 3,
      ref: 'premature-receipt',
      date: '2026-12-01',
    },
  });
  assert.equal(prematureReceipt.status, 409);
  const beforeApprovalState = await harness.query(
    `SELECT i.qty, po.received, po.status,
            (SELECT count(*)::int FROM receipts WHERE order_id = po.id) AS receipts
     FROM ingredients i CROSS JOIN purchase_orders po
     WHERE i.id = $1 AND po.id = $2`,
    [ingredientId, purchase.data.id],
  );
  assert.equal(Number(beforeApprovalState.rows[0].qty), 10);
  assert.equal(Number(beforeApprovalState.rows[0].received), 0);
  assert.equal(beforeApprovalState.rows[0].status, 'pending');
  assert.equal(beforeApprovalState.rows[0].receipts, 0);

  const approval = await harness.api(`/requests/${pendingRequest.rows[0].id}/status`, {
    method: 'PATCH',
    token: owner.accessToken,
    body: { status: 'approved' },
  });
  assert.equal(approval.status, 200, approval.error);
  assert.equal(approval.data.status, 'approved');

  const approvedOrder = await harness.query(
    'SELECT status FROM purchase_orders WHERE id = $1',
    [purchase.data.id],
  );
  assert.equal(approvedOrder.rows[0].status, 'approved');

  const firstReceipt = await harness.api('/receipts', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      order_id: purchase.data.id,
      supplier_id: supplierId,
      ingredient_id: ingredientId,
      qty: 4,
      price: 3,
      ref: 'stock-receipt-1',
      date: '2026-12-01',
    },
  });
  assert.equal(firstReceipt.status, 201, firstReceipt.error);

  const afterPartial = await harness.query(
    `SELECT i.qty, i.avg_cost, po.received, po.status
     FROM ingredients i CROSS JOIN purchase_orders po
     WHERE i.id = $1 AND po.id = $2`,
    [ingredientId, purchase.data.id],
  );
  assert.equal(Number(afterPartial.rows[0].qty), 14);
  assert.equal(Number(afterPartial.rows[0].avg_cost), 2.29);
  assert.equal(Number(afterPartial.rows[0].received), 4);
  assert.equal(afterPartial.rows[0].status, 'partial');

  const finalReceipt = await harness.api('/receipts', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      order_id: purchase.data.id,
      qty: 2,
      price: 3,
      ref: 'stock-receipt-2',
      date: '2026-12-01',
    },
  });
  assert.equal(finalReceipt.status, 201, finalReceipt.error);

  const afterReceiving = await harness.query(
    `SELECT i.qty, i.avg_cost, po.received, po.status
     FROM ingredients i CROSS JOIN purchase_orders po
     WHERE i.id = $1 AND po.id = $2`,
    [ingredientId, purchase.data.id],
  );
  assert.equal(Number(afterReceiving.rows[0].qty), 16);
  assert.equal(Number(afterReceiving.rows[0].avg_cost), 2.38);
  assert.equal(Number(afterReceiving.rows[0].received), 6);
  assert.equal(afterReceiving.rows[0].status, 'received');

  const deliveryLedger = await harness.query(
    `SELECT COALESCE(SUM(qty), 0) AS quantity, count(*)::int AS count
     FROM stock_moves WHERE ingredient_id = $1 AND type = 'delivery'`,
    [ingredientId],
  );
  assert.equal(Number(deliveryLedger.rows[0].quantity), 6);
  assert.equal(deliveryLedger.rows[0].count, 2);

  const receiptCountBeforeFailure = await harness.query(
    'SELECT count(*)::int AS count FROM receipts WHERE order_id = $1',
    [purchase.data.id],
  );
  const excessiveReceipt = await harness.api('/receipts', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      order_id: purchase.data.id,
      qty: 1,
      price: 3,
      ref: 'over-receipt',
      date: '2026-12-01',
    },
  });
  assert.equal(excessiveReceipt.status, 409);

  const receiptCountAfterFailure = await harness.query(
    'SELECT count(*)::int AS count FROM receipts WHERE order_id = $1',
    [purchase.data.id],
  );
  assert.equal(receiptCountAfterFailure.rows[0].count, receiptCountBeforeFailure.rows[0].count);

  const count = await harness.api('/stock-moves', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      ingredient_id: ingredientId,
      type: 'count',
      actual: 14,
      expected: 16,
      date: '2026-12-01',
    },
  });
  assert.equal(count.status, 201, count.error);
  assert.equal(count.data.pendingApproval, true);

  const beforeApproval = await harness.query(
    `SELECT i.qty, count(sm.id)::int AS count
     FROM ingredients i LEFT JOIN stock_moves sm ON sm.ingredient_id = i.id AND sm.type = 'count'
     WHERE i.id = $1 GROUP BY i.id`,
    [ingredientId],
  );
  assert.equal(Number(beforeApproval.rows[0].qty), 16);
  assert.equal(beforeApproval.rows[0].count, 0);

  const countApproval = await harness.api(`/requests/${count.data.request.id}/status`, {
    method: 'PATCH',
    token: owner.accessToken,
    body: { status: 'approved' },
  });
  assert.equal(countApproval.status, 200, countApproval.error);

  const afterApproval = await harness.query(
    `SELECT i.qty, r.status, sm.qty AS movement
     FROM ingredients i
     JOIN requests r ON r.id = $2
     JOIN stock_moves sm ON sm.ref_id = r.id AND sm.type = 'count'
     WHERE i.id = $1`,
    [ingredientId, count.data.request.id],
  );
  assert.equal(Number(afterApproval.rows[0].qty), 14);
  assert.equal(afterApproval.rows[0].status, 'approved');
  assert.equal(Number(afterApproval.rows[0].movement), -2);

  const movesBeforeWasteFailure = await harness.query(
    'SELECT count(*)::int AS count FROM stock_moves WHERE ingredient_id = $1',
    [ingredientId],
  );
  const excessiveWaste = await harness.api('/stock-moves', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      ingredient_id: ingredientId,
      type: 'waste',
      qty: 100,
      date: '2026-12-01',
    },
  });
  assert.equal(excessiveWaste.status, 409);
  const afterWasteFailure = await harness.query(
    'SELECT qty FROM ingredients WHERE id = $1',
    [ingredientId],
  );
  const movesAfterWasteFailure = await harness.query(
    'SELECT count(*)::int AS count FROM stock_moves WHERE ingredient_id = $1',
    [ingredientId],
  );
  assert.equal(Number(afterWasteFailure.rows[0].qty), 14);
  assert.equal(movesAfterWasteFailure.rows[0].count, movesBeforeWasteFailure.rows[0].count);
});

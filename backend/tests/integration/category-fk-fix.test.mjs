import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createIntegrationHarness } from './harness.mjs';

let harness;

before(async () => {
  harness = await createIntegrationHarness();
});

after(async () => {
  await harness?.close();
});

test('category FK fix: constraint definition and delete behavior', async () => {
  // 1. Check constraint definition uses column-specific SET NULL
  let result = await harness.query(`
    SELECT pg_get_constraintdef(oid) as definition
    FROM pg_constraint
    WHERE conname = 'products_category_id_fkey'
  `);
  assert.equal(result.rows.length, 1);
  const def = result.rows[0].definition;
  assert.match(def, /ON DELETE SET NULL \(category_id\)/);
  assert.doesNotMatch(def, /ON DELETE SET NULL\s*$/);

  // 2. Test deleting category sets only category_id to NULL, restaurant_id unchanged
  const register = await harness.api('/auth/register', {
    method: 'POST',
    body: {
      restaurant_name: 'FK Test Restaurant',
      name: 'Test Owner',
      email: 'fk-test@test.invalid',
      password: 'secret12',
    },
  });
  assert.equal(register.status, 201);
  const token = register.data.accessToken;
  const restaurantId = register.data.staff.restaurant_id;

  const catRes = await harness.api('/categories', {
    method: 'POST',
    token,
    body: { name: 'Test Cat', display_name: 'Test Category' },
  });
  assert.equal(catRes.status, 201);
  const categoryId = catRes.data.id;

  const prodRes = await harness.api('/products', {
    method: 'POST',
    token,
    body: {
      name: 'Test Product',
      category_id: categoryId,
      price: 10,
    },
  });
  assert.equal(prodRes.status, 201);
  const productId = prodRes.data.id;

  const before = await harness.query(
    'SELECT category_id, restaurant_id FROM products WHERE id = $1',
    [productId]
  );
  assert.equal(before.rows[0].category_id, categoryId);
  assert.equal(before.rows[0].restaurant_id, restaurantId);

  // Delete the category directly via SQL to test FK behavior
  await harness.query(
    'DELETE FROM categories WHERE id = $1',
    [categoryId]
  );

  const after = await harness.query(
    'SELECT category_id, restaurant_id FROM products WHERE id = $1',
    [productId]
  );
  assert.equal(after.rows[0].category_id, null, 'category_id should be NULL after category delete');
  assert.equal(after.rows[0].restaurant_id, restaurantId, 'restaurant_id must not change');

  // 3. Test cannot reference another restaurant category
  const regA = await harness.api('/auth/register', {
    method: 'POST',
    body: {
      restaurant_name: 'Restaurant A',
      name: 'Owner A',
      email: 'owner-a@test.invalid',
      password: 'secret12',
    },
  });
  assert.equal(regA.status, 201);
  const tokenA = regA.data.accessToken;

  const catA = await harness.api('/categories', {
    method: 'POST',
    token: tokenA,
    body: { name: 'Cat A', display_name: 'Category A' },
  });
  assert.equal(catA.status, 201);
  const catAId = catA.data.id;

  const regB = await harness.api('/auth/register', {
    method: 'POST',
    body: {
      restaurant_name: 'Restaurant B',
      name: 'Owner B',
      email: 'owner-b@test.invalid',
      password: 'secret12',
    },
  });
  assert.equal(regB.status, 201);
  const tokenB = regB.data.accessToken;

  const prodFail = await harness.api('/products', {
    method: 'POST',
    token: tokenB,
    body: {
      name: 'Cross-ref Product',
      category_id: catAId,
      price: 10,
    },
  });
  // Should fail because category doesn't belong to restaurant B
  assert.equal(prodFail.status, 400);
});
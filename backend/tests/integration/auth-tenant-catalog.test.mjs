import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, test } from 'node:test';
import { createIntegrationHarness } from './harness.mjs';

let harness;
let owner;
let otherOwner;

before(async () => {
  harness = await createIntegrationHarness();
  owner = await harness.registerOwner('primary');
  otherOwner = await harness.registerOwner('other');
});

after(async () => {
  await harness?.close();
});

test('authentication rejects missing credentials and rotates only hashed refresh tokens', async () => {
  const missing = await harness.api('/auth/me');
  assert.equal(missing.status, 401);

  const badLogin = await harness.api('/auth/login', {
    method: 'POST',
    body: { email: owner.email, password: 'wrong-password' },
  });
  assert.equal(badLogin.status, 401);

  const login = await harness.login(owner.email, owner.password);
  assert.equal(login.staff.id, owner.staff.id);
  assert.equal('password_hash' in login.staff, false);

  const me = await harness.api('/auth/me', { token: login.accessToken });
  assert.equal(me.status, 200);
  assert.equal(me.data.staff.id, owner.staff.id);
  assert.equal('password_hash' in me.data.staff, false);
  const restaurants = await harness.api('/restaurants', { token: login.accessToken });
  assert.equal(restaurants.status, 200);
  assert.equal(restaurants.data.length, 1);
  assert.equal(restaurants.data[0].id, owner.restaurantId);

  const oldRefreshToken = login.refreshToken;
  const refresh = await harness.api('/auth/refresh', {
    method: 'POST',
    cookie: oldRefreshToken,
  });
  assert.equal(refresh.status, 200, refresh.error);
  const newRefreshToken = refresh.headers.get('set-cookie')?.match(/refresh_token=([^;]+)/)?.[1];
  assert.ok(newRefreshToken);
  assert.notEqual(newRefreshToken, oldRefreshToken);

  const rows = await harness.query(
    `SELECT token_hash, revoked_at
     FROM refresh_tokens WHERE staff_id = $1 ORDER BY created_at`,
    [owner.staff.id],
  );
  assert.equal(rows.rowCount, 3);
  assert.equal(
    rows.rows.some((row) => row.token_hash === createHash('sha256').update(oldRefreshToken).digest('hex') && row.revoked_at),
    true,
  );
  assert.equal(rows.rows.every((row) => row.token_hash !== oldRefreshToken), true);

  const replay = await harness.api('/auth/refresh', {
    method: 'POST',
    cookie: oldRefreshToken,
  });
  assert.equal(replay.status, 401);
});

test('catalog and recipes persist while cross-tenant reads and writes are denied', async () => {
  const noToken = await harness.api('/ingredients');
  assert.equal(noToken.status, 401);

  const ingredient = await harness.api('/ingredients', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      name: 'Integration flour',
      code: 'FLOUR-IT',
      category: 'dry',
      unit: 'kg',
      min_qty: 2.75,
      tolerance: 0.5,
    },
  });
  assert.equal(ingredient.status, 201, ingredient.error);
  const ingredientId = ingredient.data.id;
  assert.equal(Number(ingredient.data.min_qty), 2.75);
  const persistedIngredient = await harness.query(
    'SELECT min_qty FROM ingredients WHERE id = $1 AND restaurant_id = $2',
    [ingredientId, owner.restaurantId],
  );
  assert.equal(Number(persistedIngredient.rows[0].min_qty), 2.75);
  const readIngredient = await harness.api(`/ingredients/${ingredientId}`, {
    token: owner.accessToken,
  });
  assert.equal(readIngredient.status, 200, readIngredient.error);
  assert.equal(Number(readIngredient.data.min_qty), 2.75);

  const updatedIngredient = await harness.api(`/ingredients/${ingredientId}`, {
    method: 'PUT',
    token: owner.accessToken,
    body: { name: 'Updated flour' },
  });
  assert.equal(updatedIngredient.status, 200, updatedIngredient.error);
  assert.equal(updatedIngredient.data.name, 'Updated flour');

  const secondIngredient = await harness.api('/ingredients', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      name: 'Integration salt',
      code: 'SALT-IT',
      unit: 'kg',
      tolerance: 0.5,
    },
  });
  assert.equal(secondIngredient.status, 201, secondIngredient.error);

  const product = await harness.api('/products', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      name: 'Integration pasta',
      code: 'PASTA-IT',
      category: 'food',
      price: 12.5,
      edit_price: 12.5,
      recipe: [{ ingredient_id: ingredientId, quantity: 0.25 }],
    },
  });
  assert.equal(product.status, 201, product.error);
  const productId = product.data.id;

  const productRow = await harness.query(
    'SELECT name, price FROM products WHERE id = $1 AND restaurant_id = $2',
    [productId, owner.restaurantId],
  );
  assert.equal(productRow.rows[0].name, 'Integration pasta');
  assert.equal(Number(productRow.rows[0].price), 12.5);

  const recipes = await harness.api(`/recipes?productId=${productId}`, {
    token: owner.accessToken,
  });
  assert.equal(recipes.status, 200, recipes.error);
  assert.equal(recipes.data.length, 1);
  assert.equal(Number(recipes.data[0].quantity), 0.25);

  const addedRecipe = await harness.api('/recipes', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      product_id: productId,
      ingredient_id: secondIngredient.data.id,
      quantity: 0.05,
    },
  });
  assert.equal(addedRecipe.status, 201, addedRecipe.error);

  const updatedProduct = await harness.api(`/products/${productId}`, {
    method: 'PUT',
    token: owner.accessToken,
    body: {
      price: 13,
      recipe: [{ ingredient_id: ingredientId, quantity: 0.3 }],
    },
  });
  assert.equal(updatedProduct.status, 200, updatedProduct.error);

  const recipeRows = await harness.query(
    'SELECT ingredient_id, quantity FROM recipes WHERE product_id = $1 ORDER BY ingredient_id',
    [productId],
  );
  assert.equal(recipeRows.rowCount, 1);
  assert.equal(recipeRows.rows[0].ingredient_id, ingredientId);
  assert.equal(Number(recipeRows.rows[0].quantity), 0.3);

  const crossTenantList = await harness.api(`/products?restaurantId=${owner.restaurantId}`, {
    token: otherOwner.accessToken,
  });
  assert.equal(crossTenantList.status, 403);

  const crossTenantRead = await harness.api(`/products/${productId}`, {
    token: otherOwner.accessToken,
  });
  assert.equal(crossTenantRead.status, 404);

  const crossTenantUpdate = await harness.api(`/products/${productId}`, {
    method: 'PUT',
    token: otherOwner.accessToken,
    body: { price: 1 },
  });
  assert.equal(crossTenantUpdate.status, 404);

  const foreignRecipe = await harness.api('/recipes', {
    method: 'POST',
    token: otherOwner.accessToken,
    body: {
      product_id: productId,
      ingredient_id: ingredientId,
      quantity: 1,
    },
  });
  assert.equal(foreignRecipe.status, 404);
  const afterForeignWrite = await harness.query(
    'SELECT count(*)::int AS count FROM recipes WHERE product_id = $1',
    [productId],
  );
  assert.equal(afterForeignWrite.rows[0].count, 1);

  const deletedProduct = await harness.api(`/products/${productId}`, {
    method: 'DELETE',
    token: owner.accessToken,
  });
  assert.equal(deletedProduct.status, 200, deletedProduct.error);
  const inactiveProduct = await harness.query(
    'SELECT active FROM products WHERE id = $1',
    [productId],
  );
  assert.equal(inactiveProduct.rows[0].active, 0);

  const inactiveIngredient = await harness.api('/ingredients', {
    method: 'POST',
    token: owner.accessToken,
    body: { name: 'Unused item', code: 'UNUSED-IT', unit: 'pc' },
  });
  assert.equal(inactiveIngredient.status, 201, inactiveIngredient.error);
  const deletedIngredient = await harness.api(`/ingredients/${inactiveIngredient.data.id}`, {
    method: 'DELETE',
    token: owner.accessToken,
  });
  assert.equal(deletedIngredient.status, 200, deletedIngredient.error);
  const inactiveRow = await harness.query(
    'SELECT active FROM ingredients WHERE id = $1',
    [inactiveIngredient.data.id],
  );
  assert.equal(inactiveRow.rows[0].active, 0);
});

test('staff role and area permissions are enforced by the API', async () => {
  const manager = await harness.api('/staff', {
    method: 'POST',
    token: owner.accessToken,
    body: {
      name: 'Restricted Manager',
      email: `manager-${Date.now()}@integration.test`,
      password: 'Manager-password-1',
      role: 'manager',
      access: ['ingredients', 'staff'], // has ingredients and staff access but NOT products
    },
  });
  assert.equal(manager.status, 201, manager.error);

  const managerLogin = await harness.login(manager.data.email, 'Manager-password-1');
  const blockedRead = await harness.api(`/products?restaurantId=${owner.restaurantId}`, {
    token: managerLogin.accessToken,
  });
  assert.equal(blockedRead.status, 403);

  const elevatedCreate = await harness.api('/staff', {
    method: 'POST',
    token: managerLogin.accessToken,
    body: {
      name: 'Attempted Owner',
      email: `attempted-owner-${Date.now()}@integration.test`,
      password: 'Manager-password-2',
      role: 'owner',
    },
  });
  assert.equal(elevatedCreate.status, 403);

  const cashier = await harness.api('/staff', {
    method: 'POST',
    token: managerLogin.accessToken,
    body: {
      name: 'Manager-created Cashier',
      email: `cashier-${Date.now()}@integration.test`,
      password: 'Cashier-password-1',
      role: 'cashier',
    },
  });
  assert.equal(cashier.status, 201, cashier.error);

  const cashierLogin = await harness.login(cashier.data.email, 'Cashier-password-1');
  const forbiddenMutation = await harness.api('/products', {
    method: 'POST',
    token: cashierLogin.accessToken,
    body: { name: 'Forbidden', price: 5 },
  });
  assert.equal(forbiddenMutation.status, 403);
});

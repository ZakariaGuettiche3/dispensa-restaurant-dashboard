const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const { apiFixture } = require('./apiFixture.cjs');
test('React workspace renders synthetic data and supports role preview, themes and localization', async () => {
  const { sampleRestaurant } = await import('../src/data/seedRestaurant.js');
  const { Dispensa } = await import('../src/domain/index.js');
  const restaurant = sampleRestaurant('2026-11-20', Dispensa);
  const actor = restaurant.staff[0];
  const dom = new JSDOM(fs.readFileSync('dist/index.html', 'utf8'), {
    url: 'http://localhost/',
    runScripts: 'outside-only',
  });
  const w = dom.window,
    d = w.document;
  w.scrollTo = () => {};
  w.matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  });
  w.structuredClone = structuredClone;
  const fixture = apiFixture(restaurant, actor);
  w.fetch = fixture;
  try {
    w.eval(fs.readFileSync('dist/app.js', 'utf8'));
    for (let attempt = 0; attempt < 200 && !d.querySelector('.app'); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    assert.ok(d.querySelector('.app'), 'authenticated workspace loads from the API');
    const click = async (action) => {
      const el = d.querySelector('[data-ui="' + action + '"]');
      assert.ok(el, action);
      el.click();
      await new Promise((r) => setTimeout(r, 30));
    };
    const waitFor = async (condition, message) => {
      for (let attempt = 0; attempt < 200 && !condition(); attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      assert.ok(condition(), message);
    };
    const navigate = async (route) => {
      w.history.replaceState(null, '', '/dashboard/' + route);
      w.dispatchEvent(new w.PopStateEvent('popstate'));
      await new Promise((r) => setTimeout(r, 30));
    };
    assert.match(d.querySelector('main').textContent, /Payment mix/);
    const links = [...d.querySelectorAll('.side nav button[data-ui]')].map((el) => el.dataset.ui);
    for (const route of links) {
      await click(route);
      assert.ok(d.querySelector('main h1')?.textContent, route);
    }
    await navigate('staff');
    const cashier = [...d.querySelectorAll('tr')].find((el) => el.textContent.includes('Giulia'));
    await click(cashier.querySelector('[data-ui^="preview:"]').dataset.ui);
    assert.match(d.querySelector('.previewbar').textContent, /Giulia/);
    assert.match(d.querySelector('main h1').textContent, /Cashier/);
    await click('exitpreview');
    assert.match(d.querySelector('main h1').textContent, /Staff/);
    await click('go:products');
    assert.ok(d.querySelector('main img[src^="data:image/jpeg"]'));
    await click('go:settings');
    await click('theme:lagoon');
    assert.equal(d.documentElement.dataset.theme, 'lagoon');
    await click('language');
    await waitFor(
      () => fixture.requests.some((request) => request.method === 'PUT' && request.path === '/staff/me/preferences'),
      'language preference request is sent'
    );
    await waitFor(() => d.documentElement.lang === 'it', 'language preference is applied');
    assert.equal(d.documentElement.lang, 'it');
  } finally {
    w.close();
  }
});

test('adding a final product opens its form with database-shaped ingredient data', async () => {
  const { sampleRestaurant } = await import('../src/data/seedRestaurant.js');
  const { Dispensa } = await import('../src/domain/index.js');
  const restaurant = sampleRestaurant('2026-11-20', Dispensa);
  restaurant.products = [];
  restaurant.recipe = [];
  const actor = restaurant.staff.find((staff) => staff.role === 'owner');
  const dom = new JSDOM(fs.readFileSync('dist/index.html', 'utf8'), {
    url: 'http://localhost/',
    runScripts: 'outside-only',
  });
  const w = dom.window,
    d = w.document;
  w.scrollTo = () => {};
  w.matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  });
  w.structuredClone = structuredClone;
  const fixture = apiFixture(restaurant, actor);
  w.fetch = async (path, options = {}) => {
    const response = await fixture(path, options);
    const url = new URL(path, 'http://localhost');
    if (url.pathname !== '/api/ingredients' || (options.method && options.method !== 'GET')) return response;
    const result = await response.json();
    return {
      ...response,
      json: async () => ({
        ...result,
        data: result.data.map(({ avg, ...ingredient }) => ingredient),
      }),
    };
  };
  try {
    w.eval(fs.readFileSync('dist/app.js', 'utf8'));
    for (let attempt = 0; attempt < 200 && !d.querySelector('.app'); attempt++)
      await new Promise((resolve) => setTimeout(resolve, 5));
    assert.ok(d.querySelector('.app'), 'authenticated workspace loads from the API');

    w.history.replaceState(null, '', '/dashboard/products');
    w.dispatchEvent(new w.PopStateEvent('popstate'));
    await new Promise((resolve) => setTimeout(resolve, 30));
    d.querySelector('[data-ui="new:product"]').click();
    await new Promise((resolve) => setTimeout(resolve, 30));

    assert.ok(d.querySelector('form[data-form="productSave"]'), 'the new-product form opens');
    assert.ok(!d.querySelector('.toast')?.classList.contains('show'), 'no error toast appears');
    assert.equal(
      fixture.requests.some((request) => request.method === 'POST' && request.path === '/products'),
      false,
      'opening the form does not submit a product',
    );
  } finally {
    w.close();
  }
});

test('adding a final product posts its recipe and renders the refreshed API record', async () => {
  const { sampleRestaurant } = await import('../src/data/seedRestaurant.js');
  const { Dispensa } = await import('../src/domain/index.js');
  const restaurant = sampleRestaurant('2026-11-20', Dispensa);
  const actor = restaurant.staff.find((staff) => staff.role === 'owner');
  const dom = new JSDOM(fs.readFileSync('dist/index.html', 'utf8'), {
    url: 'http://localhost/',
    runScripts: 'outside-only',
  });
  const w = dom.window,
    d = w.document;
  w.scrollTo = () => {};
  w.matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  });
  w.structuredClone = structuredClone;
  const fixture = apiFixture(restaurant, actor);
  w.fetch = fixture;
  try {
    w.eval(fs.readFileSync('dist/app.js', 'utf8'));
    for (let attempt = 0; attempt < 200 && !d.querySelector('.app'); attempt++)
      await new Promise((resolve) => setTimeout(resolve, 5));
    assert.ok(d.querySelector('.app'), 'authenticated workspace loads from the API');

    const click = async (action) => {
      const element = d.querySelector(`[data-ui="${action}"]`);
      assert.ok(element, action);
      element.click();
      await new Promise((resolve) => setTimeout(resolve, 30));
    };
    const waitFor = async (condition, message) => {
      for (let attempt = 0; attempt < 200 && !condition(); attempt++)
        await new Promise((resolve) => setTimeout(resolve, 10));
      assert.ok(condition(), message);
    };

    w.history.replaceState(null, '', '/dashboard/products');
    w.dispatchEvent(new w.PopStateEvent('popstate'));
    await new Promise((resolve) => setTimeout(resolve, 30));
    await click('new:product');
    const form = d.querySelector('form[data-form="productSave"]');
    assert.ok(form, 'the new-product form opens');

    form.querySelector('[name="name"]').value = 'Integration Soup';
    form.querySelector('[name="code"]').value = 'INT-SOUP';
    const price = form.querySelector('[name="price"]');
    price.value = '8.50';
    price.dispatchEvent(new w.Event('input', { bubbles: true }));
    await click('recipeAdd');
    const formAfterRecipe = d.querySelector('form[data-form="productSave"]');
    assert.equal(formAfterRecipe.querySelector('[name="name"]').value, 'Integration Soup');
    assert.equal(formAfterRecipe.querySelector('[name="code"]').value, 'INT-SOUP');
    assert.equal(formAfterRecipe.querySelector('[name="price"]').value, '8.50');
    const quantity = formAfterRecipe.querySelector('[name="qty0"]');
    quantity.value = '0.25';
    quantity.dispatchEvent(new w.Event('input', { bubbles: true }));
    formAfterRecipe.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));

    await waitFor(
      () => fixture.requests.some((request) => request.method === 'POST' && request.path === '/products'),
      'product creation is submitted to the API',
    );
    const post = fixture.requests.find((request) => request.method === 'POST' && request.path === '/products');
    assert.equal(post.body.name, 'Integration Soup');
    assert.equal(post.body.price, 8.5);
    assert.equal(post.body.recipe[0].quantity, 0.25);
    await waitFor(
      () => d.querySelector('main')?.textContent.includes('Integration Soup'),
      'the saved product appears after the workspace reload',
    );
    assert.ok(
      fixture.requests.some((request) => request.method === 'GET' && request.path === '/products'),
      'the workspace reloads the product list from the API',
    );
  } finally {
    w.close();
  }
});

test('adding staff submits an initial password and displays the refreshed profile', async () => {
  const { sampleRestaurant } = await import('../src/data/seedRestaurant.js');
  const { Dispensa } = await import('../src/domain/index.js');
  const restaurant = sampleRestaurant('2026-11-20', Dispensa);
  const actor = restaurant.staff.find((staff) => staff.role === 'owner');
  const dom = new JSDOM(fs.readFileSync('dist/index.html', 'utf8'), {
    url: 'http://localhost/',
    runScripts: 'outside-only',
  });
  const w = dom.window,
    d = w.document;
  w.scrollTo = () => {};
  w.matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  });
  w.structuredClone = structuredClone;
  const fixture = apiFixture(restaurant, actor);
  w.fetch = fixture;
  try {
    w.eval(fs.readFileSync('dist/app.js', 'utf8'));
    for (let attempt = 0; attempt < 200 && !d.querySelector('.app'); attempt++)
      await new Promise((resolve) => setTimeout(resolve, 5));
    assert.ok(d.querySelector('.app'), 'authenticated workspace loads from the API');
    const click = async (action) => {
      const element = d.querySelector(`[data-ui="${action}"]`);
      assert.ok(element, action);
      element.click();
      await new Promise((resolve) => setTimeout(resolve, 30));
    };
    const waitFor = async (condition, message) => {
      for (let attempt = 0; attempt < 200 && !condition(); attempt++)
        await new Promise((resolve) => setTimeout(resolve, 10));
      assert.ok(condition(), message);
    };

    w.history.replaceState(null, '', '/dashboard/staff');
    w.dispatchEvent(new w.PopStateEvent('popstate'));
    await new Promise((resolve) => setTimeout(resolve, 30));
    await click('new:person');
    const form = d.querySelector('form[data-form="staffSave"]');
    assert.ok(form, 'the new-staff form opens');
    assert.equal(form.querySelector('[name="password"]').type, 'password');
    assert.equal(form.querySelector('[name="password"]').required, true);
    assert.equal(form.querySelector('[name="start"]').required, true);

    form.querySelector('[name="name"]').value = 'Test Server';
    form.querySelector('[name="email"]').value = 'server@example.test';
    form.querySelector('[name="password"]').value = 'valid-pass-123';
    form.querySelector('[name="position"]').value = 'Head chef';
    form.querySelector('[name="address"]').value = '1 Test Street';
    form.querySelector('[name="phone"]').value = '+390001234';
    form.querySelector('[name="start"]').value = '2025-01-15';
    form.querySelector('[name="end"]').value = '2025-12-31';
    form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    await waitFor(
      () => fixture.requests.some((request) => request.method === 'POST' && request.path === '/staff'),
      'staff creation is submitted to the API',
    );
    const post = fixture.requests.find((request) => request.method === 'POST' && request.path === '/staff');
    assert.equal(post.body.name, 'Test Server');
    assert.equal(post.body.email, 'server@example.test');
    assert.equal(post.body.password, 'valid-pass-123');
    assert.equal(post.body.position, 'Head chef');
    assert.equal(post.body.address, '1 Test Street');
    assert.equal(post.body.phone, '+390001234');
    assert.equal(post.body.start_date, '2025-01-15');
    assert.equal(post.body.end_date, '2025-12-31');
    assert.equal(post.body.status, 'active');
    await waitFor(
      () =>
        d.querySelector('main')?.textContent.includes('Test Server') &&
        d.querySelector('main')?.textContent.includes('Head chef'),
      'the created staff record appears after workspace reload',
    );
    await click('open:person:70000000-0000-4000-8000-000000000002');
    await waitFor(
      () => d.querySelector('form[data-form="staffSave"]')?.querySelector('[name="address"]')?.value === '1 Test Street',
      'the refreshed profile contains the submitted address',
    );
    assert.equal(d.querySelector('[name="phone"]').value, '+390001234');
    assert.equal(d.querySelector('[name="start"]').value, '2025-01-15');
    assert.equal(d.querySelector('[name="end"]').value, '2025-12-31');
  } finally {
    w.close();
  }
});

test('editing staff with a null start date keeps it blank and saves without inventing a date', async () => {
  const { sampleRestaurant } = await import('../src/data/seedRestaurant.js');
  const { Dispensa } = await import('../src/domain/index.js');
  const restaurant = sampleRestaurant('2026-11-20', Dispensa);
  const actor = restaurant.staff.find((staff) => staff.role === 'owner');
  const existing = restaurant.staff.find((staff) => staff.role === 'cashier');
  assert.ok(existing);
  existing.start = null;
  existing.start_date = null;
  const dom = new JSDOM(fs.readFileSync('dist/index.html', 'utf8'), {
    url: 'http://localhost/',
    runScripts: 'outside-only',
  });
  const w = dom.window,
    d = w.document;
  w.scrollTo = () => {};
  w.matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  });
  w.structuredClone = structuredClone;
  const fixture = apiFixture(restaurant, actor);
  w.fetch = fixture;
  try {
    w.eval(fs.readFileSync('dist/app.js', 'utf8'));
    for (let attempt = 0; attempt < 200 && !d.querySelector('.app'); attempt++)
      await new Promise((resolve) => setTimeout(resolve, 5));
    assert.ok(d.querySelector('.app'), 'authenticated workspace loads from the API');
    const waitFor = async (condition, message) => {
      for (let attempt = 0; attempt < 200 && !condition(); attempt++)
        await new Promise((resolve) => setTimeout(resolve, 10));
      assert.ok(condition(), message);
    };

    w.history.replaceState(null, '', '/dashboard/staff');
    w.dispatchEvent(new w.PopStateEvent('popstate'));
    await new Promise((resolve) => setTimeout(resolve, 30));
    const open = d.querySelector(`[data-ui="open:person:${existing.id}"]`);
    assert.ok(open, 'existing staff member appears in the directory');
    open.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
    const form = d.querySelector('form[data-form="staffSave"]');
    assert.ok(form, 'the existing staff form opens');
    const start = form.querySelector('[name="start"]');
    assert.equal(start.value, '');
    assert.equal(start.required, false);

    form.querySelector('[name="name"]').value = 'Giulia Serra Updated';
    form.querySelector('button[type="submit"]').click();
    await waitFor(
      () => fixture.requests.some((request) => request.method === 'PUT' && request.path === `/staff/${existing.id}`),
      'staff update is submitted to the API',
    );
    const update = fixture.requests.find(
      (request) => request.method === 'PUT' && request.path === `/staff/${existing.id}`,
    );
    assert.equal(update.body.start_date, '');
    await waitFor(
      () => d.querySelector('main')?.textContent.includes('Giulia Serra Updated'),
      'updated staff record appears after workspace reload',
    );

    const updated = d.querySelector(`[data-ui="open:person:${existing.id}"]`);
    assert.ok(updated, 'updated staff member remains available to edit');
    updated.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(d.querySelector('[name="start"]').value, '');
    assert.equal(d.querySelector('[name="start"]').required, false);
  } finally {
    w.close();
  }
});

test('API-backed expense and receipt forms disclose unsupported attachment and note fields', async () => {
  const { sampleRestaurant } = await import('../src/data/seedRestaurant.js');
  const { Dispensa } = await import('../src/domain/index.js');
  const restaurant = sampleRestaurant('2026-11-20', Dispensa);
  const actor = restaurant.staff.find((staff) => staff.role === 'owner');
  assert.ok(restaurant.orders.some((order) => ['approved', 'partial'].includes(order.status)));
  const dom = new JSDOM(fs.readFileSync('dist/index.html', 'utf8'), {
    url: 'http://localhost/',
    runScripts: 'outside-only',
  });
  const w = dom.window,
    d = w.document;
  w.scrollTo = () => {};
  w.matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  });
  w.structuredClone = structuredClone;
  const fixture = apiFixture(restaurant, actor);
  w.fetch = fixture;
  try {
    w.eval(fs.readFileSync('dist/app.js', 'utf8'));
    for (let attempt = 0; attempt < 200 && !d.querySelector('.app'); attempt++)
      await new Promise((resolve) => setTimeout(resolve, 5));
    assert.ok(d.querySelector('.app'), 'authenticated workspace loads from the API');
    const navigate = async (path) => {
      w.history.replaceState(null, '', path);
      w.dispatchEvent(new w.PopStateEvent('popstate'));
      await new Promise((resolve) => setTimeout(resolve, 40));
    };

    await navigate('/dashboard/expenses');
    const addExpense = d.querySelector('[data-ui="new:expense"]');
    assert.ok(addExpense, 'new expense action is available');
    addExpense.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.ok(d.querySelector('form[data-form="expenseSave"]'), 'expense form opens');
    assert.equal(d.querySelector('[name="attachment"]'), null);
    assert.match(d.querySelector('main').textContent, /Invoice uploads are not supported/);

    await navigate('/dashboard/receive');
    assert.ok(d.querySelector('form[data-form="receive"]'), 'receipt form opens for an approved order');
    assert.equal(d.querySelector('[name="reason"]'), null);
    assert.match(d.querySelector('main').textContent, /Price-difference notes cannot be saved/);
    assert.equal(
      fixture.requests.some(
        (request) =>
          request.method === 'POST' &&
          request.path === '/expenses' &&
          (request.body?.file || request.body?.file_id),
      ),
      false,
      'unsupported attachments are never presented as saved',
    );
    assert.equal(
      fixture.requests.some(
        (request) =>
          request.method === 'POST' &&
          request.path === '/receipts' &&
          Object.hasOwn(request.body || {}, 'reason'),
      ),
      false,
      'unsupported receipt notes are never sent as if they were persisted',
    );
  } finally {
    w.close();
  }
});

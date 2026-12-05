const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

const html = fs.readFileSync('dist/index.html', 'utf8');
const bundle = fs.readFileSync('dist/app.js', 'utf8');

test('kiosk route pairs without employee auth and confirms orders only after the API succeeds', async () => {
  const dom = new JSDOM(html, {
    url: 'http://localhost/kiosk',
    runScripts: 'outside-only',
  });
  const { window: w } = dom;
  const requests = [];
  let paired = false;
  let resolveOrder;

  w.scrollTo = () => {};
  w.matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  });
  Object.defineProperty(w.crypto, 'randomUUID', {
    value: () => '10000000-0000-4000-8000-000000000001',
  });
  w.fetch = async (path, options = {}) => {
    requests.push({ path, options });
    const json = (data, status = 200) => ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => data,
    });
    if (path === '/api/kiosk/pair') {
      paired = true;
      return json({ success: true, data: {} }, 201);
    }
    if (path === '/api/kiosk/device/config') {
      if (!paired) return json({ error: 'Pair this device' }, 401);
      return json({
        success: true,
        data: {
          restaurant: { id: 'restaurant-1', name: 'Test Restaurant' },
          device: { id: 'device-1', name: 'Front counter' },
          settings: {
            enabled: true,
            idle_timeout_seconds: 900,
            welcome_message: '',
            pickup_instructions: 'Pay at the counter.',
          },
        },
      });
    }
    if (path === '/api/kiosk/device/menu') {
      return json({
        success: true,
        data: {
          enabled: true,
          categories: [{ category_key: 'lunch', display_name: 'Lunch', visible: true }],
          products: [{
            id: 'product-1',
            name: 'Garden plate',
            code: 'not-in-demo',
            category: 'lunch',
            price: 12.5,
            description: 'A seasonal plate',
            available: true,
            modifier_groups: [],
          }],
        },
      });
    }
    if (path === '/api/kiosk/device/orders') {
      return new Promise((resolve) => {
        resolveOrder = () => resolve(json({
          success: true,
          data: { id: 'sale-1', kiosk_order_code: 'A1B2C3', total: 12.5 },
        }, 201));
      });
    }
    throw new Error(`Unexpected request: ${path}`);
  };

  const waitFor = async (condition, message) => {
    for (let attempt = 0; attempt < 200 && !condition(); attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.ok(condition(), message);
  };

  try {
    w.eval(bundle);
    await waitFor(() => w.document.querySelector('.kiosk-pair-panel'), 'pairing screen renders');
    assert.equal(w.document.querySelector('.site-nav'), null, 'customer kiosk has no dashboard/public navigation');
    assert.equal(requests.some((request) => request.path.startsWith('/api/auth/')), false);

    const setInput = (selector, value) => {
      const input = w.document.querySelector(selector);
      assert.ok(input, selector);
      Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new w.Event('input', { bubbles: true }));
      input.dispatchEvent(new w.Event('change', { bubbles: true }));
    };
    setInput('input[placeholder="Front counter tablet"]', 'Front counter');
    setInput('input[placeholder="Enter your 20-character code"]', 'abcdef0123456789abcd');
    w.document.querySelector('.kiosk-pair-panel form').dispatchEvent(
      new w.Event('submit', { bubbles: true, cancelable: true })
    );
    await waitFor(() => w.document.querySelector('.kiosk-welcome'), 'paired kiosk welcome screen renders');

    w.document.querySelector('.kiosk-button.primary.large').click();
    await waitFor(() => w.document.querySelector('.kiosk-product-card'), 'menu products render');
    w.document.querySelector('.kiosk-product-card').click();
    await waitFor(() => w.document.querySelector('.kiosk-product-modal'), 'product details open');
    [...w.document.querySelectorAll('.kiosk-product-modal .kiosk-button.primary')].at(-1).click();
    w.document.querySelector('.kiosk-cart-button').click();
    await waitFor(() => w.document.querySelector('.kiosk-cart-screen'), 'cart renders');
    w.document.querySelector('.kiosk-checkout .kiosk-button').click();
    await waitFor(() => resolveOrder, 'checkout request is sent');
    assert.equal(w.document.querySelector('.kiosk-confirmation'), null, 'confirmation waits for the server response');

    const orderRequest = requests.find((request) => request.path === '/api/kiosk/device/orders');
    assert.equal(orderRequest.options.credentials, 'include');
    assert.equal(orderRequest.options.headers.Authorization, undefined, 'device requests never attach employee tokens');
    assert.equal(orderRequest.options.headers['Idempotency-Key'], '10000000-0000-4000-8000-000000000001');
    assert.deepEqual(JSON.parse(orderRequest.options.body), {
      lines: [{ product_id: 'product-1', quantity: 1, modifier_ids: [] }],
    });

    resolveOrder();
    await waitFor(() => w.document.querySelector('.kiosk-confirmation'), 'confirmation renders after successful response');
    assert.match(w.document.querySelector('.kiosk-order-code').textContent, /A1B2C3/);
  } finally {
    w.close();
  }
});

const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const CART_STORAGE_KEY = 'dispensa_kiosk_cart';
const CART_MAX_AGE_MS = 30 * 60 * 1000;

function getCartStorageKey(deviceId) {
  return `${CART_STORAGE_KEY}_${deviceId}`;
}

function loadCartFromStorage(deviceId) {
  if (!deviceId) return null;
  try {
    const stored = sessionStorage.getItem(getCartStorageKey(deviceId));
    if (!stored) return null;
    const parsed = JSON.parse(stored);
    if (!parsed || !Array.isArray(parsed.lines) || typeof parsed.timestamp !== 'number') {
      return null;
    }
    if (Date.now() - parsed.timestamp > CART_MAX_AGE_MS) {
      sessionStorage.removeItem(getCartStorageKey(deviceId));
      return null;
    }
    return parsed.lines;
  } catch {
    return null;
  }
}

function saveCartToStorage(deviceId, lines) {
  if (!deviceId) return;
  try {
    const payload = { lines, timestamp: Date.now() };
    sessionStorage.setItem(getCartStorageKey(deviceId), JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

function clearCartStorage(deviceId) {
  if (!deviceId) return;
  try {
    sessionStorage.removeItem(getCartStorageKey(deviceId));
  } catch {
    // Ignore
  }
}

describe('kiosk cart persistence', () => {
  const deviceId = 'test-device-123';
  const sampleCart = [
    { id: 'line-1', product_id: 'prod-1', name: 'Test Product', quantity: 2, modifier_ids: [], modifier_names: [], unit_price: 10.5 },
    { id: 'line-2', product_id: 'prod-2', name: 'Another Product', quantity: 1, modifier_ids: ['mod-1'], modifier_names: ['Extra cheese'], unit_price: 15.0 },
  ];

  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  test('saveCartToStorage and loadCartFromStorage round-trip', () => {
    saveCartToStorage(deviceId, sampleCart);
    const loaded = loadCartFromStorage(deviceId);
    assert.deepEqual(loaded, sampleCart);
  });

  test('loadCartFromStorage returns null for non-existent device', () => {
    const loaded = loadCartFromStorage('non-existent-device');
    assert.equal(loaded, null);
  });

  test('loadCartFromStorage returns null for malformed JSON', () => {
    sessionStorage.setItem(getCartStorageKey(deviceId), 'not valid json');
    const loaded = loadCartFromStorage(deviceId);
    assert.equal(loaded, null);
  });

  test('loadCartFromStorage returns null for missing lines array', () => {
    sessionStorage.setItem(getCartStorageKey(deviceId), JSON.stringify({ timestamp: Date.now() }));
    const loaded = loadCartFromStorage(deviceId);
    assert.equal(loaded, null);
  });

  test('loadCartFromStorage returns null for missing timestamp', () => {
    sessionStorage.setItem(getCartStorageKey(deviceId), JSON.stringify({ lines: sampleCart }));
    const loaded = loadCartFromStorage(deviceId);
    assert.equal(loaded, null);
  });

  test('loadCartFromStorage returns null and clears expired cart', () => {
    const oldPayload = { lines: sampleCart, timestamp: Date.now() - CART_MAX_AGE_MS - 1000 };
    sessionStorage.setItem(getCartStorageKey(deviceId), JSON.stringify(oldPayload));
    const loaded = loadCartFromStorage(deviceId);
    assert.equal(loaded, null);
    assert.equal(sessionStorage.getItem(getCartStorageKey(deviceId)), null);
  });

  test('loadCartFromStorage returns cart within max age', () => {
    const recentPayload = { lines: sampleCart, timestamp: Date.now() - 1000 };
    sessionStorage.setItem(getCartStorageKey(deviceId), JSON.stringify(recentPayload));
    const loaded = loadCartFromStorage(deviceId);
    assert.deepEqual(loaded, sampleCart);
  });

  test('clearCartStorage removes stored cart', () => {
    saveCartToStorage(deviceId, sampleCart);
    assert.ok(sessionStorage.getItem(getCartStorageKey(deviceId)));
    clearCartStorage(deviceId);
    assert.equal(sessionStorage.getItem(getCartStorageKey(deviceId)), null);
  });

  test('clearCartStorage handles non-existent key gracefully', () => {
    clearCartStorage('non-existent');
    assert.equal(sessionStorage.getItem(getCartStorageKey('non-existent')), null);
  });

  test('saveCartToStorage handles null deviceId gracefully', () => {
    saveCartToStorage(null, sampleCart);
    assert.equal(sessionStorage.length, 0);
  });

  test('loadCartFromStorage handles null deviceId gracefully', () => {
    const loaded = loadCartFromStorage(null);
    assert.equal(loaded, null);
  });

  test('clearCartStorage handles null deviceId gracefully', () => {
    clearCartStorage(null);
    assert.equal(sessionStorage.length, 0);
  });

  test('cart data is scoped to device ID', () => {
    const deviceA = 'device-a';
    const deviceB = 'device-b';
    const cartA = [{ id: 'line-a', product_id: 'prod-1', quantity: 1 }];
    const cartB = [{ id: 'line-b', product_id: 'prod-2', quantity: 3 }];

    saveCartToStorage(deviceA, cartA);
    saveCartToStorage(deviceB, cartB);

    assert.deepEqual(loadCartFromStorage(deviceA), cartA);
    assert.deepEqual(loadCartFromStorage(deviceB), cartB);
  });

  test('saveCartToStorage overwrites existing cart for same device', () => {
    const oldCart = [{ id: 'old', product_id: 'prod-1', quantity: 1 }];
    const newCart = [{ id: 'new', product_id: 'prod-2', quantity: 5 }];

    saveCartToStorage(deviceId, oldCart);
    saveCartToStorage(deviceId, newCart);

    const loaded = loadCartFromStorage(deviceId);
    assert.deepEqual(loaded, newCart);
  });
});
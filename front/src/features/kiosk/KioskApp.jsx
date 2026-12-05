import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { kioskApi } from '../../api/kiosk.js';
import { MENU_PHOTOS } from '../../assets/menuImages.js';

const money = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' });
const formatMoney = (value) => money.format(Number(value) || 0);

const CART_STORAGE_KEY = 'dispensa_kiosk_cart';
const CART_MAX_AGE_MS = 30 * 60 * 1000;

function ProductImage({ product, large = false }) {
  const code = product?.code?.toLowerCase();
  const staticSrc = code ? `/menu/${code}.jpg` : null;
  const bundledSrc = MENU_PHOTOS[product?.code];
  const [src, setSrc] = useState(staticSrc || bundledSrc);
  const [showPlaceholder, setShowPlaceholder] = useState(!src);

  const handleError = useCallback(() => {
    if (src === staticSrc && bundledSrc) {
      setSrc(bundledSrc);
    } else if (src === staticSrc && !bundledSrc) {
      setShowPlaceholder(true);
    } else if (src === bundledSrc) {
      setShowPlaceholder(true);
    }
  }, [src, staticSrc, bundledSrc]);

  if (showPlaceholder) {
    return (
      <div className={large ? 'kiosk-product-image kiosk-image-placeholder large' : 'kiosk-product-image kiosk-image-placeholder'}>
        <span aria-hidden="true">✦</span>
      </div>
    );
  }
  return (
    <img
      className={large ? 'kiosk-product-image large' : 'kiosk-product-image'}
      src={src}
      alt=""
      onError={handleError}
    />
  );
}

function getProductPrice(product, selectedIds = []) {
  const selected = new Set(selectedIds);
  const delta = (product.modifier_groups || []).flatMap((group) => group.options || [])
    .filter((option) => selected.has(option.id))
    .reduce((sum, option) => sum + Number(option.price_delta || 0), 0);
  return Math.max(0, Number(product.price) + delta);
}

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
    // Ignore storage errors (quota exceeded, private mode, etc.)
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

function getSelectedCount(selectedIds, group) {
  return selectedIds.filter((id) => group.options.some((option) => option.id === id)).length;
}

function isOptionSelected(selectedIds, optionId) {
  return selectedIds.includes(optionId);
}

function validateSelections(selectedIds, modifierGroups) {
  return modifierGroups.every((group) => {
    const count = getSelectedCount(selectedIds, group);
    return count >= group.min_select && count <= group.max_select;
  });
}

function getGroupValidation(selectedIds, group) {
  const count = getSelectedCount(selectedIds, group);
  if (count < group.min_select) return `Choose at least ${group.min_select}`;
  if (count > group.max_select) return `Choose at most ${group.max_select}`;
  return null;
}

function toggleOption(selectedIds, group, option) {
  const isSelected = isOptionSelected(selectedIds, option.id);
  if (isSelected) {
    return selectedIds.filter((id) => id !== option.id);
  }
  const selectedInGroup = getSelectedCount(selectedIds, group);
  if (selectedInGroup >= group.max_select) return selectedIds;
  return [...selectedIds, option.id];
}

function validateCartLine(line, menuProducts) {
  const product = menuProducts.find((p) => p.id === line.product_id);
  if (!product) return false;
  if (!product.available) return false;
  if (!validateSelections(line.modifier_ids || [], product.modifier_groups || [])) return false;
  return true;
}

export default function KioskApp() {
  const [deviceData, setDeviceData] = useState(null);
  const [menu, setMenu] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unpaired, setUnpaired] = useState(false);
  const [pairing, setPairing] = useState(false);
  const [pairForm, setPairForm] = useState({ code: '', name: '' });
  const [screen, setScreen] = useState('welcome');
  const [category, setCategory] = useState('all');
  const [activeProduct, setActiveProduct] = useState(null);
  const [selectedOptions, setSelectedOptions] = useState([]);
  const [productQuantity, setProductQuantity] = useState(1);
  const [cart, setCart] = useState([]);
  const [busy, setBusy] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const idempotencyKey = useRef(null);
  const cartRestored = useRef(false);

  const loadDevice = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const configResponse = await kioskApi.get('/device/config');
      setDeviceData(configResponse.data);
      setUnpaired(false);
      const menuResponse = await kioskApi.get('/device/menu');
      setMenu(menuResponse.data);
      setScreen('welcome');
    } catch (requestError) {
      if (requestError.status === 401 || requestError.status === 403) {
        if (deviceData?.device?.id) {
          clearCartStorage(deviceData.device.id);
        }
        setDeviceData(null);
        setMenu(null);
        setUnpaired(true);
        setError('');
      } else {
        setError(requestError.message || 'The menu could not be loaded.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDevice();
  }, [loadDevice]);

  useEffect(() => {
    if (deviceData?.device?.id && !cartRestored.current) {
      const storedLines = loadCartFromStorage(deviceData.device.id);
      if (storedLines && storedLines.length > 0) {
        const validLines = (menu?.products || []).length > 0
          ? storedLines.filter((line) => validateCartLine(line, menu.products))
          : storedLines;
        setCart(validLines);
      }
      cartRestored.current = true;
    }
  }, [deviceData, menu]);

  useEffect(() => {
    if (deviceData?.device?.id) {
      saveCartToStorage(deviceData.device.id, cart);
    }
  }, [cart, deviceData]);

  const clearCart = useCallback(() => {
    setCart([]);
    idempotencyKey.current = null;
    if (deviceData?.device?.id) {
      clearCartStorage(deviceData.device.id);
    }
  }, [deviceData]);

  useEffect(() => {
    if (!deviceData || !deviceData.settings?.idle_timeout_seconds || busy || pairing) return undefined;
    let timer;
    const resetToWelcome = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        clearCart();
        setActiveProduct(null);
        setConfirmedOrder(null);
        setScreen('welcome');
      }, deviceData.settings.idle_timeout_seconds * 1000);
    };
    const activityEvents = ['pointerdown', 'keydown', 'touchstart'];
    activityEvents.forEach((event) => window.addEventListener(event, resetToWelcome, { passive: true }));
    resetToWelcome();
    return () => {
      clearTimeout(timer);
      activityEvents.forEach((event) => window.removeEventListener(event, resetToWelcome));
    };
  }, [busy, clearCart, deviceData, pairing]);

  const products = menu?.products || [];
  const categories = menu?.categories || [];
  const visibleProducts = useMemo(() => products.filter(
    (product) => category === 'all' || product.category === category
  ), [category, products]);
  const heroProduct = products.find((product) => MENU_PHOTOS[product.code]) || products[0];
  const cartTotal = cart.reduce(
    (sum, line) => sum + line.unit_price * line.quantity,
    0
  );
  const cartItemCount = cart.reduce((sum, line) => sum + line.quantity, 0);

  const startPairing = async (event) => {
    event.preventDefault();
    setPairing(true);
    setError('');
    try {
      await kioskApi.post('/pair', {
        code: pairForm.code.trim().toLowerCase(),
        name: pairForm.name.trim(),
      });
      setPairForm((current) => ({ ...current, code: '' }));
      clearCart();
      cartRestored.current = false;
      await loadDevice();
    } catch (requestError) {
      setError(requestError.message || 'This pairing code could not be used.');
    } finally {
      setPairing(false);
    }
  };

  const openProduct = (product) => {
    if (!product.available) return;
    setActiveProduct(product);
    setSelectedOptions([]);
    setProductQuantity(1);
  };

  const toggleOption = (group, option) => {
    setSelectedOptions((current) => toggleOption(current, group, option));
  };

  const selectionsValid = (product) => validateSelections(selectedOptions, product.modifier_groups || []);

  const addToCart = () => {
    if (!activeProduct || !selectionsValid(activeProduct)) return;
    const selected = new Set(selectedOptions);
    const modifierNames = (activeProduct.modifier_groups || []).flatMap((group) =>
      group.options.filter((option) => selected.has(option.id)).map((option) => option.name)
    );
    setCart((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        product_id: activeProduct.id,
        name: activeProduct.name,
        quantity: productQuantity,
        modifier_ids: selectedOptions,
        modifier_names: modifierNames,
        unit_price: getProductPrice(activeProduct, selectedOptions),
      },
    ]);
    idempotencyKey.current = null;
    setActiveProduct(null);
  };

  const changeCartQuantity = (lineId, delta) => {
    setCart((current) => current
      .map((line) => line.id === lineId
        ? { ...line, quantity: Math.min(1000, line.quantity + delta) }
        : line)
      .filter((line) => line.quantity > 0));
    idempotencyKey.current = null;
  };

  const submitOrder = async () => {
    if (!cart.length || busy) return;
    setBusy(true);
    setError('');
    idempotencyKey.current ||= crypto.randomUUID();
    try {
      const response = await kioskApi.post(
        '/device/orders',
        {
          lines: cart.map((line) => ({
            product_id: line.product_id,
            quantity: line.quantity,
            modifier_ids: line.modifier_ids,
          })),
        },
        { 'Idempotency-Key': idempotencyKey.current }
      );
      setConfirmedOrder(response.data);
      setScreen('confirmation');
      if (deviceData?.device?.id) {
        clearCartStorage(deviceData.device.id);
      }
    } catch (requestError) {
      setError(requestError.message || 'Your order could not be submitted. Please retry.');
      if (requestError.status === 403 || requestError.status === 401) {
        if (deviceData?.device?.id) {
          clearCartStorage(deviceData.device.id);
        }
        setDeviceData(null);
        setMenu(null);
        setUnpaired(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const returnToWelcome = () => {
    clearCart();
    setConfirmedOrder(null);
    setActiveProduct(null);
    setError('');
    setScreen('welcome');
  };

  if (loading) {
    return <main className="kiosk-root kiosk-centered"><p>Preparing your menu…</p></main>;
  }

  if (!deviceData && !unpaired && error) {
    return (
      <main className="kiosk-root kiosk-centered">
        <section className="kiosk-pair-panel">
          <div className="kiosk-brand">Dispensa</div>
          <h1>We could not connect</h1>
          <p className="kiosk-error" role="alert">{error}</p>
          <button className="kiosk-button primary" onClick={loadDevice}>Try again</button>
        </section>
      </main>
    );
  }

  if (!deviceData && unpaired) {
    return (
      <main className="kiosk-root kiosk-centered">
        <section className="kiosk-pair-panel">
          <div className="kiosk-brand">Dispensa</div>
          <p className="kiosk-eyebrow">DEVICE SETUP</p>
          <h1>Connect this ordering screen</h1>
          <p>Ask a restaurant owner for a temporary pairing code, then enter it below.</p>
          <form onSubmit={startPairing}>
            <label>
              Device name
              <input
                autoComplete="off"
                maxLength={120}
                required
                value={pairForm.name}
                onChange={(event) => setPairForm({ ...pairForm, name: event.target.value })}
                placeholder="Front counter tablet"
              />
            </label>
            <label>
              Pairing code
              <input
                autoComplete="one-time-code"
                inputMode="text"
                maxLength={20}
                required
                value={pairForm.code}
                onChange={(event) => setPairForm({ ...pairForm, code: event.target.value.replace(/[^a-f0-9]/gi, '').slice(0, 20) })}
                placeholder="Enter your 20-character code"
              />
            </label>
            {error && <p className="kiosk-error" role="alert">{error}</p>}
            <button className="kiosk-button primary" disabled={pairing} type="submit">
              {pairing ? 'Connecting…' : 'Connect device'}
            </button>
          </form>
        </section>
      </main>
    );
  }

  if (error && !menu) {
    return (
      <main className="kiosk-root kiosk-centered">
        <section className="kiosk-pair-panel">
          <div className="kiosk-brand">Dispensa</div>
          <h1>We could not load the menu</h1>
          <p className="kiosk-error" role="alert">{error}</p>
          <button className="kiosk-button primary" onClick={loadDevice}>Try again</button>
        </section>
      </main>
    );
  }

  if (!menu?.enabled) {
    return (
      <main className="kiosk-root kiosk-centered">
        <section className="kiosk-pair-panel">
          <div className="kiosk-brand">Dispensa</div>
          <h1>Ordering is paused</h1>
          <p>This restaurant is not accepting kiosk orders right now.</p>
          <button className="kiosk-button secondary" onClick={loadDevice}>Check again</button>
        </section>
      </main>
    );
  }

  const restaurantName = deviceData.restaurant?.name || 'Welcome';

  return (
    <main className="kiosk-root">
      <header className="kiosk-header">
        <div className="kiosk-wordmark">Dispensa<span>.</span></div>
        <div className="kiosk-restaurant">{restaurantName}</div>
        {screen !== 'welcome' && screen !== 'confirmation' && (
          <button className="kiosk-cart-button" onClick={() => setScreen('cart')}>
            Your order <span>{cartItemCount}</span>
          </button>
        )}
      </header>

      {screen === 'welcome' && (
        <section className="kiosk-welcome">
          <div className="kiosk-welcome-copy">
            <p className="kiosk-eyebrow">MADE FRESH FOR YOU</p>
            <h1>{deviceData.settings.welcome_message || `Good food, your way.`}</h1>
            <p>Take a moment to explore the menu and make your order just how you like it.</p>
            <button className="kiosk-button primary large" onClick={() => setScreen('menu')}>
              Start order <span aria-hidden="true">→</span>
            </button>
            {deviceData.settings.pickup_instructions && (
              <p className="kiosk-welcome-note">{deviceData.settings.pickup_instructions}</p>
            )}
          </div>
          <div className="kiosk-welcome-art">
            {heroProduct ? <ProductImage product={heroProduct} large /> : <ProductImage large />}
            <div className="kiosk-art-tag"><span>FRESH</span> · MADE WITH CARE</div>
          </div>
        </section>
      )}

      {screen === 'menu' && (
        <section className="kiosk-menu-screen">
          <div className="kiosk-section-heading">
            <div><p className="kiosk-eyebrow">THE MENU</p><h1>Find your favourite</h1></div>
            <button className="kiosk-text-button" onClick={() => setScreen('welcome')}>Back</button>
          </div>
          <nav className="kiosk-categories" aria-label="Menu categories">
            <button className={category === 'all' ? 'active' : ''} onClick={() => setCategory('all')}>All items</button>
            {categories.map((item) => (
              <button
                className={category === item.category_key ? 'active' : ''}
                key={item.category_key}
                onClick={() => setCategory(item.category_key)}
              >
                {item.display_name}
              </button>
            ))}
          </nav>
          {visibleProducts.length ? (
            <div className="kiosk-product-grid">
              {visibleProducts.map((product) => (
                <button
                  className={`kiosk-product-card${product.available ? '' : ' unavailable'}`}
                  disabled={!product.available}
                  key={product.id}
                  onClick={() => openProduct(product)}
                >
                  <ProductImage product={product} />
                  <span className="kiosk-product-copy">
                    <b>{product.name}</b>
                    <span>{product.description || product.category || ''}</span>
                    <strong>{formatMoney(product.price)}</strong>
                    {!product.available && <small>Currently unavailable</small>}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="kiosk-empty"><h2>No items in this category</h2><p>Please choose another category.</p></div>
          )}
        </section>
      )}

      {screen === 'cart' && (
        <section className="kiosk-cart-screen">
          <div className="kiosk-section-heading">
            <div><p className="kiosk-eyebrow">YOUR ORDER</p><h1>Take a look before you go</h1></div>
            <button className="kiosk-text-button" onClick={() => setScreen('menu')}>Back to menu</button>
          </div>
          {cart.length ? (
            <>
              <div className="kiosk-cart-list">
                {cart.map((line) => (
                  <article className="kiosk-cart-line" key={line.id}>
                    <div><h2>{line.name}</h2><p>{line.modifier_names.join(' · ') || 'Original recipe'}</p></div>
                    <div className="kiosk-quantity">
                      <button aria-label={`Remove one ${line.name}`} onClick={() => changeCartQuantity(line.id, -1)}>−</button>
                      <span>{line.quantity}</span>
                      <button aria-label={`Add one ${line.name}`} onClick={() => changeCartQuantity(line.id, 1)}>+</button>
                    </div>
                    <strong>{formatMoney(line.unit_price * line.quantity)}</strong>
                    <button className="kiosk-remove" aria-label={`Remove ${line.name}`} onClick={() => {
                      setCart((current) => current.filter((item) => item.id !== line.id));
                      idempotencyKey.current = null;
                    }}>Remove</button>
                  </article>
                ))}
              </div>
              <div className="kiosk-checkout">
                <div><span>Order total</span><strong>{formatMoney(cartTotal)}</strong></div>
                <p>Pay at the counter when you collect your order.</p>
                {error && <p className="kiosk-error" role="alert">{error}</p>}
                <button className="kiosk-button primary large" disabled={busy} onClick={submitOrder}>
                  {busy ? 'Sending order…' : 'Place order'}
                </button>
              </div>
            </>
          ) : (
            <div className="kiosk-empty"><h2>Your order is empty</h2><p>Add something delicious from the menu.</p>
              <button className="kiosk-button primary" onClick={() => setScreen('menu')}>Browse menu</button>
            </div>
          )}
        </section>
      )}

      {screen === 'confirmation' && confirmedOrder && (
        <section className="kiosk-confirmation">
          <div className="kiosk-confirmation-mark">✓</div>
          <p className="kiosk-eyebrow">ORDER RECEIVED</p>
          <h1>Thank you. We have your order.</h1>
          <p className="kiosk-order-label">Your order number</p>
          <div className="kiosk-order-code">{confirmedOrder.kiosk_order_code}</div>
          <p className="kiosk-order-total">Order total <strong>{formatMoney(confirmedOrder.total)}</strong></p>
          <div className="kiosk-payment-note">
            <strong>Pay at the counter</strong>
            <span>{deviceData.settings.pickup_instructions}</span>
          </div>
          <button className="kiosk-button primary large" onClick={returnToWelcome}>Finish</button>
        </section>
      )}

      {activeProduct && (
        <div className="kiosk-modal-backdrop" role="presentation" onClick={(event) => {
          if (event.target === event.currentTarget) setActiveProduct(null);
        }}>
          <section className="kiosk-product-modal" role="dialog" aria-modal="true" aria-labelledby="kiosk-product-title">
            <button className="kiosk-modal-close" aria-label="Close customization" onClick={() => setActiveProduct(null)}>×</button>
            <ProductImage product={activeProduct} large />
            <div className="kiosk-modal-content">
              <p className="kiosk-eyebrow">{activeProduct.category || 'FROM OUR MENU'}</p>
              <h2 id="kiosk-product-title">{activeProduct.name}</h2>
              <p>{activeProduct.description}</p>
              <div className="kiosk-modifier-groups">
                {(activeProduct.modifier_groups || []).map((group) => {
                  const validationMsg = getGroupValidation(selectedOptions, group);
                  const isRequired = group.min_select > 0;
                  const isSingleSelect = group.max_select === 1;
                  const selectedInGroup = getSelectedCount(selectedOptions, group);
                  const showError = validationMsg && (isRequired || selectedInGroup > 0);

                  return (
                    <fieldset className={`kiosk-modifier-group ${isRequired ? 'required' : ''} ${showError ? 'error' : ''}`} key={group.id}>
                      <legend>
                        <span>{group.name}</span>
                        <small>
                          {isRequired
                            ? `Required · Choose ${group.min_select}${group.max_select > group.min_select ? ` to ${group.max_select}` : ''}`
                            : 'Optional'}
                        </small>
                        {validationMsg && <span className="kiosk-validation-error">{validationMsg}</span>}
                      </legend>
                      <div className="kiosk-options" role={isSingleSelect ? 'radiogroup' : 'group'} aria-label={group.name}>
                        {group.options
                          .filter((option) => option.active)
                          .map((option) => {
                            const checked = isOptionSelected(selectedOptions, option.id);
                            const priceDisplay = Number(option.price_delta) !== 0
                              ? `${Number(option.price_delta) > 0 ? '+' : ''}${formatMoney(option.price_delta)}`
                              : 'Included';
                            return (
                              <label className={`kiosk-option ${isSingleSelect ? 'radio' : 'checkbox'}`} key={option.id}>
                                <input
                                  type={isSingleSelect ? 'radio' : 'checkbox'}
                                  name={`${group.id}-option`}
                                  checked={checked}
                                  onChange={() => setSelectedOptions((current) => toggleOption(current, group, option))}
                                  disabled={!checked && selectedInGroup >= group.max_select}
                                />
                                <span className="kiosk-option-name">{option.name}</span>
                                <span className="kiosk-option-price">{priceDisplay}</span>
                              </label>
                            );
                          })}
                      </div>
                    </fieldset>
                  );
                })}
              </div>
              <div className="kiosk-modal-footer">
                <div className="kiosk-quantity">
                  <button aria-label="Decrease quantity" onClick={() => setProductQuantity((value) => Math.max(1, value - 1))}>−</button>
                  <span>{productQuantity}</span>
                  <button aria-label="Increase quantity" onClick={() => setProductQuantity((value) => Math.min(1000, value + 1))}>+</button>
                </div>
                <button className="kiosk-button primary" disabled={!selectionsValid(activeProduct)} onClick={addToCart}>
                  Add · {formatMoney(getProductPrice(activeProduct, selectedOptions) * productQuantity)}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

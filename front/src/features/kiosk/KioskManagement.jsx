import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client.js';

const DEFAULT_SETTINGS = {
  enabled: false,
  payment_mode: 'pay_at_counter',
  idle_timeout_seconds: 120,
  pickup_instructions: 'Pay at the counter and collect your order when it is ready.',
  welcome_message: '',
};
const TABS = [
  ['overview', 'Overview'],
  ['menu', 'Menu & customizations'],
  ['library', 'Customization library'],
  ['devices', 'Devices'],
  ['orders', 'Kiosk orders'],
  ['settings', 'Ordering settings'],
];
const formatMoney = (value) => new Intl.NumberFormat(undefined, {
  style: 'currency',
  currency: 'EUR',
}).format(Number(value) || 0);

function indexGroups(groups) {
  return groups.reduce((result, group) => {
    result[group.product_id] ||= [];
    result[group.product_id].push({
      ...group,
      options: (group.options || []).map((option) => ({
        ...option,
        ingredients: option.ingredients || [],
      })),
    });
    return result;
  }, {});
}

export default function KioskManagement() {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [menuConfig, setMenuConfig] = useState(null);
  const [devices, setDevices] = useState([]);
  const [orders, setOrders] = useState([]);
  const [modifierDrafts, setModifierDrafts] = useState({});
  const [reusableGroups, setReusableGroups] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [tab, setTab] = useState('overview');
  const [pairingCode, setPairingCode] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showAttachModal, setShowAttachModal] = useState(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [settingsResponse, menuResponse, devicesResponse, ordersResponse, reusableGroupsResponse, ingredientsResponse] = await Promise.all([
        api.get('/kiosk/settings'),
        api.get('/kiosk/menu-config'),
        api.get('/kiosk/devices'),
        api.get('/kiosk/orders'),
        api.get('/modifier-groups?active=true'),
        api.get('/ingredients?active=true'),
      ]);
      const nextMenu = menuResponse.data;
      setSettings(settingsResponse.data);
      setMenuConfig(nextMenu);
      setDevices(devicesResponse.data);
      setOrders(ordersResponse.data);
      setReusableGroups(reusableGroupsResponse.data || []);
      setIngredients(ingredientsResponse.data || []);
      setModifierDrafts(indexGroups(nextMenu.modifier_groups || []));
    } catch (requestError) {
      setError(requestError.message || 'Kiosk settings could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const activeDevices = devices.filter((device) => device.status === 'active').length;
  const queuedOrders = orders.filter((order) => order.fulfillment_status === 'queued').length;
  const categories = menuConfig?.categories || [];
  const products = menuConfig?.products || [];
  const ordersByDate = useMemo(() => orders.slice(0, 50), [orders]);

  const saveSettings = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await api.put('/kiosk/settings', settings);
      setSettings(response.data);
      setNotice('Ordering settings saved.');
    } catch (requestError) {
      setError(requestError.message || 'Settings could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const saveMenu = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await api.put('/kiosk/menu-config', {
        categories: categories.map((item) => ({
          category_key: item.category_key,
          display_name: item.display_name,
          visible: item.visible,
          sort_order: Number(item.sort_order) || 0,
        })),
        items: products.map((item) => ({
          product_id: item.id,
          visible: Boolean(item.kiosk_visible),
          sort_order: Number(item.kiosk_sort_order) || 0,
          description: item.kiosk_description || '',
        })),
      });
      setMenuConfig(response.data);
      setModifierDrafts(indexGroups(response.data.modifier_groups || []));
      setNotice('Kiosk menu saved.');
    } catch (requestError) {
      setError(requestError.message || 'The menu could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const updateProduct = (productId, changes) => {
    setMenuConfig((current) => ({
      ...current,
      products: current.products.map((item) => item.id === productId ? { ...item, ...changes } : item),
    }));
  };

  const updateCategory = (categoryKey, changes) => {
    setMenuConfig((current) => ({
      ...current,
      categories: current.categories.map((item) =>
        item.category_key === categoryKey ? { ...item, ...changes } : item),
    }));
  };

  const updateGroups = (productId, update) => {
    setModifierDrafts((current) => ({
      ...current,
      [productId]: update(current[productId] || []),
    }));
  };

  const addGroup = (productId) => updateGroups(productId, (groups) => [
    ...groups,
    {
      name: '',
      min_select: 0,
      max_select: 1,
      active: true,
      sort_order: groups.length,
      options: [],
    },
  ]);

  const addOption = (productId, groupIndex) => updateGroups(productId, (groups) =>
    groups.map((group, index) => index === groupIndex
      ? {
          ...group,
          options: [...group.options, {
            name: '',
            price_delta: 0,
            active: true,
            sort_order: group.options.length,
            ingredients: [],
          }],
        }
      : group));

  const saveModifiers = async (productId) => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await api.put(`/kiosk/products/${productId}/modifiers`, {
        groups: (modifierDrafts[productId] || []).map((group) => ({
          name: group.name,
          min_select: Number(group.min_select),
          max_select: Number(group.max_select),
          active: Boolean(group.active),
          sort_order: Number(group.sort_order) || 0,
          options: group.options.map((option) => ({
            name: option.name,
            price_delta: Number(option.price_delta) || 0,
            active: Boolean(option.active),
            sort_order: Number(option.sort_order) || 0,
            ingredients: option.ingredients.map((effect) => ({
              ingredient_id: effect.ingredient_id,
              quantity_delta: Number(effect.quantity_delta),
            })),
          })),
        })),
      });
      setModifierDrafts((current) => ({ ...current, [productId]: response.data }));
      setNotice('Product customizations saved.');
    } catch (requestError) {
      setError(requestError.message || 'Customizations could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  // Reusable group management
  const createReusableGroup = async () => {
    setError('');
    setNotice('');
    try {
      const response = await api.post('/modifier-groups', {
        name: 'New Group',
        min_select: 0,
        max_select: 1,
        active: true,
        sort_order: reusableGroups.length,
      });
      setReusableGroups([...reusableGroups, response.data]);
      setNotice('Reusable group created.');
    } catch (requestError) {
      setError(requestError.message || 'Could not create group.');
    }
  };

  const updateReusableGroup = async (groupId, changes) => {
    setError('');
    setNotice('');
    try {
      const response = await api.put(`/modifier-groups/${groupId}`, changes);
      setReusableGroups(reusableGroups.map((g) => g.id === groupId ? response.data : g));
      setNotice('Group updated.');
    } catch (requestError) {
      setError(requestError.message || 'Could not update group.');
    }
  };

  const deleteReusableGroup = async (groupId) => {
    if (!window.confirm('Delete this reusable group? It will be detached from all products.')) return;
    setError('');
    setNotice('');
    try {
      await api.delete(`/modifier-groups/${groupId}`);
      setReusableGroups(reusableGroups.filter((g) => g.id !== groupId));
      setNotice('Group deleted.');
    } catch (requestError) {
      setError(requestError.message || 'Could not delete group.');
    }
  };

  const createReusableOption = async (groupId) => {
    setError('');
    setNotice('');
    try {
      const response = await api.post(`/modifier-groups/${groupId}/options`, {
        name: 'New Option',
        price_delta: 0,
        active: true,
        sort_order: 0,
      });
      setReusableGroups(reusableGroups.map((g) => g.id === groupId ? { ...g, options: [...(g.options || []), response.data] } : g));
      setNotice('Option added.');
    } catch (requestError) {
      setError(requestError.message || 'Could not add option.');
    }
  };

  const updateReusableOption = async (optionId, changes) => {
    setError('');
    setNotice('');
    try {
      const response = await api.put(`/modifier-options/${optionId}`, changes);
      setReusableGroups(reusableGroups.map((g) => ({
        ...g,
        options: g.options?.map((o) => o.id === optionId ? response.data : o) || [],
      })));
      setNotice('Option updated.');
    } catch (requestError) {
      setError(requestError.message || 'Could not update option.');
    }
  };

  const deleteReusableOption = async (optionId) => {
    if (!window.confirm('Delete this option?')) return;
    setError('');
    setNotice('');
    try {
      await api.delete(`/modifier-options/${optionId}`);
      setReusableGroups(reusableGroups.map((g) => ({
        ...g,
        options: g.options?.filter((o) => o.id !== optionId) || [],
      })));
      setNotice('Option deleted.');
    } catch (requestError) {
      setError(requestError.message || 'Could not delete option.');
    }
  };

  const addReusableOptionIngredient = async (optionId, ingredientId, quantityDelta) => {
    setError('');
    setNotice('');
    try {
      const response = await api.post(`/modifier-options/${optionId}/ingredients`, {
        ingredient_id: ingredientId,
        quantity_delta: quantityDelta,
      });
      setReusableGroups(reusableGroups.map((g) => ({
        ...g,
        options: g.options?.map((o) => o.id === optionId ? response.data : o) || [],
      })));
      setNotice('Ingredient effect added.');
    } catch (requestError) {
      setError(requestError.message || 'Could not add ingredient effect.');
    }
  };

  const removeReusableOptionIngredient = async (optionId, ingredientId) => {
    setError('');
    setNotice('');
    try {
      await api.delete(`/modifier-options/${optionId}/ingredients/${ingredientId}`);
      setReusableGroups(reusableGroups.map((g) => ({
        ...g,
        options: g.options?.map((o) => o.id === optionId ? { ...o, ingredients: o.ingredients?.filter((i) => i.ingredient_id !== ingredientId) || [] } : o) || [],
      })));
      setNotice('Ingredient effect removed.');
    } catch (requestError) {
      setError(requestError.message || 'Could not remove ingredient effect.');
    }
  };

  const attachGroupToProduct = async (productId, groupId, overrides = {}) => {
    setError('');
    setNotice('');
    try {
      await api.post(`/products/${productId}/modifier-groups`, { group_id: groupId, ...overrides });
      // Refresh product modifier groups
      const response = await api.get(`/products/${productId}/modifier-groups?active=true`);
      setModifierDrafts((current) => ({ ...current, [productId]: response.data }));
      setNotice('Group attached to product.');
    } catch (requestError) {
      setError(requestError.message || 'Could not attach group.');
    }
  };

  const detachGroupFromProduct = async (productId, groupId) => {
    if (!window.confirm('Detach this group from the product? The reusable group will not be deleted.')) return;
    setError('');
    setNotice('');
    try {
      await api.delete(`/products/${productId}/modifier-groups/${groupId}`);
      setModifierDrafts((current) => ({
        ...current,
        [productId]: (current[productId] || []).filter((g) => g.id !== groupId),
      }));
      setNotice('Group detached from product.');
    } catch (requestError) {
      setError(requestError.message || 'Could not detach group.');
    }
  };

  const updateProductGroupOverride = async (productId, groupId, overrides) => {
    setError('');
    setNotice('');
    try {
      const response = await api.put(`/products/${productId}/modifier-groups/${groupId}`, overrides);
      setModifierDrafts((current) => ({
        ...current,
        [productId]: (current[productId] || []).map((g) => g.id === groupId ? response.data : g),
      }));
      setNotice('Product-specific override updated.');
    } catch (requestError) {
      setError(requestError.message || 'Could not update override.');
    }
  };

  const generatePairingCode = async (deviceId) => {
    setError('');
    setNotice('');
    try {
      const response = deviceId
        ? await api.post(`/kiosk/devices/${deviceId}/rotate`, {})
        : await api.post('/kiosk/pairing-codes', {});
      setPairingCode(response.data);
    } catch (requestError) {
      setError(requestError.message || 'A pairing code could not be generated.');
    }
  };

  const updateDevice = async (device, changes) => {
    setError('');
    setNotice('');
    try {
      await api.patch(`/kiosk/devices/${device.id}`, changes);
      setDevices((current) => current.map((item) => item.id === device.id ? { ...item, ...changes } : item));
      setNotice('Device updated.');
    } catch (requestError) {
      setError(requestError.message || 'The device could not be updated.');
    }
  };

  const revokeDevice = async (device) => {
    if (!window.confirm(`Revoke "${device.name}"? This will disconnect the device.`)) return;
    setError('');
    setNotice('');
    try {
      await api.delete(`/kiosk/devices/${device.id}`);
      setDevices((current) => current.map((item) =>
        item.id === device.id ? { ...item, status: 'revoked' } : item));
      setNotice('Device access revoked.');
    } catch (requestError) {
      setError(requestError.message || 'The device could not be revoked.');
    }
  };

  const updateFulfillment = async (order, status) => {
    setError('');
    setNotice('');
    try {
      const response = await api.patch(`/kiosk/orders/${order.id}/fulfillment`, { status });
      setOrders((current) => current.map((item) => item.id === order.id
        ? { ...item, ...response.data }
        : item));
      setNotice('Order status updated.');
    } catch (requestError) {
      setError(requestError.message || 'The order status could not be updated.');
    }
  };

  if (loading && !menuConfig) {
    return <section className="kiosk-admin"><p>Loading kiosk settings...</p></section>;
  }

  return (
    <section className="kiosk-admin">
      <header className="kiosk-admin-header">
        <div>
          <p className="kiosk-admin-eyebrow">OPERATIONS</p>
          <h1>Self-Service Kiosk</h1>
          <p>Configure customer ordering, connected devices, and kiosk orders.</p>
        </div>
        <span className={`kiosk-admin-status${settings.enabled ? ' on' : ''}`}>
          <i />{settings.enabled ? 'Ordering enabled' : 'Ordering disabled'}
        </span>
      </header>

      {error && <div className="kiosk-admin-alert error" role="alert">{error}</div>}
      {notice && <div className="kiosk-admin-alert success" role="status">{notice}</div>}

      <nav className="kiosk-admin-tabs" aria-label="Kiosk management sections">
        {TABS.map(([key, title]) => (
          <button className={tab === key ? 'active' : ''} key={key} onClick={() => setTab(key)}>{title}</button>
        ))}
      </nav>

      {tab === 'overview' && (
        <div className="kiosk-admin-content">
          <div className="kiosk-admin-stat-grid">
            <article><span>Ordering</span><strong>{settings.enabled ? 'On' : 'Off'}</strong></article>
            <article><span>Registered devices</span><strong>{devices.length}</strong></article>
            <article><span>Active devices</span><strong>{activeDevices}</strong></article>
            <article><span>Orders waiting</span><strong>{queuedOrders}</strong></article>
          </div>
          <div className="kiosk-admin-callout">
            <div><h2>One menu, all your kiosks</h2><p>Changes to the kiosk menu are shared by every registered device for this restaurant.</p></div>
            <button className="kiosk-admin-button" onClick={() => setTab('menu')}>Configure menu</button>
          </div>
          <p className="kiosk-admin-note">Kiosk checkout is pay-at-counter. Orders enter Dispensa's confirmed sales and stock workflow when submitted.</p>
        </div>
      )}

      {tab === 'settings' && (
        <div className="kiosk-admin-content kiosk-admin-form">
          <div className="kiosk-admin-section-title"><div><h2>Ordering settings</h2><p>Control the welcome screen and customer checkout instructions.</p></div></div>
          <label className="kiosk-admin-toggle">
            <input type="checkbox" checked={Boolean(settings.enabled)} onChange={(event) => setSettings({ ...settings, enabled: event.target.checked })} />
            <span><b>Enable kiosk ordering</b><small>Active devices can accept and submit orders.</small></span>
          </label>
          <label>Welcome message
            <input maxLength={240} value={settings.welcome_message || ''} onChange={(event) => setSettings({ ...settings, welcome_message: event.target.value })} placeholder="Good food, your way." />
          </label>
          <label>Pickup instructions
            <textarea maxLength={500} rows={3} value={settings.pickup_instructions || ''} onChange={(event) => setSettings({ ...settings, pickup_instructions: event.target.value })} />
          </label>
          <label>Payment mode
            <select value={settings.payment_mode} disabled><option value="pay_at_counter">Pay at counter</option></select>
            <small>Online payments are not enabled.</small>
          </label>
          <label>Return to welcome after inactivity
            <select value={settings.idle_timeout_seconds} onChange={(event) => setSettings({ ...settings, idle_timeout_seconds: Number(event.target.value) })}>
              <option value={60}>1 minute</option><option value={120}>2 minutes</option><option value={300}>5 minutes</option><option value={600}>10 minutes</option>
            </select>
          </label>
          <div className="kiosk-admin-actions"><button className="kiosk-admin-button primary" disabled={saving} onClick={saveSettings}>{saving ? 'Saving...' : 'Save settings'}</button></div>
        </div>
      )}

      {tab === 'menu' && (
        <div className="kiosk-admin-content">
          <div className="kiosk-admin-section-title">
            <div><h2>Kiosk menu</h2><p>Visibility is kiosk-specific and does not change the main product catalogue.</p></div>
            <button className="kiosk-admin-button primary" disabled={saving} onClick={saveMenu}>{saving ? 'Saving...' : 'Save menu'}</button>
          </div>
          <div className="kiosk-admin-category-list">
            {categories.map((item) => (
              <label className="kiosk-admin-category" key={item.category_key}>
                <input type="checkbox" checked={Boolean(item.visible)} onChange={(event) => updateCategory(item.category_key, { visible: event.target.checked })} />
                <span>{item.display_name}</span>
                <input aria-label={`${item.display_name} display order`} type="number" min="0" value={item.sort_order} onChange={(event) => updateCategory(item.category_key, { sort_order: event.target.value })} />
              </label>
            ))}
          </div>
          <div className="kiosk-admin-product-list">
            {products.map((product) => {
              const groups = modifierDrafts[product.id] || [];
              return (
                <article className="kiosk-admin-product" key={product.id}>
                  <div className="kiosk-admin-product-main">
                    <label className="kiosk-admin-toggle compact">
                      <input type="checkbox" checked={Boolean(product.kiosk_visible)} onChange={(event) => updateProduct(product.id, { kiosk_visible: event.target.checked })} />
                      <span><b>{product.name}</b><small>{product.category || 'Uncategorized'} · {formatMoney(product.price)}{product.active !== 1 ? ' · inactive in catalogue' : ''}</small></span>
                    </label>
                    <label>Display order<input type="number" min="0" value={product.kiosk_sort_order} onChange={(event) => updateProduct(product.id, { kiosk_sort_order: event.target.value })} /></label>
                  </div>
                  <label className="kiosk-admin-description">Kiosk description<input maxLength={500} value={product.kiosk_description || ''} onChange={(event) => updateProduct(product.id, { kiosk_description: event.target.value })} placeholder="Optional customer-facing description" /></label>
                  <details className="kiosk-admin-modifier-editor">
                    <summary>Customizations ({groups.length} groups)</summary>
                    {groups.map((group, groupIndex) => (
                      <section className="kiosk-admin-modifier-group" key={group.id || groupIndex}>
                        <div className="kiosk-admin-inline-fields">
                          <label>Group name<input value={group.name} onChange={(event) => updateGroups(product.id, (current) => current.map((item, index) => index === groupIndex ? { ...item, name: event.target.value } : item))} /></label>
                          <label>Minimum<input type="number" min="0" max="20" value={group.min_select} onChange={(event) => updateGroups(product.id, (current) => current.map((item, index) => index === groupIndex ? { ...item, min_select: Number(event.target.value) } : item))} /></label>
                          <label>Maximum<input type="number" min="0" max="20" value={group.max_select} onChange={(event) => updateGroups(product.id, (current) => current.map((item, index) => index === groupIndex ? { ...item, max_select: Number(event.target.value) } : item))} /></label>
                          <label className="kiosk-admin-check"><input type="checkbox" checked={Boolean(group.active)} onChange={(event) => updateGroups(product.id, (current) => current.map((item, index) => index === groupIndex ? { ...item, active: event.target.checked } : item))} /> Enabled</label>
                        </div>
                        {group.options.map((option, optionIndex) => (
                          <div className="kiosk-admin-option" key={option.id || optionIndex}>
                            <label>Option<input value={option.name} onChange={(event) => updateGroups(product.id, (current) => current.map((item, index) => index === groupIndex ? { ...item, options: item.options.map((entry, entryIndex) => entryIndex === optionIndex ? { ...entry, name: event.target.value } : entry) } : item))} /></label>
                            <label>Price change<input type="number" step="0.01" value={option.price_delta} onChange={(event) => updateGroups(product.id, (current) => current.map((item, index) => index === groupIndex ? { ...item, options: item.options.map((entry, entryIndex) => entryIndex === optionIndex ? { ...entry, price_delta: Number(event.target.value) } : entry) } : item))} /></label>
                            <label className="kiosk-admin-check"><input type="checkbox" checked={Boolean(option.active)} onChange={(event) => updateGroups(product.id, (current) => current.map((item, index) => index === groupIndex ? { ...item, options: item.options.map((entry, entryIndex) => entryIndex === optionIndex ? { ...entry, active: event.target.checked } : entry) } : item))} /> Enabled</label>
                            <div className="kiosk-admin-effects">
                              <span>Ingredient effect</span>
                              {(option.ingredients || []).map((effect, effectIndex) => (
                                <div className="kiosk-admin-effect" key={effect.ingredient_id}>
                                  <select value={effect.ingredient_id} onChange={(event) => updateGroups(product.id, (current) => current.map((item, index) => index === groupIndex ? { ...item, options: item.options.map((entry, entryIndex) => entryIndex === optionIndex ? { ...entry, ingredients: entry.ingredients.map((row, rowIndex) => rowIndex === effectIndex ? { ...row, ingredient_id: event.target.value } : row) } : entry) } : item))}>
                                    {ingredients.map((ingredient) => <option disabled={ingredient.active !== 1} key={ingredient.id} value={ingredient.id}>{ingredient.name} ({ingredient.unit})</option>)}
                                  </select>
                                  <input aria-label="Ingredient quantity change" type="number" step="0.001" value={effect.quantity_delta} onChange={(event) => updateGroups(product.id, (current) => current.map((item, index) => index === groupIndex ? { ...item, options: item.options.map((entry, entryIndex) => entryIndex === optionIndex ? { ...entry, ingredients: entry.ingredients.map((row, rowIndex) => rowIndex === effectIndex ? { ...row, quantity_delta: Number(event.target.value) } : row) } : entry) } : item))} />
                                  <button className="kiosk-admin-link danger" onClick={() => updateGroups(product.id, (current) => current.map((item, index) => index === groupIndex ? { ...item, options: item.options.map((entry, entryIndex) => entryIndex === optionIndex ? { ...entry, ingredients: entry.ingredients.filter((_, rowIndex) => rowIndex !== effectIndex) } : entry) } : item))}>Remove effect</button>
                                </div>
                              ))}
                              <button className="kiosk-admin-link" onClick={() => {
                                const ingredient = ingredients.find((item) => item.active === 1);
                                if (!ingredient) return;
                                updateGroups(product.id, (current) => current.map((item, index) => index === groupIndex ? { ...item, options: item.options.map((entry, entryIndex) => entryIndex === optionIndex ? { ...entry, ingredients: [...entry.ingredients, { ingredient_id: ingredient.id, quantity_delta: 0.001 }] } : entry) } : item));
                              }}>Add ingredient effect</button>
                            </div>
                          </div>
                        ))}
                        <div className="kiosk-admin-modifier-actions">
                          <button className="kiosk-admin-link" onClick={() => addOption(product.id, groupIndex)}>Add option</button>
                          <button className="kiosk-admin-link danger" onClick={() => updateGroups(product.id, (current) => current.filter((_, index) => index !== groupIndex))}>Remove group</button>
                          <button className="kiosk-admin-link" onClick={() => setShowAttachModal({ productId: product.id, group: null })}>Attach reusable group</button>
                        </div>
                      </section>
                      ))}
                      <div className="kiosk-admin-modifier-actions">
                        <button className="kiosk-admin-link" onClick={() => addGroup(product.id)}>Add modifier group</button>
                        <button className="kiosk-admin-link" onClick={() => setShowAttachModal({ productId: product.id, group: null })}>Attach reusable group</button>
                        <button className="kiosk-admin-button" disabled={saving} onClick={() => saveModifiers(product.id)}>{saving ? 'Saving...' : 'Save customizations'}</button>
                      </div>
                  </details>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'library' && (
        <div className="kiosk-admin-content">
          <div className="kiosk-admin-section-title">
            <div><h2>Customization library</h2><p>Create reusable customization groups and attach them to products.</p></div>
            <button className="kiosk-admin-button primary" onClick={createReusableGroup}>Add group</button>
          </div>
          {reusableGroups.length === 0 ? (
            <div className="kiosk-admin-empty">No reusable groups yet. Create one to get started.</div>
          ) : (
            <div className="kiosk-admin-library">
              {reusableGroups.map((group) => (
                <article className="kiosk-admin-library-group" key={group.id}>
                  <div className="kiosk-admin-group-header">
                    <div className="kiosk-admin-inline-fields">
                      <label>Name<input value={group.name} onChange={(event) => updateReusableGroup(group.id, { name: event.target.value })} /></label>
                      <label>Min<select value={group.min_select} onChange={(event) => updateReusableGroup(group.id, { min_select: Number(event.target.value) })}>
                        {[...Array(21)].map((_, i) => <option key={i} value={i}>{i}</option>)}
                      </select></label>
                      <label>Max<select value={group.max_select} onChange={(event) => updateReusableGroup(group.id, { max_select: Number(event.target.value) })}>
                        {[...Array(21)].map((_, i) => <option key={i} value={i}>{i}</option>)}
                      </select></label>
                      <label className="kiosk-admin-check"><input type="checkbox" checked={Boolean(group.active)} onChange={(event) => updateReusableGroup(group.id, { active: event.target.checked })} /> Enabled</label>
                      <label className="kiosk-admin-check"><input type="checkbox" checked={Boolean(group.description)} onChange={(event) => updateReusableGroup(group.id, { description: event.target.checked ? group.description : '' })} /> Has description</label>
                    </div>
                    <div className="kiosk-admin-group-actions">
                      <button className="kiosk-admin-link" onClick={() => createReusableOption(group.id)}>Add option</button>
                      <button className="kiosk-admin-link danger" onClick={() => deleteReusableGroup(group.id)}>Delete group</button>
                    </div>
                  </div>
                  {group.options && group.options.map((option) => (
                    <div className="kiosk-admin-library-option" key={option.id}>
                      <div className="kiosk-admin-inline-fields">
                        <label>Name<input value={option.name} onChange={(event) => updateReusableOption(option.id, { name: event.target.value })} /></label>
                        <label>Price Δ<input type="number" step="0.01" value={option.price_delta} onChange={(event) => updateReusableOption(option.id, { price_delta: Number(event.target.value) })} /></label>
                        <label>Sort<input type="number" min="0" value={option.sort_order} onChange={(event) => updateReusableOption(option.id, { sort_order: Number(event.target.value) })} /></label>
                        <label className="kiosk-admin-check"><input type="checkbox" checked={Boolean(option.active)} onChange={(event) => updateReusableOption(option.id, { active: event.target.checked })} /> Enabled</label>
                      </div>
                      <div className="kiosk-admin-effects">
                        <span>Ingredient effects</span>
                        {(option.ingredients || []).map((effect, effectIndex) => (
                          <div className="kiosk-admin-effect" key={effect.ingredient_id}>
                            <select value={effect.ingredient_id} onChange={(event) => updateReusableOption(option.id, { ingredients: option.ingredients.map((row, rowIndex) => rowIndex === effectIndex ? { ...row, ingredient_id: event.target.value } : row) })}>
                              {ingredients.map((ingredient) => <option disabled={ingredient.active !== 1} key={ingredient.id} value={ingredient.id}>{ingredient.name} ({ingredient.unit})</option>)}
                            </select>
                            <input aria-label="Ingredient quantity change" type="number" step="0.001" value={effect.quantity_delta} onChange={(event) => updateReusableOption(option.id, { ingredients: option.ingredients.map((row, rowIndex) => rowIndex === effectIndex ? { ...row, quantity_delta: Number(event.target.value) } : row) })} />
                            <button className="kiosk-admin-link danger" onClick={() => removeReusableOptionIngredient(option.id, effect.ingredient_id)}>Remove effect</button>
                          </div>
                        ))}
                        <button className="kiosk-admin-link" onClick={() => {
                          const ingredient = ingredients.find((item) => item.active === 1);
                          if (!ingredient) return;
                          updateReusableOption(option.id, { ingredients: [...(option.ingredients || []), { ingredient_id: ingredient.id, quantity_delta: 0.001 }] });
                        }}>Add ingredient effect</button>
                      </div>
                      <button className="kiosk-admin-link danger" onClick={() => deleteReusableOption(option.id)}>Remove option</button>
                    </div>
                  ))}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'devices' && (
        <div className="kiosk-admin-content">
          <div className="kiosk-admin-section-title"><div><h2>Registered devices</h2><p>Pair a browser or physical touchscreen with this restaurant.</p></div>
            <button className="kiosk-admin-button primary" onClick={() => generatePairingCode()}>Generate pairing code</button>
          </div>
          {pairingCode && (
            <div className="kiosk-admin-pairing-code">
              <div><span>Temporary pairing code</span><strong>{pairingCode.code.toUpperCase()}</strong><small>Expires {new Date(pairingCode.expires_at).toLocaleString()}</small></div>
              <button className="kiosk-admin-button" onClick={() => navigator.clipboard?.writeText(pairingCode.code.toUpperCase())}>Copy code</button>
            </div>
          )}
          {devices.length ? devices.map((device) => (
            <article className="kiosk-admin-device" key={device.id}>
              <div className="kiosk-admin-device-info">
                <label>Device name<input value={device.name} onChange={(event) => setDevices((current) => current.map((item) => item.id === device.id ? { ...item, name: event.target.value } : item))} onBlur={(event) => {
                  if (event.target.value.trim() && event.target.value !== device.name) updateDevice(device, { name: event.target.value.trim() });
                }} /></label>
                <span className={`kiosk-admin-device-status ${device.status}`}>{device.status}</span>
                <small>Last active: {device.last_seen_at ? new Date(device.last_seen_at).toLocaleString() : 'Not yet connected'}</small>
              </div>
              <div className="kiosk-admin-device-actions">
                {device.status !== 'revoked' && (
                  <>
                    <button className="kiosk-admin-button" onClick={() => updateDevice(device, { status: device.status === 'active' ? 'disabled' : 'active' })}>{device.status === 'active' ? 'Disable' : 'Enable'}</button>
                    <button className="kiosk-admin-button" onClick={() => generatePairingCode(device.id)}>Rotate credentials</button>
                    <button className="kiosk-admin-link danger" onClick={() => revokeDevice(device)}>Revoke</button>
                  </>
                )}
              </div>
            </article>
          )) : <div className="kiosk-admin-empty">No devices paired yet.</div>}
          <p className="kiosk-admin-note">Open <code>/kiosk</code> on the device and enter the temporary code to pair it.</p>
        </div>
      )}

      {tab === 'orders' && (
        <div className="kiosk-admin-content">
          <div className="kiosk-admin-section-title"><div><h2>Kiosk orders</h2><p>Confirmed kiosk orders are part of the shared sales and inventory workflow.</p></div>
            <button className="kiosk-admin-button" onClick={refresh}>Refresh</button>
          </div>
          {ordersByDate.length ? (
            <div className="kiosk-admin-orders">
              {ordersByDate.map((order) => (
                <article className="kiosk-admin-order" key={order.id}>
                  <header><div><strong>#{order.kiosk_order_code}</strong><span>{new Date(order.created_at).toLocaleString()}</span></div>
                    <span className={`kiosk-admin-device-status ${order.fulfillment_status}`}>{order.fulfillment_status}</span>
                  </header>
                  <ul>{(order.lines || []).map((line) => (
                    <li key={line.id}>
                      {line.qty} × {line.product_name}
                      {Array.isArray(line.modifier_snapshot) && line.modifier_snapshot.length > 0 && (
                        <small>{line.modifier_snapshot.map((modifier) => modifier.name).join(' · ')}</small>
                      )}
                      <span>{formatMoney(line.line_total)}</span>
                    </li>
                  ))}</ul>
                  <footer><span>{Number(order.paid) >= Number(order.total) ? 'Paid' : 'Pay at counter'}</span><strong>{formatMoney(order.total)}</strong>
                    {order.fulfillment_status === 'queued' && <button className="kiosk-admin-button primary" onClick={() => updateFulfillment(order, 'ready')}>Mark ready</button>}
                    {order.fulfillment_status === 'ready' && <button className="kiosk-admin-button primary" onClick={() => updateFulfillment(order, 'completed')}>Complete</button>}
                  </footer>
                </article>
              ))}
            </div>
          ) : <div className="kiosk-admin-empty">No kiosk orders have been submitted.</div>}
        </div>
      )}
      
      {showAttachModal && (
        <div className="kiosk-admin-modal-overlay" onClick={() => setShowAttachModal(null)}>
          <div className="kiosk-admin-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Attach reusable group to {showAttachModal.productId ? products.find(p => p.id === showAttachModal.productId)?.name : 'product'}</h3>
            <div className="kiosk-admin-form-field">
              <label>Select group<select value={showAttachModal.groupId || ''} onChange={(e) => setShowAttachModal({ ...showAttachModal, groupId: e.target.value })}>
                <option value="">Select a reusable group</option>
                {reusableGroups.filter(g => g.active).map((group) => (
                  <option key={group.id} value={group.id}>{group.name} ({group.min_select}-{group.max_select})</option>
                ))}
              </select></label>
            </div>
            <div className="kiosk-admin-inline-fields">
              <label>Min override<input type="number" min="0" max="20" value={showAttachModal.minSelectOverride || ''} onChange={(e) => setShowAttachModal({ ...showAttachModal, minSelectOverride: e.target.value ? Number(e.target.value) : null })} placeholder="Min" /></label>
              <label>Max override<input type="number" min="0" max="20" value={showAttachModal.maxSelectOverride || ''} onChange={(e) => setShowAttachModal({ ...showAttachModal, maxSelectOverride: e.target.value ? Number(e.target.value) : null })} placeholder="Max" /></label>
              <label className="kiosk-admin-check"><input type="checkbox" checked={Boolean(showAttachModal.activeOverride)} onChange={(e) => setShowAttachModal({ ...showAttachModal, activeOverride: e.target.checked })} /> Active override</label>
            </div>
            <div className="kiosk-admin-modal-actions">
              <button className="kiosk-admin-button" onClick={() => setShowAttachModal(null)}>Cancel</button>
              <button className="kiosk-admin-button primary" disabled={!showAttachModal.groupId} onClick={() => {
                attachGroupToProduct(showAttachModal.productId, showAttachModal.groupId, {
                  min_select_override: showAttachModal.minSelectOverride,
                  max_select_override: showAttachModal.maxSelectOverride,
                  active_override: showAttachModal.activeOverride,
                  sort_order_override: showAttachModal.sortOrderOverride,
                });
                setShowAttachModal(null);
              }}>Attach group</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
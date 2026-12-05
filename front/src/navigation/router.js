import { viewState } from '../state/viewState.js';
import { can, home, record } from '../state/selectors.js';
import { activeItems, recipeFor } from '../templates/catalogControls.js';
import { session } from '../state/session.js';
import { screenRegistry } from './screenRegistry.js';
import { areas } from './routes.js';
import { notifyUser } from '../services/notifications.js';
import { refreshWorkspace } from '../app/refreshWorkspace.js';
import { loadCategories } from '../features/catalog/products.js';

function assignRecord(page, id = '') {
  viewState.id = id;
  viewState.page = page;
  viewState.query = '';
  viewState.pageNo = 0;
  viewState.nav = false;
  viewState.confirm = null;
  viewState.importRows = null;
  viewState.photoDraft = undefined;
  if (page === 'product') {
    const p = record('products', id);
    viewState.formula = (
      p
        ? recipeFor(id)
        : activeItems()
            .slice(0, 1)
            .map((x) => ({
              ing: x.id,
              qty: 100,
            }))
    ).map((x) => ({
      ing: x.ing,
      qty: x.qty,
    }));
    viewState.editPrice = p?.price || 0;
    // Load categories asynchronously for the product form
    loadCategories().then((categories) => {
      viewState.categories = categories;
      const container = document.getElementById('categorySelectContainer');
      if (container && categories.length) {
        const selectedCategoryId = p?.category_id || (categories[0]?.id || '');
        container.innerHTML = renderCategorySelect(categories, selectedCategoryId);
      }
    });
  }
  if (page !== 'correction') viewState.execution = null;
}

function renderCategorySelect(categories, selectedCategoryId) {
  const options = categories.map((c) => `<option value="${c.id}" ${c.id === selectedCategoryId ? 'selected' : ''}>${c.display_name || c.name}</option>`).join('');
  return `<select name="category_id" required>${options}</select>`;
}

function routeTo(page, id = '', push = true) {
  if (!session.model) return;
  if (!screenRegistry[page] || !can(areas[page])) {
    notifyUser('forbidden', true);
    return;
  }
  assignRecord(page, id);
  if (push && typeof history !== 'undefined') {
    try {
      history.pushState(null, '', '/dashboard/' + page + (id ? '/' + encodeURIComponent(id) : ''));
    } catch {}
  }
  refreshWorkspace();
  if (typeof window !== 'undefined') window.scrollTo?.(0, 0);
}
function currentPath() {
  const raw = window.location.pathname.slice('/dashboard/'.length).split('/');
  let id = '';
  try {
    id = decodeURIComponent(raw[1] || '');
  } catch {}
  return [raw[0], id];
}
function goHome() {
  viewState.basket = [];
  viewState.billId = null;
  viewState.focus = null;
  viewState.category = 'all';
  viewState.tillFilter = 'all';
  viewState.queue = 'pending';
  assignRecord(home());
  replacePath();
  refreshWorkspace();
}
function replacePath() {
  try {
    history.replaceState(
      null,
      '',
      '/dashboard/' + viewState.page + (viewState.id ? '/' + encodeURIComponent(viewState.id) : ''),
    );
  } catch {}
}
function replaceHash() {
  replacePath();
}

export { assignRecord, currentPath, goHome, replacePath, replaceHash, routeTo };

import { api } from '../../api/client.js';
import { session } from '../../state/session.js';
import { translateHtml, label, translateText } from '../../i18n/translate.js';
import { panel, grid, head, detail, note } from '../../templates/layout.js';
import { actionButton, navigationButton, iconMarkup } from '../../templates/actions.js';
import { field, fields, form, numberField, pick, selectEnums, area } from '../../templates/forms.js';
import { tableMarkup } from '../../templates/table.js';
import { listSearch } from '../../templates/catalogControls.js';
import { formatCurrency } from '../../utils/format.js';
import { escapeHtml } from '../../utils/escapeHtml.js';
import { record } from '../../state/selectors.js';
import { viewState } from '../../state/viewState.js';

async function loadCategories() {
  try {
    const response = await api.get('/categories?active=true');
    return response.data || [];
  } catch {
    return [];
  }
}

async function loadAllCategories() {
  try {
    const response = await api.get('/categories');
    return response.data || [];
  } catch {
    return [];
  }
}

async function loadBusinessTypes() {
  try {
    const response = await api.get('/business-types');
    return response.data || [];
  } catch {
    return [];
  }
}

async function loadCategoryTemplates(businessTypeId) {
  try {
    const response = await api.get(`/business-types/${businessTypeId}/templates`);
    return response.data || [];
  } catch {
    return [];
  }
}

async function applyCategoryTemplate(businessTypeId) {
  try {
    const response = await api.post('/categories/template', { business_type_id: businessTypeId });
    return response.data;
  } catch {
    return null;
  }
}

async function setRestaurantBusinessType(businessTypeId) {
  try {
    const response = await api.put('/restaurant/business-type', { business_type_id: businessTypeId });
    return response.data;
  } catch {
    return null;
  }
}

async function getRestaurantBusinessType() {
  try {
    const response = await api.get('/restaurant/business-type');
    return response.data;
  } catch {
    return null;
  }
}

function renderCategoryRow(cat, isOwner) {
  const productsInCategory = (session.model.products || []).filter(p => p.category_id === cat.id).length;
  const showDelete = isOwner && productsInCategory === 0;
  return [
    [
      `<div class="catalog-product"><span>${escapeHtml(cat.display_name || cat.name)}</span></div>`,
      escapeHtml(cat.name),
      productsInCategory > 0 ? `${productsInCategory} product${productsInCategory !== 1 ? 's' : ''}` : '—',
      cat.image_url ? `<img src="${escapeHtml(cat.image_url)}" alt="" style="width:24px;height:24px;object-fit:cover;border-radius:4px" />` : '—',
      showDelete
        ? `<button type="button" class="action-button danger" data-ui="categoryDelete:${cat.id}" title="Delete category|Elimina categoria" aria-label="Delete ${escapeHtml(cat.display_name || cat.name)}">${iconMarkup('Trash2', 16, 'danger')}</button>`
        : '—',
    ],
    'open:category:' + cat.id,
  ];
}

function categoryEditor(c) {
  const productsInCategory = (session.model.products || []).filter(p => p.category_id === c.id).length;
  const canDelete = c.id && productsInCategory === 0;
  return form(
    'categorySave',
    fields(
      field('Name|Nome', 'name', c.name, 'text', 'required'),
      field('Display name|Nome visualizzato', 'display_name', c.display_name, 'text'),
      area('Description|Descrizione', 'description', c.description || ''),
      field('Image|Immagine', 'image_url', c.image_url, 'file', 'accept="image/*"'),
      c.image_url ? `<div class="image-preview"><img src="${c.image_url}" alt="Category image" style="max-width:200px;max-height:200px;object-fit:cover;border-radius:8px;border:1px solid var(--border)" /></div>` : '',
    ) +
      (productsInCategory > 0 ? note('Category has products and cannot be deleted. Remove products first.|La categoria ha prodotti e non può essere eliminata. Rimuovi prima i prodotti.') : ''),
    'Save category|Salva categoria',
    canDelete ? actionButton('Delete|Elimina', 'categoryDelete:' + c.id, 'danger', 'Trash2') : '',
  );
}

const renderCategories = () => {
  const m = ['owner', 'manager'].includes(session.model.actor.role);
  const list = session.model.categories || [];
  return (
    head(
      'categories',
      'Manage product categories|Gestisci categorie prodotti',
      m ? actionButton('Add category|Aggiungi categoria', 'new:category', 'primary', 'Plus') : '',
    ) +
    panel(
      'Categories|Categorie',
      listSearch() +
        tableMarkup(
          ['Display name|Nome visualizzato', 'Name|Nome', 'Products|Prodotti', 'Image|Immagine'],
          list.map(renderCategoryRow),
          { paginate: true },
        ),
    )
  );
};

const renderCategory = () => {
  const c = record('categories', viewState.id) || { name: '', display_name: '', description: '', image_url: '' };
  const m = ['owner', 'manager'].includes(session.model.actor.role);
  if (!m) return head('category', 'Category|Categoria', navigationButton('Categories|Categorie', 'categories'), c.display_name || c.name);
  return head('category', c.display_name || translateText('New category|Nuova categoria'), navigationButton('Categories|Categorie', 'categories'), c.display_name || 'New category|Nuova categoria') + categoryEditor(c);
};

const renderBusinessType = () => {
  const m = ['owner'].includes(session.model.actor.role);
  if (!m) return head('business-type', translateText('Business type|Tipo di attività'), '', translateText('Business type|Tipo di attività'));
  return head(
    'business-type',
    translateText('Business type|Tipo di attività'),
    '',
    translateText('Business type|Tipo di attività'),
  ) + grid('g2',
    panel('Business type|Tipo di attività', `<div id="businessTypeSelector">${renderBusinessTypeSelector()}</div>`),
    panel('Suggested categories|Categorie suggerite', `<div id="suggestedCategories">${renderSuggestedCategories()}</div>`)
  );
};

function renderBusinessTypeSelector() {
  const currentType = session.model.restaurant?.business_type;
  const types = session.model.businessTypes || [];
  const options = types.map((t) => `<option value="${escapeHtml(t.id)}" ${t.id === currentType ? 'selected' : ''}>${escapeHtml(t.name)}</option>`).join('');
  return `
    <label>Select business type|Seleziona tipo di attività
      <select id="businessTypeSelect" onchange="window.dispatchEvent(new CustomEvent('businessTypeChange', { detail: this.value }))">
        ${options}
      </select>
    </label>
    <button class="action-button primary" onclick="window.dispatchEvent(new CustomEvent('applyBusinessType', { detail: document.getElementById('businessTypeSelect').value }))">Apply template|Applica template</button>
  `;
}

function renderSuggestedCategories() {
  const currentType = session.model.restaurant?.business_type;
  if (!currentType) return '<p>Select a business type to see suggested categories.|Seleziona un tipo di attività per vedere le categorie suggerite.</p>';
  const templates = session.model.categoryTemplates || [];
  if (!templates.length) return '<p>No templates available.|Nessun template disponibile.</p>';
  return `
    <ul>
      ${templates.map((name) => `<li><label><input type="checkbox" value="${escapeHtml(name)}" /> ${escapeHtml(name)}</label></li>`).join('')}
    </ul>
    <button class="action-button primary" onclick="window.dispatchEvent(new CustomEvent('createCategoriesFromTemplate', { detail: Array.from(document.querySelectorAll('#suggestedCategories input:checked')).map(c => c.value) }))">Create selected|Crea selezionate</button>
  `;
}

export { renderCategories, renderCategory, renderBusinessType, loadCategories, loadAllCategories, loadBusinessTypes, loadCategoryTemplates, applyCategoryTemplate, setRestaurantBusinessType, getRestaurantBusinessType };
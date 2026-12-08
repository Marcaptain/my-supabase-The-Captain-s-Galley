import { escapeHtml, getExpiryStatus } from '../utils.js';

export function renderGroceriesView(container, state) {
  const section = state.groceriesSection; // 'shopping' | 'pantry'

  const segmentedHtml = `
    <div class="segmented-control" role="tablist" aria-label="Groceries sections">
      <button
        class="segment-btn ${section === 'shopping' ? 'active' : ''}"
        role="tab"
        aria-selected="${section === 'shopping'}"
        data-action="switch-groceries-section"
        data-section="shopping"
        type="button"
      >
        Shopping List (${state.shoppingList.length})
      </button>
      <button
        class="segment-btn ${section === 'pantry' ? 'active' : ''}"
        role="tab"
        aria-selected="${section === 'pantry'}"
        data-action="switch-groceries-section"
        data-section="pantry"
        type="button"
      >
        Pantry (${state.pantry.length})
      </button>
    </div>
  `;

  if (section === 'shopping') {
    const boughtCount = state.shoppingList.filter((i) => i.checked).length;

    const addFormHtml = `
      <form id="add-shopping-form" class="quick-form-card">
        <h2 class="quick-form-title">Add to Shopping List</h2>
        <div class="form-grid-2">
          <div class="field" style="margin-bottom:0;">
            <label class="field-label" for="shop-name-input">Item Name *</label>
            <input id="shop-name-input" class="input" name="name" type="text" required placeholder="e.g. Heavy cream" />
          </div>
          <div class="field" style="margin-bottom:0;">
            <label class="field-label" for="shop-qty-input">Quantity</label>
            <input id="shop-qty-input" class="input" name="quantity" type="text" value="1" placeholder="e.g. 2 cups" />
          </div>
        </div>
        <button class="btn btn-brass btn-full" type="submit" style="margin-top:10px;">+ Add to Shopping List</button>
      </form>
    `;

    const moveBarHtml =
      boughtCount > 0
        ? `
      <div class="section-bar">
        <span class="card-notes">${boughtCount} item${boughtCount === 1 ? '' : 's'} ticked off</span>
        <button class="btn btn-seafoam btn-sm" data-action="move-bought-to-pantry" type="button">
          Move ${boughtCount} to Pantry &rarr;
        </button>
      </div>
    `
        : '';

    const itemsHtml =
      state.shoppingList.length === 0
        ? `
      <div class="empty-state">
        <h3>Shopping List Clear</h3>
        <p>Add provisions above, or tap "Add Ingredients to Shopping List" on any Favourite recipe.</p>
      </div>
    `
        : `<div class="card-list">
        ${state.shoppingList
          .map(
            (item) => `
          <div class="grocery-item ${item.checked ? 'checked' : ''}">
            <label class="grocery-left">
              <input
                class="galley-checkbox"
                type="checkbox"
                data-action="toggle-shopping-item"
                data-id="${item.id}"
                ${item.checked ? 'checked' : ''}
              />
              <div class="grocery-meta">
                <div class="grocery-name">${escapeHtml(item.name)}</div>
                <div class="grocery-sub">
                  <span>Qty: ${escapeHtml(item.quantity || '1')}${item.unit ? ` ${escapeHtml(item.unit)}` : ''}</span>
                </div>
              </div>
            </label>
            <button
              class="icon-circle-btn danger"
              data-action="delete-shopping-item"
              data-id="${item.id}"
              type="button"
              aria-label="Delete ${escapeHtml(item.name)}"
            >&times;</button>
          </div>
        `,
          )
          .join('')}
      </div>`;

    container.innerHTML = `${segmentedHtml}${addFormHtml}${moveBarHtml}${itemsHtml}`;
    return;
  }

  // Pantry Section
  const sortedPantry = [...state.pantry].sort((a, b) => {
    if (a.expiry_date && b.expiry_date) return a.expiry_date.localeCompare(b.expiry_date);
    if (a.expiry_date) return -1;
    if (b.expiry_date) return 1;
    return a.name.localeCompare(b.name);
  });

  const expiringSoonCount = sortedPantry.filter((item) => {
    const status = getExpiryStatus(item.expiry_date);
    return status.state === 'soon' || status.state === 'expired';
  }).length;

  const pantryFormHtml = `
    <form id="add-pantry-form" class="quick-form-card">
      <h2 class="quick-form-title">Stock the Pantry</h2>
      <div class="field">
        <label class="field-label" for="pantry-name-input">Item Name *</label>
        <input id="pantry-name-input" class="input" name="name" type="text" required placeholder="e.g. Fresh basil" />
      </div>
      <div class="form-grid-3" style="margin-bottom:10px;">
        <div class="field" style="margin-bottom:0;">
          <label class="field-label" for="pantry-qty-input">Quantity</label>
          <input id="pantry-qty-input" class="input" name="quantity" type="text" value="1" placeholder="1" />
        </div>
        <div class="field" style="margin-bottom:0;">
          <label class="field-label" for="pantry-unit-input">Unit</label>
          <input id="pantry-unit-input" class="input" name="unit" type="text" list="pantry-units-list" placeholder="pcs, g, ml..." />
          <datalist id="pantry-units-list">
            <option value="pcs"></option>
            <option value="g"></option>
            <option value="kg"></option>
            <option value="ml"></option>
            <option value="L"></option>
            <option value="cups"></option>
            <option value="tbsp"></option>
            <option value="bunch"></option>
            <option value="pack"></option>
            <option value="jar"></option>
          </datalist>
        </div>
      </div>
      <div class="field">
        <label class="field-label" for="pantry-expiry-input">Expiry Date (optional)</label>
        <input id="pantry-expiry-input" class="input" name="expiry_date" type="date" />
      </div>
      <button class="btn btn-brass btn-full" type="submit" style="margin-top:4px;">+ Add to Pantry</button>
    </form>
  `;

  const alertBannerHtml =
    expiringSoonCount > 0
      ? `
    <div class="auth-banner" style="margin:0;">
      <strong>Use Soon!</strong> ${expiringSoonCount} pantry item${expiringSoonCount === 1 ? ' is' : 's are'} expiring within 3 days (or expired).
    </div>
  `
      : '';

  const pantryListHtml =
    sortedPantry.length === 0
      ? `
    <div class="empty-state">
      <h3>Pantry Holds Are Empty</h3>
      <p>Add ingredients you have on hand or move bought items over from your Shopping List.</p>
    </div>
  `
      : `<div class="card-list">
      ${sortedPantry
        .map((item) => {
          const expiry = getExpiryStatus(item.expiry_date);
          const itemClass =
            expiry.state === 'expired'
              ? 'expired'
              : expiry.state === 'soon'
                ? 'expiring-soon'
                : '';

          return `
            <div class="grocery-item ${itemClass}">
              <div class="grocery-meta" style="flex:1;">
                <div class="grocery-name">${escapeHtml(item.name)}</div>
                <div class="grocery-sub">
                  <span>${escapeHtml(item.quantity || '1')}${item.unit ? ` ${escapeHtml(item.unit)}` : ''}</span>
                  ${
                    expiry.state !== 'none'
                      ? `<span class="expiry-badge ${expiry.state}">${escapeHtml(expiry.label)}</span>`
                      : ''
                  }
                </div>
              </div>
              <div class="card-action-group">
                <button
                  class="btn btn-outline btn-sm"
                  data-action="open-edit-pantry"
                  data-id="${item.id}"
                  type="button"
                >Edit</button>
                <button
                  class="icon-circle-btn danger"
                  data-action="delete-pantry-item"
                  data-id="${item.id}"
                  type="button"
                  aria-label="Delete ${escapeHtml(item.name)}"
                >&times;</button>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>`;

  container.innerHTML = `${segmentedHtml}${pantryFormHtml}${alertBannerHtml}${pantryListHtml}`;
}

export function renderEditPantryModalHtml(item) {
  return `
    <div class="modal-header">
      <h2 class="modal-title">Edit Pantry Item</h2>
      <button class="close-btn" data-action="close-modal" type="button" aria-label="Close">&times;</button>
    </div>
    <form id="edit-pantry-form" data-id="${item.id}">
      <div class="field">
        <label class="field-label" for="edit-pantry-name">Item Name *</label>
        <input id="edit-pantry-name" class="input" name="name" type="text" required value="${escapeHtml(item.name)}" />
      </div>
      <div class="form-grid-3" style="margin-bottom:10px;">
        <div class="field" style="margin-bottom:0;">
          <label class="field-label" for="edit-pantry-qty">Quantity</label>
          <input id="edit-pantry-qty" class="input" name="quantity" type="text" value="${escapeHtml(item.quantity || '1')}" />
        </div>
        <div class="field" style="margin-bottom:0;">
          <label class="field-label" for="edit-pantry-unit">Unit</label>
          <input id="edit-pantry-unit" class="input" name="unit" type="text" value="${escapeHtml(item.unit || '')}" placeholder="pcs, g, ml..." />
        </div>
      </div>
      <div class="field">
        <label class="field-label" for="edit-pantry-expiry">Expiry Date (optional)</label>
        <input id="edit-pantry-expiry" class="input" name="expiry_date" type="date" value="${escapeHtml(item.expiry_date || '')}" />
      </div>
      <div style="margin-top: 16px; display:flex; gap:10px;">
        <button class="btn btn-outline" data-action="close-modal" type="button" style="flex:1;">Cancel</button>
        <button class="btn btn-brass" type="submit" style="flex:1.5;">Save Item</button>
      </div>
    </form>
  `;
}

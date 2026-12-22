import {
  escapeHtml,
  sanitizeExternalUrl,
  platformBadgeClass,
  isIngredientInPantry,
  getRecipeThumbnail,
  scaleQuantity,
} from '../utils.js';import {
  escapeHtml,
  sanitizeExternalUrl,
  platformBadgeClass,
  isIngredientInPantry,
  getRecipeThumbnail,
  scaleQuantity,
} from '../utils.js';

function renderStarsText(rating) {
  if (!rating) return '<span class="card-notes">Unrated</span>';
  const filled = '&#9733;'.repeat(rating);
  const empty = '&#9734;'.repeat(5 - rating);
  return `<span class="star-display" aria-label="${rating} out of 5 stars">${filled}${empty}</span>`;
}

export function renderFavouritesView(container, state) {
  const favourites = state.recipes.filter((r) => r.is_favourite);

  if (state.loading && favourites.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="spinner" style="margin: 0 auto 12px;"></div>
        <p>Checking the Captain's favourites...</p>
      </div>
    `;
    return;
  }

  if (favourites.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
        </div>
        <h3>No Favourites Yet</h3>
        <p>Tap the heart on any recipe in All Recipes or save an AI Galley suggestion to build your personal recipe book.</p>
        <button class="btn btn-brass" data-action="switch-tab" data-tab="videos" type="button">Browse All Recipes</button>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="section-bar">
      <h2 class="section-heading">Captain's Favourites (${favourites.length})</h2>
      <span class="card-notes">Tap a card to edit</span>
    </div>
    <div class="card-list">
      ${favourites
        .map((recipe) => {
          const tags = Array.isArray(recipe.tags) ? recipe.tags : [];
          const ingCount = Array.isArray(recipe.ingredients)
            ? recipe.ingredients.length
            : 0;
          const stepCount = Array.isArray(recipe.instructions)
            ? recipe.instructions.length
            : 0;
          const thumbUrl = getRecipeThumbnail(recipe);
          return `
            <article class="galley-card clickable" data-action="open-favourite-detail" data-id="${recipe.id}">
              <div class="galley-card-top">
                <span class="platform-pill ${platformBadgeClass(recipe.platform)}">${escapeHtml(recipe.platform || 'Web')}</span>
                <button
                  class="icon-circle-btn hearted"
                  data-action="toggle-favourite"
                  data-id="${recipe.id}"
                  type="button"
                  aria-label="Remove from Favourites"
                  title="Remove from Favourites"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                  </svg>
                </button>
              </div>

              ${
                thumbUrl
                  ? `<img class="fav-card-thumb" src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(recipe.title)}" loading="lazy" onerror="this.style.display='none'" />`
                  : ''
              }

              <h2 class="card-title">${escapeHtml(recipe.title)}</h2>
              ${recipe.notes ? `<p class="card-notes">${escapeHtml(recipe.notes)}</p>` : ''}

              <div class="fav-meta-row">
                ${renderStarsText(recipe.rating)}
                ${
                  recipe.cooking_time
                    ? `<span>&bull; &#9201; ${escapeHtml(recipe.cooking_time)}</span>`
                    : ''
                }
                ${
                  recipe.cooked_it
                    ? `<span class="cooked-pill">&#10003; Cooked it</span>`
                    : ''
                }
              </div>

              <div class="fav-meta-row">
                <span>${ingCount} ingredient${ingCount === 1 ? '' : 's'}</span>
                <span>&bull;</span>
                <span>${stepCount} step${stepCount === 1 ? '' : 's'}</span>
              </div>

              ${
                tags.length > 0
                  ? `<div class="tag-row">${tags
                      .map((t) => `<span class="tag-pill">#${escapeHtml(t)}</span>`)
                      .join('')}</div>`
                  : ''
              }
            </article>
          `;
        })
        .join('')}
    </div>
  `;
}

export function renderFavouriteDetailHtml(
  recipe,
  draft,
  pantryItems,
  activeTab = 'favourites',
  extractState = { loading: false, notice: '' },
) {
  const safeUrl = sanitizeExternalUrl(recipe.url);
  const thumbUrl =
    sanitizeExternalUrl(draft.thumbnail_url) || getRecipeThumbnail(recipe);
  const backLabel = activeTab === 'videos' ? 'All Recipes' : 'Favourites';
  const ingredients = Array.isArray(draft.ingredients) ? draft.ingredients : [];
  const instructions = Array.isArray(draft.instructions) ? draft.instructions : [];
  const validIngredients = ingredients.filter((ing) => ing.name.trim());
  const alreadyInPantryCount = validIngredients.filter((ing) =>
    isIngredientInPantry(ing.name, pantryItems),
  ).length;
  const missingCount = validIngredients.length - alreadyInPantryCount;

  return `
    <div class="detail-topbar">
      <button class="detail-back-btn" data-action="close-detail" type="button">
        &larr; ${backLabel}
      </button>
      <button id="detail-save-top" class="btn btn-brass btn-sm" data-action="save-detail" type="button">
        Save Changes
      </button>
    </div>

    <div class="detail-body">
      <section class="detail-section">
        <div class="galley-card-top">
          <span class="platform-pill ${platformBadgeClass(recipe.platform)}">${escapeHtml(recipe.platform || 'Web')}</span>
          ${
            safeUrl
              ? `<a class="btn btn-navy btn-sm" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">Watch Video &#8599;</a>`
              : ''
          }
        </div>
        ${
          thumbUrl
            ? `<img class="detail-hero-thumb" src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(recipe.title)}" onerror="this.style.display='none'" />`
            : ''
        }
        <h2 class="card-title" style="font-size:1.38rem; margin-top:10px;">${escapeHtml(recipe.title)}</h2>
        ${
          Array.isArray(recipe.tags) && recipe.tags.length > 0
            ? `<div class="tag-row">${recipe.tags
                .map((t) => `<span class="tag-pill">#${escapeHtml(t)}</span>`)
                .join('')}</div>`
            : ''
        }
        <div class="field" style="margin-top:12px;">
          <label class="field-label" for="detail-notes-input">Notes</label>
          <textarea id="detail-notes-input" class="textarea" data-detail-field="notes" placeholder="Recipe notes, substitutions, or serving ideas...">${escapeHtml(draft.notes)}</textarea>
        </div>
      </section>

      <section class="detail-section">
        <h3>Galley Log</h3>
        <div class="field">
          <span class="field-label">Rating (1 to 5 Stars)</span>
          <div class="star-picker" role="group" aria-label="Recipe rating">
            ${[1, 2, 3, 4, 5]
              .map(
                (star) => `
              <button
                class="star-btn ${Number(draft.rating) >= star ? 'filled' : ''}"
                data-action="set-detail-rating"
                data-rating="${star}"
                type="button"
                aria-label="Rate ${star} star${star > 1 ? 's' : ''}"
              >${Number(draft.rating) >= star ? '&#9733;' : '&#9734;'}</button>
            `,
              )
              .join('')}
            ${
              draft.rating
                ? `<button class="btn btn-outline btn-sm" data-action="set-detail-rating" data-rating="0" type="button" style="margin-left:auto;">Clear</button>`
                : ''
            }
          </div>
        </div>

        <div class="field">
          <label class="cooked-toggle-label">
            <input
              id="detail-cooked-checkbox"
              class="galley-checkbox"
              type="checkbox"
              data-action="toggle-detail-cooked"
              ${draft.cooked_it ? 'checked' : ''}
            />
            <span>Cooked it!</span>
          </label>
        </div>

        <div class="field">
          <label class="field-label" for="detail-cook-time">Cooking Time</label>
          <input
            id="detail-cook-time"
            class="input"
            type="text"
            data-detail-field="cooking_time"
            value="${escapeHtml(draft.cooking_time)}"
            placeholder="e.g. 25 mins"
          />
          <div class="suggested-tags-row">
            ${['15 mins', '30 mins', '45 mins', '1 hr']
              .map(
                (preset) =>
                  `<button class="tag-suggest-btn" data-action="set-cook-time" data-time="${preset}" type="button">${preset}</button>`,
              )
              .join('')}
          </div>
        </div>
      </section>

      <section class="detail-section">
        <div class="section-bar" style="margin-bottom:12px;">
          <h3 style="margin:0; font-size:1.08rem;">Ingredients</h3>
          <div class="ing-header-actions">
            ${
              ingredients.length > 0
                ? `<button
                    class="ing-pill-btn ${Number(draft.ingredientScale || 1) !== 1 ? 'active' : ''}"
                    data-action="cycle-ingredient-scale"
                    type="button"
                    title="Scale ingredient quantities"
                  >${Number(draft.ingredientScale || 1) === 1 ? 'Scale' : `Scale &bull; ${draft.ingredientScale}x`}</button>`
                : ''
            }
            <button
              class="ing-pill-btn ${draft.editingIngredients ? 'active' : ''}"
              data-action="toggle-edit-ingredients"
              type="button"
            >${draft.editingIngredients ? 'Done' : ingredients.length > 0 ? 'Edit' : '+ Add'}</button>
          </div>
        </div>

        ${
          recipe.url || draft.notes.trim()
            ? `<div style="margin-bottom: 12px;">
                <button
                  class="btn btn-brass btn-sm btn-full"
                  data-action="extract-recipe-ingredients"
                  type="button"
                  ${extractState.loading ? 'disabled' : ''}
                >
                  ${
                    extractState.loading
                      ? '<span class="spinner"></span> Pulling Ingredients from Video...'
                      : ingredients.length > 0
                        ? '&#10024; Re-extract Ingredients from Video'
                        : '&#10024; Pull Ingredients from Video'
                  }
                </button>
                ${
                  extractState.notice
                    ? `<p class="card-notes" style="margin-top:8px; color:var(--amber-warn); font-weight:600;">${escapeHtml(extractState.notice)}</p>`
                    : ''
                }
              </div>`
            : ''
        }

        ${
          ingredients.length === 0
            ? `<p class="card-notes" style="margin-bottom:10px;">No ingredients listed yet. Tap <strong>Pull Ingredients from Video</strong> above or <strong>+ Add</strong> manually.</p>`
            : draft.editingIngredients
              ? `
                ${ingredients
                  .map(
                    (ing, idx) => `
                  <div class="editor-row" data-ing-index="${idx}">
                    <input
                      class="input"
                      type="text"
                      data-ing-field="name"
                      data-index="${idx}"
                      value="${escapeHtml(ing.name)}"
                      placeholder="Ingredient"
                      aria-label="Ingredient name"
                    />
                    <input
                      class="input"
                      type="text"
                      data-ing-field="quantity"
                      data-index="${idx}"
                      value="${escapeHtml(ing.quantity)}"
                      placeholder="Qty"
                      aria-label="Ingredient quantity"
                    />
                    <input
                      class="input"
                      type="text"
                      data-ing-field="unit"
                      data-index="${idx}"
                      value="${escapeHtml(ing.unit)}"
                      placeholder="Unit"
                      aria-label="Ingredient unit"
                    />
                    <button
                      class="icon-circle-btn danger"
                      data-action="remove-detail-ingredient"
                      data-index="${idx}"
                      type="button"
                      aria-label="Remove ingredient"
                    >&times;</button>
                  </div>
                `,
                  )
                  .join('')}
                <button class="btn btn-outline btn-sm btn-full" data-action="add-detail-ingredient" type="button" style="margin-top:4px;">+ Add Ingredient Row</button>
              `
              : `
                <div class="ing-checklist-card">
                  ${ingredients
                    .map((ing, idx) => {
                      const scale = Number(draft.ingredientScale || 1);
                      const scaledQty = scaleQuantity(ing.quantity, scale);
                      const qtyUnit = [scaledQty, ing.unit].filter(Boolean).join(' ').trim();
                      const isChecked =
                        Array.isArray(draft.checkedIngredients) &&
                        draft.checkedIngredients.includes(idx);
                      const inPantry =
                        ing.name.trim() && isIngredientInPantry(ing.name, pantryItems);

                      return `
                        <div class="ing-checklist-row ${isChecked ? 'is-checked' : ''}">
                          <button
                            class="ing-check-circle ${isChecked ? 'checked' : ''}"
                            data-action="toggle-ingredient-check"
                            data-index="${idx}"
                            type="button"
                            aria-label="Toggle ${escapeHtml(ing.name || 'ingredient')}"
                          >${isChecked ? '&#10003;' : ''}</button>
                          <div
                            class="ing-row-text"
                            data-action="toggle-ingredient-check"
                            data-index="${idx}"
                          >
                            ${qtyUnit ? `<span class="ing-qty-accent">${escapeHtml(qtyUnit)}</span>` : ''}
                            <span class="ing-name-text">${escapeHtml(ing.name || 'Unnamed ingredient')}</span>
                            ${inPantry ? `<span class="ing-pantry-badge">In Pantry</span>` : ''}
                          </div>
                          <button
                            class="ing-row-action-btn"
                            data-action="edit-ingredient-row"
                            data-index="${idx}"
                            type="button"
                            aria-label="Edit ${escapeHtml(ing.name || 'ingredient')}"
                            title="Edit ingredient"
                          >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                              <polyline points="17 1 21 5 17 9" />
                              <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                              <polyline points="7 23 3 19 7 15" />
                              <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                            </svg>
                          </button>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
                <button class="btn btn-outline btn-sm btn-full" data-action="add-detail-ingredient" type="button" style="margin-top:10px;">+ Add Ingredient</button>
              `
        }

        <div style="margin-top: 12px; padding-top: 12px; border-top: 1px dashed var(--cream-border);">
          <button
            class="btn btn-seafoam btn-full"
            data-action="add-missing-to-shopping"
            type="button"
            ${validIngredients.length === 0 ? 'disabled' : ''}
          >
            Add Ingredients to Shopping List${missingCount > 0 ? ` (${missingCount} needed)` : ''}
          </button>
          ${
            validIngredients.length > 0
              ? `<p class="card-notes" style="margin-top:6px; text-align:center;">
                  ${alreadyInPantryCount} already in Pantry (will be skipped) &bull; ${missingCount} to add
                </p>`
              : ''
          }
        </div>
      </section>

      <section class="detail-section">
        <div class="section-bar" style="margin-bottom:10px;">
          <h3 style="margin:0;">Step-by-Step Instructions</h3>
          <button class="btn btn-outline btn-sm" data-action="add-detail-step" type="button">+ Add Step</button>
        </div>

        ${
          instructions.length === 0
            ? `<p class="card-notes">No steps yet. Tap "+ Add Step" to record the method.</p>`
            : instructions
                .map(
                  (stepText, idx) => `
              <div class="step-row">
                <span class="step-num">${idx + 1}</span>
                <textarea
                  class="textarea"
                  style="min-height:60px;"
                  data-step-index="${idx}"
                  placeholder="Describe step ${idx + 1}..."
                >${escapeHtml(stepText)}</textarea>
                <button
                  class="icon-circle-btn danger"
                  data-action="remove-detail-step"
                  data-index="${idx}"
                  type="button"
                  aria-label="Remove step"
                >&times;</button>
              </div>
            `,
                )
                .join('')
        }
      </section>

      <button class="btn btn-brass btn-full" data-action="save-detail" type="button">
        Save Changes to Galley
      </button>
    </div>
  `;
}


function renderStarsText(rating) {
  if (!rating) return '<span class="card-notes">Unrated</span>';
  const filled = '&#9733;'.repeat(rating);
  const empty = '&#9734;'.repeat(5 - rating);
  return `<span class="star-display" aria-label="${rating} out of 5 stars">${filled}${empty}</span>`;
}

export function renderFavouritesView(container, state) {
  const favourites = state.recipes.filter((r) => r.is_favourite);

  if (state.loading && favourites.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="spinner" style="margin: 0 auto 12px;"></div>
        <p>Checking the Captain's favourites...</p>
      </div>
    `;
    return;
  }

  if (favourites.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
        </div>
        <h3>No Favourites Yet</h3>
        <p>Tap the heart on any recipe in All Recipes or save an AI Galley suggestion to build your personal recipe book.</p>
        <button class="btn btn-brass" data-action="switch-tab" data-tab="videos" type="button">Browse All Recipes</button>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="section-bar">
      <h2 class="section-heading">Captain's Favourites (${favourites.length})</h2>
      <span class="card-notes">Tap a card to edit</span>
    </div>
    <div class="card-list">
      ${favourites
        .map((recipe) => {
          const tags = Array.isArray(recipe.tags) ? recipe.tags : [];
          const ingCount = Array.isArray(recipe.ingredients)
            ? recipe.ingredients.length
            : 0;
          const stepCount = Array.isArray(recipe.instructions)
            ? recipe.instructions.length
            : 0;
          const thumbUrl = getRecipeThumbnail(recipe);
          return `
            <article class="galley-card clickable" data-action="open-favourite-detail" data-id="${recipe.id}">
              <div class="galley-card-top">
                <span class="platform-pill ${platformBadgeClass(recipe.platform)}">${escapeHtml(recipe.platform || 'Web')}</span>
                <button
                  class="icon-circle-btn hearted"
                  data-action="toggle-favourite"
                  data-id="${recipe.id}"
                  type="button"
                  aria-label="Remove from Favourites"
                  title="Remove from Favourites"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                  </svg>
                </button>
              </div>

              ${
                thumbUrl
                  ? `<img class="fav-card-thumb" src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(recipe.title)}" loading="lazy" onerror="this.style.display='none'" />`
                  : ''
              }

              <h2 class="card-title">${escapeHtml(recipe.title)}</h2>
              ${recipe.notes ? `<p class="card-notes">${escapeHtml(recipe.notes)}</p>` : ''}

              <div class="fav-meta-row">
                ${renderStarsText(recipe.rating)}
                ${
                  recipe.cooking_time
                    ? `<span>&bull; &#9201; ${escapeHtml(recipe.cooking_time)}</span>`
                    : ''
                }
                ${
                  recipe.cooked_it
                    ? `<span class="cooked-pill">&#10003; Cooked it</span>`
                    : ''
                }
              </div>

              <div class="fav-meta-row">
                <span>${ingCount} ingredient${ingCount === 1 ? '' : 's'}</span>
                <span>&bull;</span>
                <span>${stepCount} step${stepCount === 1 ? '' : 's'}</span>
              </div>

              ${
                tags.length > 0
                  ? `<div class="tag-row">${tags
                      .map((t) => `<span class="tag-pill">#${escapeHtml(t)}</span>`)
                      .join('')}</div>`
                  : ''
              }
            </article>
          `;
        })
        .join('')}
    </div>
  `;
}

export function renderFavouriteDetailHtml(
  recipe,
  draft,
  pantryItems,
  activeTab = 'favourites',
  extractState = { loading: false, notice: '' },
) {
  const safeUrl = sanitizeExternalUrl(recipe.url);
  const thumbUrl =
    sanitizeExternalUrl(draft.thumbnail_url) || getRecipeThumbnail(recipe);
  const backLabel = activeTab === 'videos' ? 'All Recipes' : 'Favourites';
  const ingredients = Array.isArray(draft.ingredients) ? draft.ingredients : [];
  const instructions = Array.isArray(draft.instructions) ? draft.instructions : [];
  const validIngredients = ingredients.filter((ing) => ing.name.trim());
  const alreadyInPantryCount = validIngredients.filter((ing) =>
    isIngredientInPantry(ing.name, pantryItems),
  ).length;
  const missingCount = validIngredients.length - alreadyInPantryCount;

  return `
    <div class="detail-topbar">
      <button class="detail-back-btn" data-action="close-detail" type="button">
        &larr; ${backLabel}
      </button>
      <button id="detail-save-top" class="btn btn-brass btn-sm" data-action="save-detail" type="button">
        Save Changes
      </button>
    </div>

    <div class="detail-body">
      <section class="detail-section">
        <div class="galley-card-top">
          <span class="platform-pill ${platformBadgeClass(recipe.platform)}">${escapeHtml(recipe.platform || 'Web')}</span>
          ${
            safeUrl
              ? `<a class="btn btn-navy btn-sm" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">Watch Video &#8599;</a>`
              : ''
          }
        </div>
        ${
          thumbUrl
            ? `<img class="detail-hero-thumb" src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(recipe.title)}" onerror="this.style.display='none'" />`
            : ''
        }
        <h2 class="card-title" style="font-size:1.38rem; margin-top:10px;">${escapeHtml(recipe.title)}</h2>
        ${
          Array.isArray(recipe.tags) && recipe.tags.length > 0
            ? `<div class="tag-row">${recipe.tags
                .map((t) => `<span class="tag-pill">#${escapeHtml(t)}</span>`)
                .join('')}</div>`
            : ''
        }
        <div class="field" style="margin-top:12px;">
          <label class="field-label" for="detail-notes-input">Notes</label>
          <textarea id="detail-notes-input" class="textarea" data-detail-field="notes" placeholder="Recipe notes, substitutions, or serving ideas...">${escapeHtml(draft.notes)}</textarea>
        </div>
      </section>

      <section class="detail-section">
        <h3>Galley Log</h3>
        <div class="field">
          <span class="field-label">Rating (1 to 5 Stars)</span>
          <div class="star-picker" role="group" aria-label="Recipe rating">
            ${[1, 2, 3, 4, 5]
              .map(
                (star) => `
              <button
                class="star-btn ${Number(draft.rating) >= star ? 'filled' : ''}"
                data-action="set-detail-rating"
                data-rating="${star}"
                type="button"
                aria-label="Rate ${star} star${star > 1 ? 's' : ''}"
              >${Number(draft.rating) >= star ? '&#9733;' : '&#9734;'}</button>
            `,
              )
              .join('')}
            ${
              draft.rating
                ? `<button class="btn btn-outline btn-sm" data-action="set-detail-rating" data-rating="0" type="button" style="margin-left:auto;">Clear</button>`
                : ''
            }
          </div>
        </div>

        <div class="field">
          <label class="cooked-toggle-label">
            <input
              id="detail-cooked-checkbox"
              class="galley-checkbox"
              type="checkbox"
              data-action="toggle-detail-cooked"
              ${draft.cooked_it ? 'checked' : ''}
            />
            <span>Cooked it!</span>
          </label>
        </div>

        <div class="field">
          <label class="field-label" for="detail-cook-time">Cooking Time</label>
          <input
            id="detail-cook-time"
            class="input"
            type="text"
            data-detail-field="cooking_time"
            value="${escapeHtml(draft.cooking_time)}"
            placeholder="e.g. 25 mins"
          />
          <div class="suggested-tags-row">
            ${['15 mins', '30 mins', '45 mins', '1 hr']
              .map(
                (preset) =>
                  `<button class="tag-suggest-btn" data-action="set-cook-time" data-time="${preset}" type="button">${preset}</button>`,
              )
              .join('')}
          </div>
        </div>
      </section>

      <section class="detail-section">
        <div class="section-bar" style="margin-bottom:12px;">
          <h3 style="margin:0; font-size:1.08rem;">Ingredients</h3>
          <div class="ing-header-actions">
            ${
              ingredients.length > 0
                ? `<button
                    class="ing-pill-btn ${Number(draft.ingredientScale || 1) !== 1 ? 'active' : ''}"
                    data-action="cycle-ingredient-scale"
                    type="button"
                    title="Scale ingredient quantities"
                  >${Number(draft.ingredientScale || 1) === 1 ? 'Scale' : `Scale &bull; ${draft.ingredientScale}x`}</button>`
                : ''
            }
            <button
              class="ing-pill-btn ${draft.editingIngredients ? 'active' : ''}"
              data-action="toggle-edit-ingredients"
              type="button"
            >${draft.editingIngredients ? 'Done' : ingredients.length > 0 ? 'Edit' : '+ Add'}</button>
          </div>
        </div>

        ${
          recipe.url || draft.notes.trim()
            ? `<div style="margin-bottom: 12px;">
                <button
                  class="btn btn-brass btn-sm btn-full"
                  data-action="extract-recipe-ingredients"
                  type="button"
                  ${extractState.loading ? 'disabled' : ''}
                >
                  ${
                    extractState.loading
                      ? '<span class="spinner"></span> Pulling Ingredients from Video...'
                      : ingredients.length > 0
                        ? '&#10024; Re-extract Ingredients from Video'
                        : '&#10024; Pull Ingredients from Video'
                  }
                </button>
                ${
                  extractState.notice
                    ? `<p class="card-notes" style="margin-top:8px; color:var(--amber-warn); font-weight:600;">${escapeHtml(extractState.notice)}</p>`
                    : ''
                }
              </div>`
            : ''
        }

        ${
          ingredients.length === 0
            ? `<p class="card-notes" style="margin-bottom:10px;">No ingredients listed yet. Tap <strong>Pull Ingredients from Video</strong> above or <strong>+ Add</strong> manually.</p>`
            : draft.editingIngredients
              ? `
                ${ingredients
                  .map(
                    (ing, idx) => `
                  <div class="editor-row" data-ing-index="${idx}">
                    <input
                      class="input"
                      type="text"
                      data-ing-field="name"
                      data-index="${idx}"
                      value="${escapeHtml(ing.name)}"
                      placeholder="Ingredient"
                      aria-label="Ingredient name"
                    />
                    <input
                      class="input"
                      type="text"
                      data-ing-field="quantity"
                      data-index="${idx}"
                      value="${escapeHtml(ing.quantity)}"
                      placeholder="Qty"
                      aria-label="Ingredient quantity"
                    />
                    <input
                      class="input"
                      type="text"
                      data-ing-field="unit"
                      data-index="${idx}"
                      value="${escapeHtml(ing.unit)}"
                      placeholder="Unit"
                      aria-label="Ingredient unit"
                    />
                    <button
                      class="icon-circle-btn danger"
                      data-action="remove-detail-ingredient"
                      data-index="${idx}"
                      type="button"
                      aria-label="Remove ingredient"
                    >&times;</button>
                  </div>
                `,
                  )
                  .join('')}
                <button class="btn btn-outline btn-sm btn-full" data-action="add-detail-ingredient" type="button" style="margin-top:4px;">+ Add Ingredient Row</button>
              `
              : `
                <div class="ing-checklist-card">
                  ${ingredients
                    .map((ing, idx) => {
                      const scale = Number(draft.ingredientScale || 1);
                      const scaledQty = scaleQuantity(ing.quantity, scale);
                      const qtyUnit = [scaledQty, ing.unit].filter(Boolean).join(' ').trim();
                      const isChecked =
                        Array.isArray(draft.checkedIngredients) &&
                        draft.checkedIngredients.includes(idx);
                      const inPantry =
                        ing.name.trim() && isIngredientInPantry(ing.name, pantryItems);

                      return `
                        <div class="ing-checklist-row ${isChecked ? 'is-checked' : ''}">
                          <button
                            class="ing-check-circle ${isChecked ? 'checked' : ''}"
                            data-action="toggle-ingredient-check"
                            data-index="${idx}"
                            type="button"
                            aria-label="Toggle ${escapeHtml(ing.name || 'ingredient')}"
                          >${isChecked ? '&#10003;' : ''}</button>
                          <div
                            class="ing-row-text"
                            data-action="toggle-ingredient-check"
                            data-index="${idx}"
                          >
                            ${qtyUnit ? `<span class="ing-qty-accent">${escapeHtml(qtyUnit)}</span>` : ''}
                            <span class="ing-name-text">${escapeHtml(ing.name || 'Unnamed ingredient')}</span>
                            ${inPantry ? `<span class="ing-pantry-badge">In Pantry</span>` : ''}
                          </div>
                          <button
                            class="ing-row-action-btn"
                            data-action="edit-ingredient-row"
                            data-index="${idx}"
                            type="button"
                            aria-label="Edit ${escapeHtml(ing.name || 'ingredient')}"
                            title="Edit ingredient"
                          >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                              <polyline points="17 1 21 5 17 9" />
                              <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                              <polyline points="7 23 3 19 7 15" />
                              <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                            </svg>
                          </button>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
                <button class="btn btn-outline btn-sm btn-full" data-action="add-detail-ingredient" type="button" style="margin-top:10px;">+ Add Ingredient</button>
              `
        }

        <div style="margin-top: 12px; padding-top: 12px; border-top: 1px dashed var(--cream-border);">
          <button
            class="btn btn-seafoam btn-full"
            data-action="add-missing-to-shopping"
            type="button"
            ${validIngredients.length === 0 ? 'disabled' : ''}
          >
            Add Ingredients to Shopping List${missingCount > 0 ? ` (${missingCount} needed)` : ''}
          </button>
          ${
            validIngredients.length > 0
              ? `<p class="card-notes" style="margin-top:6px; text-align:center;">
                  ${alreadyInPantryCount} already in Pantry (will be skipped) &bull; ${missingCount} to add
                </p>`
              : ''
          }
        </div>
      </section>

      <section class="detail-section">
        <div class="section-bar" style="margin-bottom:10px;">
          <h3 style="margin:0;">Step-by-Step Instructions</h3>
          <button class="btn btn-outline btn-sm" data-action="add-detail-step" type="button">+ Add Step</button>
        </div>

        ${
          instructions.length === 0
            ? `<p class="card-notes">No steps yet. Tap "+ Add Step" to record the method.</p>`
            : instructions
                .map(
                  (stepText, idx) => `
              <div class="step-row">
                <span class="step-num">${idx + 1}</span>
                <textarea
                  class="textarea"
                  style="min-height:60px;"
                  data-step-index="${idx}"
                  placeholder="Describe step ${idx + 1}..."
                >${escapeHtml(stepText)}</textarea>
                <button
                  class="icon-circle-btn danger"
                  data-action="remove-detail-step"
                  data-index="${idx}"
                  type="button"
                  aria-label="Remove step"
                >&times;</button>
              </div>
            `,
                )
                .join('')
        }
      </section>

      <button class="btn btn-brass btn-full" data-action="save-detail" type="button">
        Save Changes to Galley
      </button>
    </div>
  `;
}

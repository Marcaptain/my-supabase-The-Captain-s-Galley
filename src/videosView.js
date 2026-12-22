import {
  escapeHtml,
  sanitizeExternalUrl,
  detectPlatform,
  getRecipeThumbnail,
} from '../utils.js';import {
  escapeHtml,
  sanitizeExternalUrl,
  detectPlatform,
  getRecipeThumbnail,
} from '../utils.js';

export function renderVideosView(container, state) {
  const allRecipes = state.recipes.filter(
    (r) => r.source_type === 'video' || Boolean(r.url),
  );

  const allTags = Array.from(
    new Set(
      allRecipes.flatMap((r) => (Array.isArray(r.tags) ? r.tags : [])),
    ),
  ).sort((a, b) => a.localeCompare(b));

  const q = state.videoSearch.trim().toLowerCase();
  const activeTag = state.videoTagFilter;

  const filtered = allRecipes.filter((r) => {
    const matchesTag =
      !activeTag || (Array.isArray(r.tags) && r.tags.includes(activeTag));
    if (!matchesTag) return false;
    if (!q) return true;
    const ingNames = Array.isArray(r.ingredients)
      ? r.ingredients.map((i) => i?.name || '')
      : [];
    const haystack = [
      r.title,
      r.platform,
      r.notes,
      ...ingNames,
      ...(Array.isArray(r.tags) ? r.tags : []),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  const searchHtml = `
    <div class="search-box">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
      <input
        id="video-search-input"
        class="search-input"
        type="search"
        placeholder="Recipes, Ingredients, and Tags"
        value="${escapeHtml(state.videoSearch)}"
        aria-label="Search All Recipes"
      />
      ${
        state.videoSearch
          ? `<button id="video-search-clear" class="search-clear-btn" type="button" aria-label="Clear search">&times;</button>`
          : ''
      }
    </div>
  `;

  const tagsHtml =
    allTags.length > 0
      ? `
    <div class="tag-filter-row" role="group" aria-label="Filter recipes by tag">
      <button class="filter-chip ${!activeTag ? 'active' : ''}" data-action="filter-video-tag" data-tag="" type="button">
        All (${allRecipes.length})
      </button>
      ${allTags
        .map(
          (tag) => `
        <button class="filter-chip ${activeTag === tag ? 'active' : ''}" data-action="filter-video-tag" data-tag="${escapeHtml(tag)}" type="button">
          #${escapeHtml(tag)}
        </button>
      `,
        )
        .join('')}
    </div>
  `
      : '';

  let listHtml = '';
  if (state.loading && allRecipes.length === 0) {
    listHtml = `
      <div class="empty-state">
        <div class="spinner" style="margin: 0 auto 12px;"></div>
        <p>Loading All Recipes...</p>
      </div>
    `;
  } else if (allRecipes.length === 0) {
    listHtml = `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="2.5" y="4.5" width="19" height="15" rx="3" />
            <polygon points="10 9 16 12 10 15 10 9" fill="currentColor" stroke="none" />
          </svg>
        </div>
        <h3>All Recipes Is Empty</h3>
        <p>Save recipe clips from TikTok, Instagram, YouTube, and more to build your visual recipe gallery.</p>
        <button class="btn btn-brass" data-action="open-add-video" type="button">+ Add First Recipe</button>
      </div>
    `;
  } else if (filtered.length === 0) {
    listHtml = `
      <div class="empty-state">
        <h3>No Matching Recipes</h3>
        <p>Try clearing your search or choosing a different tag filter.</p>
        <button class="btn btn-outline" data-action="reset-video-filters" type="button">Clear Filters</button>
      </div>
    `;
  } else {
    listHtml = `<div class="recipe-thumb-grid">${filtered
      .map((recipe) => {
        const safeUrl = sanitizeExternalUrl(recipe.url);
        const platform = recipe.platform || detectPlatform(recipe.url);
        const tags = Array.isArray(recipe.tags) ? recipe.tags : [];
        const thumbUrl = getRecipeThumbnail(recipe);
        const visibleTags = tags.slice(0, 2);
        const extraTagCount = tags.length - visibleTags.length;

        return `
          <article
            class="recipe-thumb-card"
            data-action="open-favourite-detail"
            data-id="${recipe.id}"
            data-recipe-id="${recipe.id}"
          >
            <div class="thumb-fallback-art" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="24" cy="24" r="18" />
                <circle cx="24" cy="24" r="5" />
                <path d="M24 6v7M24 35v7M6 24h7M35 24h7" />
              </svg>
            </div>
            ${
              thumbUrl
                ? `<img
                    class="thumb-card-img"
                    src="${escapeHtml(thumbUrl)}"
                    alt="${escapeHtml(recipe.title)}"
                    loading="lazy"
                    onerror="this.style.display='none'"
                  />`
                : ''
            }
            <div class="thumb-card-scrim" aria-hidden="true"></div>
            <div class="thumb-card-overlay">
              <div class="thumb-card-top">
                <h2 class="thumb-card-title">${escapeHtml(recipe.title)}</h2>
                <div class="thumb-card-actions">
                  <button
                    class="thumb-icon-btn ${recipe.is_favourite ? 'hearted' : ''}"
                    data-action="toggle-favourite"
                    data-id="${recipe.id}"
                    type="button"
                    aria-label="${recipe.is_favourite ? 'Remove from Favourites' : 'Mark as Favourite'}"
                    title="${recipe.is_favourite ? 'Remove from Favourites' : 'Mark as Favourite'}"
                  >
                    <svg viewBox="0 0 24 24" fill="${recipe.is_favourite ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                    </svg>
                  </button>
                  <button
                    class="thumb-icon-btn danger"
                    data-action="confirm-delete-recipe"
                    data-id="${recipe.id}"
                    type="button"
                    aria-label="Delete recipe"
                    title="Delete recipe"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                      <path d="M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                    </svg>
                  </button>
                </div>
              </div>

              <div class="thumb-card-bottom">
                ${
                  visibleTags.length > 0
                    ? `<div class="thumb-tags-row">
                        ${visibleTags
                          .map(
                            (t) =>
                              `<span class="thumb-tag-pill">#${escapeHtml(t)}</span>`,
                          )
                          .join('')}
                        ${
                          extraTagCount > 0
                            ? `<span class="thumb-tag-pill">+${extraTagCount}</span>`
                            : ''
                        }
                      </div>`
                    : ''
                }
                <div class="thumb-meta-pill">
                  <span class="thumb-meta-left">
                    <span>${escapeHtml(platform)}</span>
                    ${
                      recipe.cooking_time
                        ? `<span>&bull; ${escapeHtml(recipe.cooking_time)}</span>`
                        : ''
                    }
                  </span>
                  ${
                    safeUrl
                      ? `<a
                          class="thumb-open-link"
                          href="${escapeHtml(safeUrl)}"
                          target="_blank"
                          rel="noopener noreferrer"
                          onclick="event.stopPropagation()"
                        >Open &#8599;</a>`
                      : ''
                  }
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join('')}</div>`;
  }

  container.innerHTML = `${searchHtml}${tagsHtml}${listHtml}`;
}

export function renderAddVideoModalHtml() {
  const quickTags = ['dinner', 'lunch', 'breakfast', 'vegan', 'quick', 'seafood', 'pasta', 'dessert'];
  return `
    <div class="modal-header">
      <h2 class="modal-title">Add to All Recipes</h2>
      <button class="close-btn" data-action="close-modal" type="button" aria-label="Close">&times;</button>
    </div>
    <form id="add-video-form">
      <div class="field">
        <label class="field-label" for="video-url-input">Video Link *</label>
        <div style="display:flex; gap:8px;">
          <input
            id="video-url-input"
            class="input"
            name="url"
            type="url"
            required
            placeholder="https://www.tiktok.com/@chef/video/..."
          />
          <button
            id="fetch-preview-btn"
            class="btn btn-outline btn-sm"
            data-action="fetch-video-preview"
            type="button"
            style="flex-shrink:0;"
          >Fetch Photo</button>
        </div>
        <div id="detected-platform-preview" class="card-notes" style="margin-top:4px;">
          Platform: <span class="platform-pill">Web</span>
        </div>
        <input id="video-thumb-input" name="thumbnail_url" type="hidden" />
        <div id="video-thumb-preview" class="modal-thumb-preview hidden"></div>
      </div>

      <div class="field">
        <label class="field-label" for="video-title-input">Recipe Title *</label>
        <input
          id="video-title-input"
          class="input"
          name="title"
          type="text"
          required
          placeholder="e.g. Garlic Butter Mussels"
        />
      </div>

      <div class="field">
        <label class="field-label" for="video-notes-input">Notes (optional)</label>
        <textarea
          id="video-notes-input"
          class="textarea"
          name="notes"
          placeholder="Creator tips, swaps, or why you saved it..."
        ></textarea>
      </div>

      <div class="field">
        <label class="field-label" for="video-tags-input">Tags (optional, comma-separated)</label>
        <input
          id="video-tags-input"
          class="input"
          name="tags"
          type="text"
          placeholder="dinner, vegan, 20-mins"
        />
        <div class="suggested-tags-row">
          ${quickTags
            .map(
              (tag) =>
                `<button class="tag-suggest-btn" data-action="append-video-tag" data-tag="${tag}" type="button">+ ${tag}</button>`,
            )
            .join('')}
        </div>
      </div>

      <div class="field" style="margin-top: 12px;">
        <label class="cooked-toggle-label" style="font-size:0.86rem; padding:9px 12px;">
          <input
            class="galley-checkbox"
            name="auto_extract"
            type="checkbox"
            checked
          />
          <span>&#10024; Auto-pull ingredients from video after saving</span>
        </label>
      </div>

      <div style="margin-top: 16px; display:flex; gap:10px;">
        <button class="btn btn-outline" data-action="close-modal" type="button" style="flex:1;">Cancel</button>
        <button id="save-video-submit" class="btn btn-brass" type="submit" style="flex:1.6;">Save Recipe</button>
      </div>
    </form>
  `;
}


export function renderVideosView(container, state) {
  const allRecipes = state.recipes.filter(
    (r) => r.source_type === 'video' || Boolean(r.url),
  );

  const allTags = Array.from(
    new Set(
      allRecipes.flatMap((r) => (Array.isArray(r.tags) ? r.tags : [])),
    ),
  ).sort((a, b) => a.localeCompare(b));

  const q = state.videoSearch.trim().toLowerCase();
  const activeTag = state.videoTagFilter;

  const filtered = allRecipes.filter((r) => {
    const matchesTag =
      !activeTag || (Array.isArray(r.tags) && r.tags.includes(activeTag));
    if (!matchesTag) return false;
    if (!q) return true;
    const ingNames = Array.isArray(r.ingredients)
      ? r.ingredients.map((i) => i?.name || '')
      : [];
    const haystack = [
      r.title,
      r.platform,
      r.notes,
      ...ingNames,
      ...(Array.isArray(r.tags) ? r.tags : []),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  const searchHtml = `
    <div class="search-box">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
      <input
        id="video-search-input"
        class="search-input"
        type="search"
        placeholder="Recipes, Ingredients, and Tags"
        value="${escapeHtml(state.videoSearch)}"
        aria-label="Search All Recipes"
      />
      ${
        state.videoSearch
          ? `<button id="video-search-clear" class="search-clear-btn" type="button" aria-label="Clear search">&times;</button>`
          : ''
      }
    </div>
  `;

  const tagsHtml =
    allTags.length > 0
      ? `
    <div class="tag-filter-row" role="group" aria-label="Filter recipes by tag">
      <button class="filter-chip ${!activeTag ? 'active' : ''}" data-action="filter-video-tag" data-tag="" type="button">
        All (${allRecipes.length})
      </button>
      ${allTags
        .map(
          (tag) => `
        <button class="filter-chip ${activeTag === tag ? 'active' : ''}" data-action="filter-video-tag" data-tag="${escapeHtml(tag)}" type="button">
          #${escapeHtml(tag)}
        </button>
      `,
        )
        .join('')}
    </div>
  `
      : '';

  let listHtml = '';
  if (state.loading && allRecipes.length === 0) {
    listHtml = `
      <div class="empty-state">
        <div class="spinner" style="margin: 0 auto 12px;"></div>
        <p>Loading All Recipes...</p>
      </div>
    `;
  } else if (allRecipes.length === 0) {
    listHtml = `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="2.5" y="4.5" width="19" height="15" rx="3" />
            <polygon points="10 9 16 12 10 15 10 9" fill="currentColor" stroke="none" />
          </svg>
        </div>
        <h3>All Recipes Is Empty</h3>
        <p>Save recipe clips from TikTok, Instagram, YouTube, and more to build your visual recipe gallery.</p>
        <button class="btn btn-brass" data-action="open-add-video" type="button">+ Add First Recipe</button>
      </div>
    `;
  } else if (filtered.length === 0) {
    listHtml = `
      <div class="empty-state">
        <h3>No Matching Recipes</h3>
        <p>Try clearing your search or choosing a different tag filter.</p>
        <button class="btn btn-outline" data-action="reset-video-filters" type="button">Clear Filters</button>
      </div>
    `;
  } else {
    listHtml = `<div class="recipe-thumb-grid">${filtered
      .map((recipe) => {
        const safeUrl = sanitizeExternalUrl(recipe.url);
        const platform = recipe.platform || detectPlatform(recipe.url);
        const tags = Array.isArray(recipe.tags) ? recipe.tags : [];
        const thumbUrl = getRecipeThumbnail(recipe);
        const visibleTags = tags.slice(0, 2);
        const extraTagCount = tags.length - visibleTags.length;

        return `
          <article
            class="recipe-thumb-card"
            data-action="open-favourite-detail"
            data-id="${recipe.id}"
            data-recipe-id="${recipe.id}"
          >
            <div class="thumb-fallback-art" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="24" cy="24" r="18" />
                <circle cx="24" cy="24" r="5" />
                <path d="M24 6v7M24 35v7M6 24h7M35 24h7" />
              </svg>
            </div>
            ${
              thumbUrl
                ? `<img
                    class="thumb-card-img"
                    src="${escapeHtml(thumbUrl)}"
                    alt="${escapeHtml(recipe.title)}"
                    loading="lazy"
                    onerror="this.style.display='none'"
                  />`
                : ''
            }
            <div class="thumb-card-scrim" aria-hidden="true"></div>
            <div class="thumb-card-overlay">
              <div class="thumb-card-top">
                <h2 class="thumb-card-title">${escapeHtml(recipe.title)}</h2>
                <div class="thumb-card-actions">
                  <button
                    class="thumb-icon-btn ${recipe.is_favourite ? 'hearted' : ''}"
                    data-action="toggle-favourite"
                    data-id="${recipe.id}"
                    type="button"
                    aria-label="${recipe.is_favourite ? 'Remove from Favourites' : 'Mark as Favourite'}"
                    title="${recipe.is_favourite ? 'Remove from Favourites' : 'Mark as Favourite'}"
                  >
                    <svg viewBox="0 0 24 24" fill="${recipe.is_favourite ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                    </svg>
                  </button>
                  <button
                    class="thumb-icon-btn danger"
                    data-action="confirm-delete-recipe"
                    data-id="${recipe.id}"
                    type="button"
                    aria-label="Delete recipe"
                    title="Delete recipe"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                      <path d="M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                    </svg>
                  </button>
                </div>
              </div>

              <div class="thumb-card-bottom">
                ${
                  visibleTags.length > 0
                    ? `<div class="thumb-tags-row">
                        ${visibleTags
                          .map(
                            (t) =>
                              `<span class="thumb-tag-pill">#${escapeHtml(t)}</span>`,
                          )
                          .join('')}
                        ${
                          extraTagCount > 0
                            ? `<span class="thumb-tag-pill">+${extraTagCount}</span>`
                            : ''
                        }
                      </div>`
                    : ''
                }
                <div class="thumb-meta-pill">
                  <span class="thumb-meta-left">
                    <span>${escapeHtml(platform)}</span>
                    ${
                      recipe.cooking_time
                        ? `<span>&bull; ${escapeHtml(recipe.cooking_time)}</span>`
                        : ''
                    }
                  </span>
                  ${
                    safeUrl
                      ? `<a
                          class="thumb-open-link"
                          href="${escapeHtml(safeUrl)}"
                          target="_blank"
                          rel="noopener noreferrer"
                          onclick="event.stopPropagation()"
                        >Open &#8599;</a>`
                      : ''
                  }
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join('')}</div>`;
  }

  container.innerHTML = `${searchHtml}${tagsHtml}${listHtml}`;
}

export function renderAddVideoModalHtml() {
  const quickTags = ['dinner', 'lunch', 'breakfast', 'vegan', 'quick', 'seafood', 'pasta', 'dessert'];
  return `
    <div class="modal-header">
      <h2 class="modal-title">Add to All Recipes</h2>
      <button class="close-btn" data-action="close-modal" type="button" aria-label="Close">&times;</button>
    </div>
    <form id="add-video-form">
      <div class="field">
        <label class="field-label" for="video-url-input">Video Link *</label>
        <div style="display:flex; gap:8px;">
          <input
            id="video-url-input"
            class="input"
            name="url"
            type="url"
            required
            placeholder="https://www.tiktok.com/@chef/video/..."
          />
          <button
            id="fetch-preview-btn"
            class="btn btn-outline btn-sm"
            data-action="fetch-video-preview"
            type="button"
            style="flex-shrink:0;"
          >Fetch Photo</button>
        </div>
        <div id="detected-platform-preview" class="card-notes" style="margin-top:4px;">
          Platform: <span class="platform-pill">Web</span>
        </div>
        <input id="video-thumb-input" name="thumbnail_url" type="hidden" />
        <div id="video-thumb-preview" class="modal-thumb-preview hidden"></div>
      </div>

      <div class="field">
        <label class="field-label" for="video-title-input">Recipe Title *</label>
        <input
          id="video-title-input"
          class="input"
          name="title"
          type="text"
          required
          placeholder="e.g. Garlic Butter Mussels"
        />
      </div>

      <div class="field">
        <label class="field-label" for="video-notes-input">Notes (optional)</label>
        <textarea
          id="video-notes-input"
          class="textarea"
          name="notes"
          placeholder="Creator tips, swaps, or why you saved it..."
        ></textarea>
      </div>

      <div class="field">
        <label class="field-label" for="video-tags-input">Tags (optional, comma-separated)</label>
        <input
          id="video-tags-input"
          class="input"
          name="tags"
          type="text"
          placeholder="dinner, vegan, 20-mins"
        />
        <div class="suggested-tags-row">
          ${quickTags
            .map(
              (tag) =>
                `<button class="tag-suggest-btn" data-action="append-video-tag" data-tag="${tag}" type="button">+ ${tag}</button>`,
            )
            .join('')}
        </div>
      </div>

      <div class="field" style="margin-top: 12px;">
        <label class="cooked-toggle-label" style="font-size:0.86rem; padding:9px 12px;">
          <input
            class="galley-checkbox"
            name="auto_extract"
            type="checkbox"
            checked
          />
          <span>&#10024; Auto-pull ingredients from video after saving</span>
        </label>
      </div>

      <div style="margin-top: 16px; display:flex; gap:10px;">
        <button class="btn btn-outline" data-action="close-modal" type="button" style="flex:1;">Cancel</button>
        <button id="save-video-submit" class="btn btn-brass" type="submit" style="flex:1.6;">Save Recipe</button>
      </div>
    </form>
  `;
}

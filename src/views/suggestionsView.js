import { escapeHtml, isIngredientInPantry } from '../utils.js';

export function renderSuggestionsView(container, state) {
  const favCount = state.recipes.filter((r) => r.is_favourite).length;
  const pantryCount = state.pantry.length;

  const heroHtml = `
    <div class="suggestions-hero">
      <h2>Ship's AI Galley Compass</h2>
      <p>Chart 5 tailored recipe ideas inspired by your Favourite dishes and whatever's currently stocked in your Pantry.</p>
      <div class="context-stats">
        <div class="context-stat">
          <strong>${favCount}</strong>
          Favourite${favCount === 1 ? '' : 's'}
        </div>
        <div class="context-stat">
          <strong>${pantryCount}</strong>
          Pantry Item${pantryCount === 1 ? '' : 's'}
        </div>
      </div>
      <button
        id="suggest-recipes-btn"
        class="btn btn-brass btn-full"
        data-action="fetch-suggestions"
        type="button"
        ${state.suggestionsLoading ? 'disabled' : ''}
      >
        ${
          state.suggestionsLoading
            ? '<span class="spinner"></span> Charting 5 Galley Recipes...'
            : '&#10024; Suggest recipes'
        }
      </button>
    </div>
  `;

  let bodyHtml = '';

  if (state.suggestionsError) {
    bodyHtml = `
      <div class="auth-banner" style="margin:0;">
        <strong>Could not fetch suggestions:</strong> ${escapeHtml(state.suggestionsError)}
      </div>
    `;
  } else if (state.suggestions.length === 0 && !state.suggestionsLoading) {
    bodyHtml = `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="9" />
            <polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5" fill="currentColor" stroke="none" />
          </svg>
        </div>
        <h3>Ready to Set Sail</h3>
        <p>Tap <strong>Suggest recipes</strong> above to ask Gemini for 5 similar recipe ideas using your Pantry items.</p>
      </div>
    `;
  } else if (state.suggestions.length > 0) {
    bodyHtml = `
      <div class="card-list">
        ${state.suggestions
          .map((item, idx) => {
            const ingredients = Array.isArray(item.ingredients) ? item.ingredients : [];
            const aiMatches = new Set(
              (item.already_in_pantry ?? []).map((x) => String(x).toLowerCase()),
            );

            const matchedIngs = ingredients.filter(
              (ing) =>
                aiMatches.has(ing.name.toLowerCase()) ||
                isIngredientInPantry(ing.name, state.pantry),
            );

            const isSaved = state.savedSuggestionIndexes.includes(idx);

            return `
              <article class="galley-card">
                <div class="galley-card-top">
                  <span class="platform-pill platform-ai">Galley AI Idea #${idx + 1}</span>
                  ${
                    item.cooking_time
                      ? `<span class="card-notes">&#9201; ${escapeHtml(item.cooking_time)}</span>`
                      : ''
                  }
                </div>

                <h2 class="card-title">${escapeHtml(item.name)}</h2>
                <p class="card-notes">${escapeHtml(item.description)}</p>

                ${
                  Array.isArray(item.tags) && item.tags.length > 0
                    ? `<div class="tag-row">${item.tags
                        .map((t) => `<span class="tag-pill">#${escapeHtml(t)}</span>`)
                        .join('')}</div>`
                    : ''
                }

                <div class="pantry-match-summary">
                  ${
                    matchedIngs.length > 0
                      ? `You already have ${matchedIngs.length} of ${ingredients.length} ingredients: ${matchedIngs
                          .map((m) => escapeHtml(m.name))
                          .join(', ')}`
                      : `0 pantry matches found (${ingredients.length} ingredients needed)`
                  }
                </div>

                <div class="ingredient-chips">
                  ${ingredients
                    .map((ing) => {
                      const have =
                        aiMatches.has(ing.name.toLowerCase()) ||
                        isIngredientInPantry(ing.name, state.pantry);
                      const qtyPart = [ing.quantity, ing.unit].filter(Boolean).join(' ');
                      return `
                        <span class="ing-chip ${have ? 'in-pantry' : ''}">
                          ${have ? '&#10003; ' : ''}${escapeHtml(qtyPart ? `${qtyPart} ${ing.name}` : ing.name)}
                        </span>
                      `;
                    })
                    .join('')}
                </div>

                <div class="card-actions">
                  <button
                    class="btn ${isSaved ? 'btn-seafoam' : 'btn-brass'} btn-full"
                    data-action="save-suggestion-favourite"
                    data-index="${idx}"
                    type="button"
                    ${isSaved ? 'disabled' : ''}
                  >
                    ${isSaved ? 'Saved to Favourites &#10003;' : '&hearts; Save to Favourites'}
                  </button>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    `;
  }

  container.innerHTML = `${heroHtml}${bodyHtml}`;
}

import { supabase, ensureGalleySession } from './supabaseClient.js';
import {
  escapeHtml,
  detectPlatform,
  sanitizeExternalUrl,
  deriveThumbnailFromUrl,import { supabase, ensureGalleySession } from './supabaseClient.js';
import {
  escapeHtml,
  detectPlatform,
  sanitizeExternalUrl,
  deriveThumbnailFromUrl,
  parseTagsInput,
  isIngredientInPantry,
} from './utils.js';
import { renderVideosView, renderAddVideoModalHtml } from './views/videosView.js';
import {
  renderFavouritesView,
  renderFavouriteDetailHtml,
} from './views/favouritesView.js';
import {
  renderGroceriesView,
  renderEditPantryModalHtml,
} from './views/groceriesView.js';
import { renderSuggestionsView } from './views/suggestionsView.js';

const SUPABASE_PROJECT_REF = 'hqeuysbshhyzvnvitteq';

const TAB_SUBTITLES = {
  favourites: "Captain's Favourites",
  videos: 'All Recipes',
  groceries: 'Shopping List & Pantry',
  suggestions: 'AI Galley Suggestions',
};

const state = {
  activeTab: 'videos',
  groceriesSection: 'shopping',
  session: null,
  authError: null,
  loading: true,
  recipes: [],
  shoppingList: [],
  pantry: [],
  videoSearch: '',
  videoTagFilter: '',
  detailRecipeId: null,
  detailDraft: null,
  extractingRecipe: false,
  extractNotice: '',
  suggestions: [],
  suggestionsLoading: false,
  suggestionsError: null,
  savedSuggestionIndexes: [],
};

const els = {
  splash: document.getElementById('splash-screen'),
  mainApp: document.getElementById('main-app'),
  headerSubtitle: document.getElementById('header-subtitle'),
  headerAddBtn: document.getElementById('header-add-btn'),
  videosFab: document.getElementById('videos-fab'),
  authBanner: document.getElementById('auth-banner'),
  views: {
    favourites: document.getElementById('view-favourites'),
    videos: document.getElementById('view-videos'),
    groceries: document.getElementById('view-groceries'),
    suggestions: document.getElementById('view-suggestions'),
  },
  navTabs: Array.from(document.querySelectorAll('.nav-tab')),
  modalBackdrop: document.getElementById('modal-backdrop'),
  modalSheet: document.getElementById('modal-sheet'),
  detailOverlay: document.getElementById('detail-overlay'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;

function showToast(message, isError = false) {
  if (toastTimer) clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.classList.toggle('error', isError);
  els.toast.classList.remove('hidden');
  toastTimer = setTimeout(() => {
    els.toast.classList.add('hidden');
  }, 3200);
}

function renderAuthBanner() {
  if (!state.authError) {
    els.authBanner.classList.add('hidden');
    els.authBanner.innerHTML = '';
    return;
  }

  const isAnonDisabled =
    state.authError.code === 'anonymous_provider_disabled' ||
    String(state.authError.message).toLowerCase().includes('anonymous');

  const providersUrl = `https://supabase.com/dashboard/project/${SUPABASE_PROJECT_REF}/auth/providers`;

  els.authBanner.classList.remove('hidden');
  els.authBanner.innerHTML = isAnonDisabled
    ? `
      <strong>Supabase Setup Needed:</strong> Enable <em>Allow anonymous sign-ins</em> in your Supabase Auth settings so your galley syncs automatically without a login screen.
      <div class="auth-banner-actions">
        <a class="btn btn-navy btn-sm" href="${providersUrl}" target="_blank" rel="noopener noreferrer">Open Auth Settings &#8599;</a>
        <button class="btn btn-outline btn-sm" data-action="retry-auth" type="button">Retry Connection</button>
      </div>
    `
    : `
      <strong>Connection Notice:</strong> ${escapeHtml(state.authError.message || 'Could not connect to Supabase.')}
      <div class="auth-banner-actions">
        <button class="btn btn-outline btn-sm" data-action="retry-auth" type="button">Retry Connection</button>
      </div>
    `;
}

function renderActiveView() {
  els.headerSubtitle.textContent = TAB_SUBTITLES[state.activeTab] || 'Saved Recipe Videos';
  const isVideos = state.activeTab === 'videos';
  els.videosFab.classList.toggle('hidden', !isVideos);
  els.headerAddBtn.classList.toggle('hidden', !isVideos);

  for (const tabBtn of els.navTabs) {
    tabBtn.classList.toggle('active', tabBtn.dataset.tab === state.activeTab);
  }

  for (const [name, sectionEl] of Object.entries(els.views)) {
    sectionEl.classList.toggle('hidden', name !== state.activeTab);
  }

  // Preserve search input focus/caret if currently typing on Videos tab
  const activeEl = document.activeElement;
  const wasSearchingVideos = activeEl && activeEl.id === 'video-search-input';
  const selectionStart = wasSearchingVideos ? activeEl.selectionStart : null;
  const selectionEnd = wasSearchingVideos ? activeEl.selectionEnd : null;

  if (state.activeTab === 'videos') {
    renderVideosView(els.views.videos, state);
    if (wasSearchingVideos) {
      const nextInput = document.getElementById('video-search-input');
      if (nextInput) {
        nextInput.focus();
        if (selectionStart !== null && selectionEnd !== null) {
          nextInput.setSelectionRange(selectionStart, selectionEnd);
        }
      }
    }
  } else if (state.activeTab === 'favourites') {
    renderFavouritesView(els.views.favourites, state);
  } else if (state.activeTab === 'groceries') {
    renderGroceriesView(els.views.groceries, state);
  } else if (state.activeTab === 'suggestions') {
    renderSuggestionsView(els.views.suggestions, state);
  }

  renderAuthBanner();
}

function openModal(html) {
  els.modalSheet.innerHTML = html;
  els.modalBackdrop.classList.remove('hidden');
}

function closeModal() {
  els.modalBackdrop.classList.add('hidden');
  els.modalSheet.innerHTML = '';
}

function openDetailOverlay(recipeId) {
  const recipe = state.recipes.find((r) => r.id === recipeId);
  if (!recipe) return;

  state.detailRecipeId = recipe.id;
  state.extractingRecipe = false;
  state.extractNotice = '';
  state.detailDraft = {
    thumbnail_url: recipe.thumbnail_url || '',
    notes: recipe.notes || '',
    cooking_time: recipe.cooking_time || '',
    rating: recipe.rating ?? null,
    cooked_it: Boolean(recipe.cooked_it),
    ingredientScale: 1,
    editingIngredients: false,
    checkedIngredients: [],
    ingredients: Array.isArray(recipe.ingredients)
      ? recipe.ingredients.map((i) => ({
          name: String(i.name ?? ''),
          quantity: String(i.quantity ?? ''),
          unit: String(i.unit ?? ''),
        }))
      : [],
    instructions: Array.isArray(recipe.instructions)
      ? recipe.instructions.map((s) => String(s ?? ''))
      : [],
  };

  renderDetailOverlay();
  els.detailOverlay.classList.remove('hidden');
}

function renderDetailOverlay() {
  const recipe = state.recipes.find((r) => r.id === state.detailRecipeId);
  if (!recipe || !state.detailDraft) {
    closeDetailOverlay();
    return;
  }
  els.detailOverlay.innerHTML = renderFavouriteDetailHtml(
    recipe,
    state.detailDraft,
    state.pantry,
    state.activeTab,
    { loading: state.extractingRecipe, notice: state.extractNotice },
  );
}

function closeDetailOverlay() {
  state.detailRecipeId = null;
  state.detailDraft = null;
  state.extractingRecipe = false;
  state.extractNotice = '';
  els.detailOverlay.classList.add('hidden');
  els.detailOverlay.innerHTML = '';
}

async function loadAllData() {
  state.loading = true;
  renderActiveView();

  const { session, error: authError } = await ensureGalleySession();
  if (authError || !session?.user) {
    state.session = null;
    state.authError = authError || { message: 'Unable to start session.' };
    state.loading = false;
    renderActiveView();
    return;
  }

  state.session = session;
  state.authError = null;

  const [recipesRes, shoppingRes, pantryRes] = await Promise.all([
    supabase
      .from('recipes')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('shopping_list_items')
      .select('*')
      .order('checked', { ascending: true })
      .order('created_at', { ascending: false }),
    supabase
      .from('pantry_items')
      .select('*')
      .order('expiry_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false }),
  ]);

  if (recipesRes.error) {
    showToast(`Error loading recipes: ${recipesRes.error.message}`, true);
  } else {
    state.recipes = recipesRes.data || [];
  }

  if (shoppingRes.error) {
    showToast(`Error loading shopping list: ${shoppingRes.error.message}`, true);
  } else {
    state.shoppingList = shoppingRes.data || [];
  }

  if (pantryRes.error) {
    showToast(`Error loading pantry: ${pantryRes.error.message}`, true);
  } else {
    state.pantry = pantryRes.data || [];
  }

  state.loading = false;
  renderActiveView();
}

function ensureAuthedOrWarn() {
  if (state.session?.user) return true;
  showToast('Connect Supabase Anonymous Auth first to save changes.', true);
  return false;
}

async function handleToggleFavourite(recipeId) {
  if (!ensureAuthedOrWarn()) return;
  const recipe = state.recipes.find((r) => r.id === recipeId);
  if (!recipe) return;

  const nextFav = !recipe.is_favourite;
  const { data, error } = await supabase
    .from('recipes')
    .update({ is_favourite: nextFav })
    .eq('id', recipeId)
    .select()
    .single();

  if (error) {
    showToast(`Could not update favourite: ${error.message}`, true);
    return;
  }

  state.recipes = state.recipes.map((r) => (r.id === recipeId ? data : r));
  renderActiveView();
  showToast(nextFav ? 'Added to Favourites!' : 'Removed from Favourites');
}

function updateModalThumbPreview(rawUrl) {
  const box = document.getElementById('video-thumb-preview');
  if (!box) return;
  const safeThumb = sanitizeExternalUrl(rawUrl);
  if (!safeThumb) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = `<img src="${escapeHtml(safeThumb)}" alt="Thumbnail preview" onerror="this.parentElement.classList.add('hidden')" />`;
}

async function handleFetchVideoPreview(silent = false) {
  const urlInput = document.getElementById('video-url-input');
  const thumbInput = document.getElementById('video-thumb-input');
  const titleInput = document.getElementById('video-title-input');
  const fetchBtn = document.getElementById('fetch-preview-btn');
  if (!urlInput) return;

  const safeUrl = sanitizeExternalUrl(urlInput.value);
  if (!safeUrl) {
    if (!silent) showToast('Enter a valid video link first.', true);
    return;
  }

  if (fetchBtn) {
    fetchBtn.disabled = true;
    fetchBtn.textContent = 'Fetching...';
  }

  try {
    const { data, error } = await supabase.functions.invoke('fetch-link-preview', {
      body: { url: safeUrl },
    });

    if (error) {
      if (!silent) showToast('Could not fetch photo automatically — paste an image URL below.', true);
      return;
    }

    const fetchedThumb = sanitizeExternalUrl(data?.thumbnail_url);
    if (fetchedThumb && thumbInput) {
      thumbInput.value = fetchedThumb;
      updateModalThumbPreview(fetchedThumb);
      if (!silent) showToast('Thumbnail photo fetched!');
    } else if (!silent) {
      showToast('No preview photo found for that link — paste one manually if desired.');
    }

    if (data?.title && titleInput && !titleInput.value.trim()) {
      titleInput.value = String(data.title).trim();
    }
  } finally {
    if (fetchBtn) {
      fetchBtn.disabled = false;
      fetchBtn.textContent = 'Fetch Photo';
    }
  }
}

function handleConfirmDeleteRecipe(recipeId) {
  const recipe = state.recipes.find((r) => r.id === recipeId);
  if (!recipe) return;

  openModal(`
    <div class="modal-header">
      <h2 class="modal-title">Remove Recipe?</h2>
      <button class="close-btn" data-action="close-modal" type="button" aria-label="Close">&times;</button>
    </div>
    <p class="card-notes" style="font-size:0.96rem; color:var(--ink);">
      Are you sure you want to delete <strong>${escapeHtml(recipe.title)}</strong> from All Recipes? This cannot be undone.
    </p>
    <div style="margin-top: 18px; display:flex; gap:10px;">
      <button class="btn btn-outline" data-action="close-modal" type="button" style="flex:1;">Keep It</button>
      <button class="btn btn-danger-ghost" style="flex:1; background:var(--coral); color:var(--cream); border-color:var(--coral);" data-action="delete-recipe-confirmed" data-id="${recipe.id}" type="button">Delete Recipe</button>
    </div>
  `);
}

async function handleDeleteRecipeConfirmed(recipeId) {
  if (!ensureAuthedOrWarn()) return;
  const { error } = await supabase.from('recipes').delete().eq('id', recipeId);
  if (error) {
    showToast(`Delete failed: ${error.message}`, true);
    return;
  }
  state.recipes = state.recipes.filter((r) => r.id !== recipeId);
  closeModal();
  renderActiveView();
  showToast('Recipe removed from All Recipes');
}

async function persistDetailPartial(patch, successMessage) {
  if (!ensureAuthedOrWarn() || !state.detailRecipeId) return;
  const { data, error } = await supabase
    .from('recipes')
    .update(patch)
    .eq('id', state.detailRecipeId)
    .select()
    .single();

  if (error) {
    showToast(`Failed to save: ${error.message}`, true);
    return;
  }

  state.recipes = state.recipes.map((r) => (r.id === data.id ? data : r));
  renderActiveView();
  if (successMessage) showToast(successMessage);
}

async function handleExtractRecipeIngredients() {
  if (!ensureAuthedOrWarn() || !state.detailRecipeId || !state.detailDraft) return;
  const recipe = state.recipes.find((r) => r.id === state.detailRecipeId);
  if (!recipe) return;

  state.extractingRecipe = true;
  state.extractNotice = '';
  renderDetailOverlay();

  try {
    const { data, error } = await supabase.functions.invoke('extract-recipe', {
      body: {
        url: recipe.url,
        title: recipe.title,
        notes: state.detailDraft.notes || recipe.notes || '',
      },
    });

    if (error) {
      let friendly = error.message || 'Could not extract ingredients.';
      if (error.context && typeof error.context.json === 'function') {
        try {
          const payload = await error.context.json();
          if (payload?.message) friendly = payload.message;
        } catch {
          // keep default
        }
      }
      state.extractNotice = friendly;
      state.extractingRecipe = false;
      renderDetailOverlay();
      showToast(friendly, true);
      return;
    }

    const extractedIngredients = Array.isArray(data?.ingredients)
      ? data.ingredients
          .map((ing) => ({
            quantity: String(ing.quantity ?? '').trim(),
            unit: String(ing.unit ?? '').trim(),
            name: String(ing.name ?? '').trim(),
          }))
          .filter((ing) => ing.name.length > 0)
      : [];

    if (!data?.found || extractedIngredients.length === 0) {
      state.extractNotice =
        data?.source_note ||
        'No ingredients could be read from that link automatically. Paste the recipe caption into Notes and tap Pull Ingredients from Video again.';
      state.extractingRecipe = false;
      renderDetailOverlay();
      showToast('No ingredients detected from link yet.', true);
      return;
    }

    const nextCookingTime =
      state.detailDraft.cooking_time.trim() || String(data.cooking_time ?? '').trim();
    const extractedSteps = Array.isArray(data.instructions)
      ? data.instructions.map((s) => String(s ?? '').trim()).filter(Boolean)
      : [];
    const nextInstructions =
      state.detailDraft.instructions.length > 0
        ? state.detailDraft.instructions
        : extractedSteps;

    const { data: updated, error: saveErr } = await supabase
      .from('recipes')
      .update({
        ingredients: extractedIngredients,
        cooking_time: nextCookingTime,
        instructions: nextInstructions,
      })
      .eq('id', recipe.id)
      .select()
      .single();

    if (saveErr) {
      state.extractNotice = `Extracted ${extractedIngredients.length} ingredients, but failed to save: ${saveErr.message}`;
      state.extractingRecipe = false;
      renderDetailOverlay();
      return;
    }

    state.recipes = state.recipes.map((r) => (r.id === updated.id ? updated : r));
    state.detailDraft = {
      ...state.detailDraft,
      cooking_time: nextCookingTime,
      ingredients: extractedIngredients,
      instructions: nextInstructions,
      editingIngredients: false,
      checkedIngredients: [],
    };
    state.extractingRecipe = false;
    state.extractNotice = '';
    renderDetailOverlay();
    renderActiveView();
    showToast(`Extracted ${extractedIngredients.length} ingredients from video!`);
  } catch (err) {
    state.extractNotice = err instanceof Error ? err.message : 'Unexpected extraction error.';
    state.extractingRecipe = false;
    renderDetailOverlay();
    showToast(state.extractNotice, true);
  }
}

async function handleSaveDetailChanges() {
  if (!ensureAuthedOrWarn()) return;
  if (!state.detailRecipeId || !state.detailDraft) return;

  const cleanedIngredients = state.detailDraft.ingredients
    .map((ing) => ({
      name: ing.name.trim(),
      quantity: ing.quantity.trim() || '1',
      unit: ing.unit.trim(),
    }))
    .filter((ing) => ing.name.length > 0);

  const cleanedInstructions = state.detailDraft.instructions
    .map((step) => step.trim())
    .filter(Boolean);

  const { data, error } = await supabase
    .from('recipes')
    .update({
      thumbnail_url: sanitizeExternalUrl(state.detailDraft.thumbnail_url) || null,
      notes: state.detailDraft.notes.trim(),
      cooking_time: state.detailDraft.cooking_time.trim(),
      rating: state.detailDraft.rating || null,
      cooked_it: Boolean(state.detailDraft.cooked_it),
      ingredients: cleanedIngredients,
      instructions: cleanedInstructions,
    })
    .eq('id', state.detailRecipeId)
    .select()
    .single();

  if (error) {
    showToast(`Failed to save recipe: ${error.message}`, true);
    return;
  }

  state.recipes = state.recipes.map((r) => (r.id === data.id ? data : r));
  state.detailDraft = {
    ...state.detailDraft,
    editingIngredients: false,
    ingredients: cleanedIngredients,
    instructions: cleanedInstructions,
  };
  renderDetailOverlay();
  renderActiveView();
  showToast('Recipe changes saved to Supabase!');
}

async function handleAddMissingToShopping() {
  if (!ensureAuthedOrWarn() || !state.detailDraft) return;

  const validIngredients = state.detailDraft.ingredients
    .map((ing) => ({
      name: ing.name.trim(),
      quantity: ing.quantity.trim() || '1',
      unit: ing.unit.trim(),
    }))
    .filter((ing) => ing.name.length > 0);

  if (validIngredients.length === 0) {
    showToast('Add ingredients first before sending to Shopping List.', true);
    return;
  }

  const missing = validIngredients.filter(
    (ing) => !isIngredientInPantry(ing.name, state.pantry),
  );
  const skippedPantry = validIngredients.length - missing.length;

  if (missing.length === 0) {
    showToast('All ingredients are already stocked in your Pantry!');
    return;
  }

  const rowsToInsert = missing.map((ing) => ({
    user_id: state.session.user.id,
    name: ing.name,
    quantity: ing.quantity || '1',
    unit: ing.unit || '',
    checked: false,
    recipe_id: state.detailRecipeId,
  }));

  const { data, error } = await supabase
    .from('shopping_list_items')
    .insert(rowsToInsert)
    .select();

  if (error) {
    showToast(`Could not add to Shopping List: ${error.message}`, true);
    return;
  }

  state.shoppingList = [...(data || []), ...state.shoppingList];
  renderActiveView();
  showToast(
    `Added ${rowsToInsert.length} to Shopping List${skippedPantry > 0 ? ` (skipped ${skippedPantry} in Pantry)` : ''}!`,
  );
}

async function handleToggleShoppingItem(id, checked) {
  if (!ensureAuthedOrWarn()) return;
  const { data, error } = await supabase
    .from('shopping_list_items')
    .update({ checked })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    showToast(`Update failed: ${error.message}`, true);
    return;
  }

  state.shoppingList = state.shoppingList.map((item) =>
    item.id === id ? data : item,
  );
  renderActiveView();
}

async function handleDeleteShoppingItem(id) {
  if (!ensureAuthedOrWarn()) return;
  const { error } = await supabase
    .from('shopping_list_items')
    .delete()
    .eq('id', id);

  if (error) {
    showToast(`Delete failed: ${error.message}`, true);
    return;
  }

  state.shoppingList = state.shoppingList.filter((item) => item.id !== id);
  renderActiveView();
}

async function handleMoveBoughtToPantry() {
  if (!ensureAuthedOrWarn()) return;
  const boughtItems = state.shoppingList.filter((item) => item.checked);
  if (boughtItems.length === 0) return;

  const pantryPayload = boughtItems.map((item) => ({
    user_id: state.session.user.id,
    name: item.name,
    quantity: item.quantity || '1',
    unit: item.unit || '',
    expiry_date: null,
  }));

  const { data: insertedPantry, error: insertErr } = await supabase
    .from('pantry_items')
    .insert(pantryPayload)
    .select();

  if (insertErr) {
    showToast(`Could not move to Pantry: ${insertErr.message}`, true);
    return;
  }

  const boughtIds = boughtItems.map((i) => i.id);
  const { error: deleteErr } = await supabase
    .from('shopping_list_items')
    .delete()
    .in('id', boughtIds);

  if (deleteErr) {
    showToast(`Moved to Pantry, but cleanup failed: ${deleteErr.message}`, true);
  }

  state.pantry = [...(insertedPantry || []), ...state.pantry];
  state.shoppingList = state.shoppingList.filter(
    (item) => !boughtIds.includes(item.id),
  );
  renderActiveView();
  showToast(`Moved ${boughtItems.length} item${boughtItems.length === 1 ? '' : 's'} to Pantry!`);
}

async function handleDeletePantryItem(id) {
  if (!ensureAuthedOrWarn()) return;
  const { error } = await supabase.from('pantry_items').delete().eq('id', id);
  if (error) {
    showToast(`Delete failed: ${error.message}`, true);
    return;
  }
  state.pantry = state.pantry.filter((item) => item.id !== id);
  renderActiveView();
}

async function handleFetchSuggestions() {
  if (!ensureAuthedOrWarn()) return;

  state.suggestionsLoading = true;
  state.suggestionsError = null;
  renderActiveView();

  try {
    const favourites = state.recipes.filter((r) => r.is_favourite);
    const { data, error } = await supabase.functions.invoke('suggest-recipes', {
      body: {
        favourites,
        pantry: state.pantry,
      },
    });

    if (error) {
      let friendly = error.message || 'Failed to invoke AI suggestion service.';
      if (error.context && typeof error.context.json === 'function') {
        try {
          const payload = await error.context.json();
          if (payload?.message) friendly = payload.message;
        } catch {
          // keep default message
        }
      }
      state.suggestionsError = friendly;
      state.suggestionsLoading = false;
      renderActiveView();
      return;
    }

    state.suggestions = Array.isArray(data?.suggestions) ? data.suggestions : [];
    state.savedSuggestionIndexes = [];
    state.suggestionsLoading = false;
    renderActiveView();
  } catch (err) {
    state.suggestionsError = err instanceof Error ? err.message : 'Unexpected error.';
    state.suggestionsLoading = false;
    renderActiveView();
  }
}

async function handleSaveSuggestionToFavourites(index) {
  if (!ensureAuthedOrWarn()) return;
  const suggestion = state.suggestions[index];
  if (!suggestion) return;

  const { data, error } = await supabase
    .from('recipes')
    .insert({
      user_id: state.session.user.id,
      title: suggestion.name,
      url: null,
      platform: 'Galley AI',
      notes: suggestion.description || '',
      tags: Array.isArray(suggestion.tags) ? suggestion.tags : [],
      is_favourite: true,
      source_type: 'ai_suggestion',
      ingredients: Array.isArray(suggestion.ingredients) ? suggestion.ingredients : [],
      instructions: Array.isArray(suggestion.instructions) ? suggestion.instructions : [],
      cooking_time: suggestion.cooking_time || '',
      rating: null,
      cooked_it: false,
    })
    .select()
    .single();

  if (error) {
    showToast(`Could not save suggestion: ${error.message}`, true);
    return;
  }

  state.recipes = [data, ...state.recipes];
  if (!state.savedSuggestionIndexes.includes(index)) {
    state.savedSuggestionIndexes = [...state.savedSuggestionIndexes, index];
  }
  renderActiveView();
  showToast(`Saved "${suggestion.name}" to Favourites!`);
}

// Global Click Delegation
document.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action], .nav-tab');
  if (!target) {
    if (event.target === els.modalBackdrop) closeModal();
    return;
  }

  if (target.classList.contains('nav-tab')) {
    const nextTab = target.dataset.tab;
    if (nextTab && nextTab !== state.activeTab) {
      state.activeTab = nextTab;
      renderActiveView();
    }
    return;
  }

  const action = target.dataset.action;

  switch (action) {
    case 'retry-auth':
      await loadAllData();
      break;
    case 'switch-tab':
      state.activeTab = target.dataset.tab || 'videos';
      renderActiveView();
      break;
    case 'open-add-video':
      openModal(renderAddVideoModalHtml());
      break;
    case 'fetch-video-preview':
      await handleFetchVideoPreview();
      break;
    case 'close-modal':
      closeModal();
      break;
    case 'append-video-tag': {
      const input = document.getElementById('video-tags-input');
      if (input) {
        const current = parseTagsInput(input.value);
        const tagToAdd = target.dataset.tag;
        if (tagToAdd && !current.includes(tagToAdd)) {
          current.push(tagToAdd);
          input.value = current.join(', ');
        }
      }
      break;
    }
    case 'filter-video-tag':
      state.videoTagFilter = target.dataset.tag || '';
      renderActiveView();
      break;
    case 'reset-video-filters':
      state.videoSearch = '';
      state.videoTagFilter = '';
      renderActiveView();
      break;
    case 'toggle-favourite':
      event.stopPropagation();
      await handleToggleFavourite(Number(target.dataset.id));
      break;
    case 'confirm-delete-recipe':
      event.stopPropagation();
      handleConfirmDeleteRecipe(Number(target.dataset.id));
      break;
    case 'delete-recipe-confirmed':
      await handleDeleteRecipeConfirmed(Number(target.dataset.id));
      break;
    case 'open-favourite-detail':
      openDetailOverlay(Number(target.dataset.id));
      break;
    case 'close-detail':
      closeDetailOverlay();
      break;
    case 'set-detail-rating': {
      if (!state.detailDraft) break;
      const val = Number(target.dataset.rating);
      state.detailDraft.rating = val === 0 ? null : val;
      renderDetailOverlay();
      await persistDetailPartial(
        { rating: state.detailDraft.rating },
        state.detailDraft.rating ? `Rated ${state.detailDraft.rating}/5 stars` : 'Rating cleared',
      );
      break;
    }
    case 'set-cook-time': {
      if (!state.detailDraft) break;
      state.detailDraft.cooking_time = target.dataset.time || '';
      renderDetailOverlay();
      break;
    }
    case 'cycle-ingredient-scale': {
      if (!state.detailDraft) break;
      const steps = [1, 2, 3, 0.5];
      const current = Number(state.detailDraft.ingredientScale || 1);
      const nextIdx = (steps.indexOf(current) + 1) % steps.length;
      state.detailDraft.ingredientScale = steps[nextIdx];
      renderDetailOverlay();
      break;
    }
    case 'toggle-edit-ingredients':
      if (!state.detailDraft) break;
      if (state.detailDraft.ingredients.length === 0 && !state.detailDraft.editingIngredients) {
        state.detailDraft.ingredients.push({ name: '', quantity: '1', unit: '' });
        state.detailDraft.editingIngredients = true;
      } else {
        state.detailDraft.editingIngredients = !state.detailDraft.editingIngredients;
      }
      renderDetailOverlay();
      break;
    case 'toggle-ingredient-check': {
      if (!state.detailDraft) break;
      const idx = Number(target.dataset.index);
      const checked = Array.isArray(state.detailDraft.checkedIngredients)
        ? state.detailDraft.checkedIngredients
        : [];
      state.detailDraft.checkedIngredients = checked.includes(idx)
        ? checked.filter((i) => i !== idx)
        : [...checked, idx];
      renderDetailOverlay();
      break;
    }
    case 'edit-ingredient-row': {
      if (!state.detailDraft) break;
      const idx = Number(target.dataset.index);
      state.detailDraft.editingIngredients = true;
      renderDetailOverlay();
      const nameInput = els.detailOverlay.querySelector(
        `input[data-ing-field="name"][data-index="${idx}"]`,
      );
      if (nameInput) nameInput.focus();
      break;
    }
    case 'add-detail-ingredient':
      if (!state.detailDraft) break;
      state.detailDraft.editingIngredients = true;
      state.detailDraft.ingredients.push({ name: '', quantity: '1', unit: '' });
      renderDetailOverlay();
      break;
    case 'extract-recipe-ingredients':
      await handleExtractRecipeIngredients();
      break;
    case 'remove-detail-ingredient': {
      if (!state.detailDraft) break;
      const idx = Number(target.dataset.index);
      state.detailDraft.ingredients.splice(idx, 1);
      renderDetailOverlay();
      break;
    }
    case 'add-detail-step':
      if (!state.detailDraft) break;
      state.detailDraft.instructions.push('');
      renderDetailOverlay();
      break;
    case 'remove-detail-step': {
      if (!state.detailDraft) break;
      const idx = Number(target.dataset.index);
      state.detailDraft.instructions.splice(idx, 1);
      renderDetailOverlay();
      break;
    }
    case 'save-detail':
      await handleSaveDetailChanges();
      break;
    case 'add-missing-to-shopping':
      await handleAddMissingToShopping();
      break;
    case 'switch-groceries-section':
      state.groceriesSection = target.dataset.section || 'shopping';
      renderActiveView();
      break;
    case 'delete-shopping-item':
      await handleDeleteShoppingItem(Number(target.dataset.id));
      break;
    case 'move-bought-to-pantry':
      await handleMoveBoughtToPantry();
      break;
    case 'delete-pantry-item':
      await handleDeletePantryItem(Number(target.dataset.id));
      break;
    case 'open-edit-pantry': {
      const item = state.pantry.find((p) => p.id === Number(target.dataset.id));
      if (item) openModal(renderEditPantryModalHtml(item));
      break;
    }
    case 'fetch-suggestions':
      await handleFetchSuggestions();
      break;
    case 'save-suggestion-favourite':
      await handleSaveSuggestionToFavourites(Number(target.dataset.index));
      break;
    default:
      break;
  }
});

// Top Header + and FAB +
els.headerAddBtn.addEventListener('click', () => {
  openModal(renderAddVideoModalHtml());
});
els.videosFab.addEventListener('click', () => {
  openModal(renderAddVideoModalHtml());
});

// Input & Change Listeners
document.addEventListener('input', (event) => {
  const target = event.target;

  if (target.id === 'video-search-input') {
    state.videoSearch = target.value;
    renderActiveView();
    return;
  }

  if (target.id === 'video-url-input') {
    const preview = document.getElementById('detected-platform-preview');
    if (preview) {
      const platform = detectPlatform(target.value);
      preview.innerHTML = `Platform: <span class="platform-pill">${escapeHtml(platform)}</span>`;
    }
    const derivedThumb = deriveThumbnailFromUrl(target.value);
    const thumbInput = document.getElementById('video-thumb-input');
    if (derivedThumb && thumbInput && !thumbInput.value.trim()) {
      thumbInput.value = derivedThumb;
      updateModalThumbPreview(derivedThumb);
    }
    return;
  }

  if (target.id === 'video-thumb-input') {
    updateModalThumbPreview(target.value);
    return;
  }

  if (target.dataset.detailField && state.detailDraft) {
    state.detailDraft[target.dataset.detailField] = target.value;
    return;
  }

  if (target.dataset.ingField && state.detailDraft) {
    const idx = Number(target.dataset.index);
    if (state.detailDraft.ingredients[idx]) {
      state.detailDraft.ingredients[idx][target.dataset.ingField] = target.value;
    }
    return;
  }

  if (target.dataset.stepIndex !== undefined && state.detailDraft) {
    const idx = Number(target.dataset.stepIndex);
    state.detailDraft.instructions[idx] = target.value;
  }
});

document.addEventListener('click', (event) => {
  if (event.target.id === 'video-search-clear') {
    state.videoSearch = '';
    renderActiveView();
  }
});

document.addEventListener('change', async (event) => {
  const target = event.target;
  const action = target.dataset.action;

  if (target.id === 'video-url-input') {
    const thumbInput = document.getElementById('video-thumb-input');
    if (thumbInput && !thumbInput.value.trim() && sanitizeExternalUrl(target.value)) {
      await handleFetchVideoPreview(true);
    }
    return;
  }

  if (action === 'toggle-detail-cooked' && state.detailDraft) {
    state.detailDraft.cooked_it = target.checked;
    await persistDetailPartial(
      { cooked_it: target.checked },
      target.checked ? 'Marked as cooked!' : 'Unmarked cooked status',
    );
    return;
  }

  if (action === 'toggle-shopping-item') {
    await handleToggleShoppingItem(Number(target.dataset.id), target.checked);
  }
});

// Form Submissions
document.addEventListener('submit', async (event) => {
  const form = event.target;

  if (form.id === 'add-video-form') {
    event.preventDefault();
    if (!ensureAuthedOrWarn()) return;

    const formData = new FormData(form);
    const rawUrl = String(formData.get('url') || '');
    const safeUrl = sanitizeExternalUrl(rawUrl);
    const rawThumb = String(formData.get('thumbnail_url') || '');
    const safeThumb =
      sanitizeExternalUrl(rawThumb) || deriveThumbnailFromUrl(safeUrl);
    const title = String(formData.get('title') || '').trim();
    const notes = String(formData.get('notes') || '').trim();
    const tags = parseTagsInput(formData.get('tags'));

    if (!safeUrl) {
      showToast('Please enter a valid http/https video link.', true);
      return;
    }
    if (!title) {
      showToast('Please enter a recipe title.', true);
      return;
    }

    const submitBtn = document.getElementById('save-video-submit');
    if (submitBtn) submitBtn.disabled = true;

    const platform = detectPlatform(safeUrl);
    const { data, error } = await supabase
      .from('recipes')
      .insert({
        user_id: state.session.user.id,
        title,
        url: safeUrl,
        thumbnail_url: safeThumb,
        platform,
        notes,
        tags,
        is_favourite: false,
        source_type: 'video',
      })
      .select()
      .single();

    if (submitBtn) submitBtn.disabled = false;

    if (error) {
      showToast(`Could not save recipe: ${error.message}`, true);
      return;
    }

    state.recipes = [data, ...state.recipes];
    closeModal();
    renderActiveView();
    const shouldAutoExtract = formData.get('auto_extract') === 'on';
    if (shouldAutoExtract) {
      openDetailOverlay(data.id);
      await handleExtractRecipeIngredients();
    } else {
      showToast('Recipe saved to All Recipes!');
    }
    return;
  }

  if (form.id === 'add-shopping-form') {
    event.preventDefault();
    if (!ensureAuthedOrWarn()) return;

    const formData = new FormData(form);
    const name = String(formData.get('name') || '').trim();
    const quantity = String(formData.get('quantity') || '1').trim() || '1';
    if (!name) return;

    const { data, error } = await supabase
      .from('shopping_list_items')
      .insert({
        user_id: state.session.user.id,
        name,
        quantity,
        unit: '',
        checked: false,
      })
      .select()
      .single();

    if (error) {
      showToast(`Could not add item: ${error.message}`, true);
      return;
    }

    state.shoppingList = [data, ...state.shoppingList];
    renderActiveView();
    showToast(`Added "${name}" to Shopping List`);
    return;
  }

  if (form.id === 'add-pantry-form') {
    event.preventDefault();
    if (!ensureAuthedOrWarn()) return;

    const formData = new FormData(form);
    const name = String(formData.get('name') || '').trim();
    const quantity = String(formData.get('quantity') || '1').trim() || '1';
    const unit = String(formData.get('unit') || '').trim();
    const expiryDate = String(formData.get('expiry_date') || '').trim() || null;
    if (!name) return;

    const { data, error } = await supabase
      .from('pantry_items')
      .insert({
        user_id: state.session.user.id,
        name,
        quantity,
        unit,
        expiry_date: expiryDate,
      })
      .select()
      .single();

    if (error) {
      showToast(`Could not add to Pantry: ${error.message}`, true);
      return;
    }

    state.pantry = [data, ...state.pantry];
    renderActiveView();
    showToast(`Stocked "${name}" in Pantry`);
    return;
  }

  if (form.id === 'edit-pantry-form') {
    event.preventDefault();
    if (!ensureAuthedOrWarn()) return;

    const id = Number(form.dataset.id);
    const formData = new FormData(form);
    const name = String(formData.get('name') || '').trim();
    const quantity = String(formData.get('quantity') || '1').trim() || '1';
    const unit = String(formData.get('unit') || '').trim();
    const expiryDate = String(formData.get('expiry_date') || '').trim() || null;
    if (!name) return;

    const { data, error } = await supabase
      .from('pantry_items')
      .update({
        name,
        quantity,
        unit,
        expiry_date: expiryDate,
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      showToast(`Could not update Pantry item: ${error.message}`, true);
      return;
    }

    state.pantry = state.pantry.map((item) => (item.id === id ? data : item));
    closeModal();
    renderActiveView();
    showToast(`Updated "${name}"`);
  }
});

// Boot: 2.5s Splash Screen + Background Data Load
function init() {
  loadAllData();

  setTimeout(() => {
    els.splash.classList.add('fade-out');
    els.mainApp.classList.remove('hidden');
    els.mainApp.setAttribute('aria-hidden', 'false');

    setTimeout(() => {
      els.splash.classList.add('hidden');
    }, 460);
  }, 2500);
}

init();

  parseTagsInput,
  isIngredientInPantry,
} from './utils.js';
import { renderVideosView, renderAddVideoModalHtml } from './views/videosView.js';
import {
  renderFavouritesView,
  renderFavouriteDetailHtml,
} from './views/favouritesView.js';
import {
  renderGroceriesView,
  renderEditPantryModalHtml,
} from './views/groceriesView.js';
import { renderSuggestionsView } from './views/suggestionsView.js';

const SUPABASE_PROJECT_REF = 'hqeuysbshhyzvnvitteq';

const TAB_SUBTITLES = {
  favourites: "Captain's Favourites",
  videos: 'All Recipes',
  groceries: 'Shopping List & Pantry',
  suggestions: 'AI Galley Suggestions',
};

const state = {
  activeTab: 'videos',
  groceriesSection: 'shopping',
  session: null,
  authError: null,
  loading: true,
  recipes: [],
  shoppingList: [],
  pantry: [],
  videoSearch: '',
  videoTagFilter: '',
  detailRecipeId: null,
  detailDraft: null,
  extractingRecipe: false,
  extractNotice: '',
  suggestions: [],
  suggestionsLoading: false,
  suggestionsError: null,
  savedSuggestionIndexes: [],
};

const els = {
  splash: document.getElementById('splash-screen'),
  mainApp: document.getElementById('main-app'),
  headerSubtitle: document.getElementById('header-subtitle'),
  headerAddBtn: document.getElementById('header-add-btn'),
  videosFab: document.getElementById('videos-fab'),
  authBanner: document.getElementById('auth-banner'),
  views: {
    favourites: document.getElementById('view-favourites'),
    videos: document.getElementById('view-videos'),
    groceries: document.getElementById('view-groceries'),
    suggestions: document.getElementById('view-suggestions'),
  },
  navTabs: Array.from(document.querySelectorAll('.nav-tab')),
  modalBackdrop: document.getElementById('modal-backdrop'),
  modalSheet: document.getElementById('modal-sheet'),
  detailOverlay: document.getElementById('detail-overlay'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;

function showToast(message, isError = false) {
  if (toastTimer) clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.classList.toggle('error', isError);
  els.toast.classList.remove('hidden');
  toastTimer = setTimeout(() => {
    els.toast.classList.add('hidden');
  }, 3200);
}

function renderAuthBanner() {
  if (!state.authError) {
    els.authBanner.classList.add('hidden');
    els.authBanner.innerHTML = '';
    return;
  }

  const isAnonDisabled =
    state.authError.code === 'anonymous_provider_disabled' ||
    String(state.authError.message).toLowerCase().includes('anonymous');

  const providersUrl = `https://supabase.com/dashboard/project/${SUPABASE_PROJECT_REF}/auth/providers`;

  els.authBanner.classList.remove('hidden');
  els.authBanner.innerHTML = isAnonDisabled
    ? `
      <strong>Supabase Setup Needed:</strong> Enable <em>Allow anonymous sign-ins</em> in your Supabase Auth settings so your galley syncs automatically without a login screen.
      <div class="auth-banner-actions">
        <a class="btn btn-navy btn-sm" href="${providersUrl}" target="_blank" rel="noopener noreferrer">Open Auth Settings &#8599;</a>
        <button class="btn btn-outline btn-sm" data-action="retry-auth" type="button">Retry Connection</button>
      </div>
    `
    : `
      <strong>Connection Notice:</strong> ${escapeHtml(state.authError.message || 'Could not connect to Supabase.')}
      <div class="auth-banner-actions">
        <button class="btn btn-outline btn-sm" data-action="retry-auth" type="button">Retry Connection</button>
      </div>
    `;
}

function renderActiveView() {
  els.headerSubtitle.textContent = TAB_SUBTITLES[state.activeTab] || 'Saved Recipe Videos';
  const isVideos = state.activeTab === 'videos';
  els.videosFab.classList.toggle('hidden', !isVideos);
  els.headerAddBtn.classList.toggle('hidden', !isVideos);

  for (const tabBtn of els.navTabs) {
    tabBtn.classList.toggle('active', tabBtn.dataset.tab === state.activeTab);
  }

  for (const [name, sectionEl] of Object.entries(els.views)) {
    sectionEl.classList.toggle('hidden', name !== state.activeTab);
  }

  // Preserve search input focus/caret if currently typing on Videos tab
  const activeEl = document.activeElement;
  const wasSearchingVideos = activeEl && activeEl.id === 'video-search-input';
  const selectionStart = wasSearchingVideos ? activeEl.selectionStart : null;
  const selectionEnd = wasSearchingVideos ? activeEl.selectionEnd : null;

  if (state.activeTab === 'videos') {
    renderVideosView(els.views.videos, state);
    if (wasSearchingVideos) {
      const nextInput = document.getElementById('video-search-input');
      if (nextInput) {
        nextInput.focus();
        if (selectionStart !== null && selectionEnd !== null) {
          nextInput.setSelectionRange(selectionStart, selectionEnd);
        }
      }
    }
  } else if (state.activeTab === 'favourites') {
    renderFavouritesView(els.views.favourites, state);
  } else if (state.activeTab === 'groceries') {
    renderGroceriesView(els.views.groceries, state);
  } else if (state.activeTab === 'suggestions') {
    renderSuggestionsView(els.views.suggestions, state);
  }

  renderAuthBanner();
}

function openModal(html) {
  els.modalSheet.innerHTML = html;
  els.modalBackdrop.classList.remove('hidden');
}

function closeModal() {
  els.modalBackdrop.classList.add('hidden');
  els.modalSheet.innerHTML = '';
}

function openDetailOverlay(recipeId) {
  const recipe = state.recipes.find((r) => r.id === recipeId);
  if (!recipe) return;

  state.detailRecipeId = recipe.id;
  state.extractingRecipe = false;
  state.extractNotice = '';
  state.detailDraft = {
    thumbnail_url: recipe.thumbnail_url || '',
    notes: recipe.notes || '',
    cooking_time: recipe.cooking_time || '',
    rating: recipe.rating ?? null,
    cooked_it: Boolean(recipe.cooked_it),
    ingredientScale: 1,
    editingIngredients: false,
    checkedIngredients: [],
    ingredients: Array.isArray(recipe.ingredients)
      ? recipe.ingredients.map((i) => ({
          name: String(i.name ?? ''),
          quantity: String(i.quantity ?? ''),
          unit: String(i.unit ?? ''),
        }))
      : [],
    instructions: Array.isArray(recipe.instructions)
      ? recipe.instructions.map((s) => String(s ?? ''))
      : [],
  };

  renderDetailOverlay();
  els.detailOverlay.classList.remove('hidden');
}

function renderDetailOverlay() {
  const recipe = state.recipes.find((r) => r.id === state.detailRecipeId);
  if (!recipe || !state.detailDraft) {
    closeDetailOverlay();
    return;
  }
  els.detailOverlay.innerHTML = renderFavouriteDetailHtml(
    recipe,
    state.detailDraft,
    state.pantry,
    state.activeTab,
    { loading: state.extractingRecipe, notice: state.extractNotice },
  );
}

function closeDetailOverlay() {
  state.detailRecipeId = null;
  state.detailDraft = null;
  state.extractingRecipe = false;
  state.extractNotice = '';
  els.detailOverlay.classList.add('hidden');
  els.detailOverlay.innerHTML = '';
}

async function loadAllData() {
  state.loading = true;
  renderActiveView();

  const { session, error: authError } = await ensureGalleySession();
  if (authError || !session?.user) {
    state.session = null;
    state.authError = authError || { message: 'Unable to start session.' };
    state.loading = false;
    renderActiveView();
    return;
  }

  state.session = session;
  state.authError = null;

  const [recipesRes, shoppingRes, pantryRes] = await Promise.all([
    supabase
      .from('recipes')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('shopping_list_items')
      .select('*')
      .order('checked', { ascending: true })
      .order('created_at', { ascending: false }),
    supabase
      .from('pantry_items')
      .select('*')
      .order('expiry_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false }),
  ]);

  if (recipesRes.error) {
    showToast(`Error loading recipes: ${recipesRes.error.message}`, true);
  } else {
    state.recipes = recipesRes.data || [];
  }

  if (shoppingRes.error) {
    showToast(`Error loading shopping list: ${shoppingRes.error.message}`, true);
  } else {
    state.shoppingList = shoppingRes.data || [];
  }

  if (pantryRes.error) {
    showToast(`Error loading pantry: ${pantryRes.error.message}`, true);
  } else {
    state.pantry = pantryRes.data || [];
  }

  state.loading = false;
  renderActiveView();
}

function ensureAuthedOrWarn() {
  if (state.session?.user) return true;
  showToast('Connect Supabase Anonymous Auth first to save changes.', true);
  return false;
}

async function handleToggleFavourite(recipeId) {
  if (!ensureAuthedOrWarn()) return;
  const recipe = state.recipes.find((r) => r.id === recipeId);
  if (!recipe) return;

  const nextFav = !recipe.is_favourite;
  const { data, error } = await supabase
    .from('recipes')
    .update({ is_favourite: nextFav })
    .eq('id', recipeId)
    .select()
    .single();

  if (error) {
    showToast(`Could not update favourite: ${error.message}`, true);
    return;
  }

  state.recipes = state.recipes.map((r) => (r.id === recipeId ? data : r));
  renderActiveView();
  showToast(nextFav ? 'Added to Favourites!' : 'Removed from Favourites');
}

function updateModalThumbPreview(rawUrl) {
  const box = document.getElementById('video-thumb-preview');
  if (!box) return;
  const safeThumb = sanitizeExternalUrl(rawUrl);
  if (!safeThumb) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = `<img src="${escapeHtml(safeThumb)}" alt="Thumbnail preview" onerror="this.parentElement.classList.add('hidden')" />`;
}

async function handleFetchVideoPreview(silent = false) {
  const urlInput = document.getElementById('video-url-input');
  const thumbInput = document.getElementById('video-thumb-input');
  const titleInput = document.getElementById('video-title-input');
  const fetchBtn = document.getElementById('fetch-preview-btn');
  if (!urlInput) return;

  const safeUrl = sanitizeExternalUrl(urlInput.value);
  if (!safeUrl) {
    if (!silent) showToast('Enter a valid video link first.', true);
    return;
  }

  if (fetchBtn) {
    fetchBtn.disabled = true;
    fetchBtn.textContent = 'Fetching...';
  }

  try {
    const { data, error } = await supabase.functions.invoke('fetch-link-preview', {
      body: { url: safeUrl },
    });

    if (error) {
      if (!silent) showToast('Could not fetch photo automatically — paste an image URL below.', true);
      return;
    }

    const fetchedThumb = sanitizeExternalUrl(data?.thumbnail_url);
    if (fetchedThumb && thumbInput) {
      thumbInput.value = fetchedThumb;
      updateModalThumbPreview(fetchedThumb);
      if (!silent) showToast('Thumbnail photo fetched!');
    } else if (!silent) {
      showToast('No preview photo found for that link — paste one manually if desired.');
    }

    if (data?.title && titleInput && !titleInput.value.trim()) {
      titleInput.value = String(data.title).trim();
    }
  } finally {
    if (fetchBtn) {
      fetchBtn.disabled = false;
      fetchBtn.textContent = 'Fetch Photo';
    }
  }
}

function handleConfirmDeleteRecipe(recipeId) {
  const recipe = state.recipes.find((r) => r.id === recipeId);
  if (!recipe) return;

  openModal(`
    <div class="modal-header">
      <h2 class="modal-title">Remove Recipe?</h2>
      <button class="close-btn" data-action="close-modal" type="button" aria-label="Close">&times;</button>
    </div>
    <p class="card-notes" style="font-size:0.96rem; color:var(--ink);">
      Are you sure you want to delete <strong>${escapeHtml(recipe.title)}</strong> from All Recipes? This cannot be undone.
    </p>
    <div style="margin-top: 18px; display:flex; gap:10px;">
      <button class="btn btn-outline" data-action="close-modal" type="button" style="flex:1;">Keep It</button>
      <button class="btn btn-danger-ghost" style="flex:1; background:var(--coral); color:var(--cream); border-color:var(--coral);" data-action="delete-recipe-confirmed" data-id="${recipe.id}" type="button">Delete Recipe</button>
    </div>
  `);
}

async function handleDeleteRecipeConfirmed(recipeId) {
  if (!ensureAuthedOrWarn()) return;
  const { error } = await supabase.from('recipes').delete().eq('id', recipeId);
  if (error) {
    showToast(`Delete failed: ${error.message}`, true);
    return;
  }
  state.recipes = state.recipes.filter((r) => r.id !== recipeId);
  closeModal();
  renderActiveView();
  showToast('Recipe removed from All Recipes');
}

async function persistDetailPartial(patch, successMessage) {
  if (!ensureAuthedOrWarn() || !state.detailRecipeId) return;
  const { data, error } = await supabase
    .from('recipes')
    .update(patch)
    .eq('id', state.detailRecipeId)
    .select()
    .single();

  if (error) {
    showToast(`Failed to save: ${error.message}`, true);
    return;
  }

  state.recipes = state.recipes.map((r) => (r.id === data.id ? data : r));
  renderActiveView();
  if (successMessage) showToast(successMessage);
}

async function handleExtractRecipeIngredients() {
  if (!ensureAuthedOrWarn() || !state.detailRecipeId || !state.detailDraft) return;
  const recipe = state.recipes.find((r) => r.id === state.detailRecipeId);
  if (!recipe) return;

  state.extractingRecipe = true;
  state.extractNotice = '';
  renderDetailOverlay();

  try {
    const { data, error } = await supabase.functions.invoke('extract-recipe', {
      body: {
        url: recipe.url,
        title: recipe.title,
        notes: state.detailDraft.notes || recipe.notes || '',
      },
    });

    if (error) {
      let friendly = error.message || 'Could not extract ingredients.';
      if (error.context && typeof error.context.json === 'function') {
        try {
          const payload = await error.context.json();
          if (payload?.message) friendly = payload.message;
        } catch {
          // keep default
        }
      }
      state.extractNotice = friendly;
      state.extractingRecipe = false;
      renderDetailOverlay();
      showToast(friendly, true);
      return;
    }

    const extractedIngredients = Array.isArray(data?.ingredients)
      ? data.ingredients
          .map((ing) => ({
            quantity: String(ing.quantity ?? '').trim(),
            unit: String(ing.unit ?? '').trim(),
            name: String(ing.name ?? '').trim(),
          }))
          .filter((ing) => ing.name.length > 0)
      : [];

    if (!data?.found || extractedIngredients.length === 0) {
      state.extractNotice =
        data?.source_note ||
        'No ingredients could be read from that link automatically. Paste the recipe caption into Notes and tap Pull Ingredients from Video again.';
      state.extractingRecipe = false;
      renderDetailOverlay();
      showToast('No ingredients detected from link yet.', true);
      return;
    }

    const nextCookingTime =
      state.detailDraft.cooking_time.trim() || String(data.cooking_time ?? '').trim();
    const extractedSteps = Array.isArray(data.instructions)
      ? data.instructions.map((s) => String(s ?? '').trim()).filter(Boolean)
      : [];
    const nextInstructions =
      state.detailDraft.instructions.length > 0
        ? state.detailDraft.instructions
        : extractedSteps;

    const { data: updated, error: saveErr } = await supabase
      .from('recipes')
      .update({
        ingredients: extractedIngredients,
        cooking_time: nextCookingTime,
        instructions: nextInstructions,
      })
      .eq('id', recipe.id)
      .select()
      .single();

    if (saveErr) {
      state.extractNotice = `Extracted ${extractedIngredients.length} ingredients, but failed to save: ${saveErr.message}`;
      state.extractingRecipe = false;
      renderDetailOverlay();
      return;
    }

    state.recipes = state.recipes.map((r) => (r.id === updated.id ? updated : r));
    state.detailDraft = {
      ...state.detailDraft,
      cooking_time: nextCookingTime,
      ingredients: extractedIngredients,
      instructions: nextInstructions,
      editingIngredients: false,
      checkedIngredients: [],
    };
    state.extractingRecipe = false;
    state.extractNotice = '';
    renderDetailOverlay();
    renderActiveView();
    showToast(`Extracted ${extractedIngredients.length} ingredients from video!`);
  } catch (err) {
    state.extractNotice = err instanceof Error ? err.message : 'Unexpected extraction error.';
    state.extractingRecipe = false;
    renderDetailOverlay();
    showToast(state.extractNotice, true);
  }
}

async function handleSaveDetailChanges() {
  if (!ensureAuthedOrWarn()) return;
  if (!state.detailRecipeId || !state.detailDraft) return;

  const cleanedIngredients = state.detailDraft.ingredients
    .map((ing) => ({
      name: ing.name.trim(),
      quantity: ing.quantity.trim() || '1',
      unit: ing.unit.trim(),
    }))
    .filter((ing) => ing.name.length > 0);

  const cleanedInstructions = state.detailDraft.instructions
    .map((step) => step.trim())
    .filter(Boolean);

  const { data, error } = await supabase
    .from('recipes')
    .update({
      thumbnail_url: sanitizeExternalUrl(state.detailDraft.thumbnail_url) || null,
      notes: state.detailDraft.notes.trim(),
      cooking_time: state.detailDraft.cooking_time.trim(),
      rating: state.detailDraft.rating || null,
      cooked_it: Boolean(state.detailDraft.cooked_it),
      ingredients: cleanedIngredients,
      instructions: cleanedInstructions,
    })
    .eq('id', state.detailRecipeId)
    .select()
    .single();

  if (error) {
    showToast(`Failed to save recipe: ${error.message}`, true);
    return;
  }

  state.recipes = state.recipes.map((r) => (r.id === data.id ? data : r));
  state.detailDraft = {
    ...state.detailDraft,
    editingIngredients: false,
    ingredients: cleanedIngredients,
    instructions: cleanedInstructions,
  };
  renderDetailOverlay();
  renderActiveView();
  showToast('Recipe changes saved to Supabase!');
}

async function handleAddMissingToShopping() {
  if (!ensureAuthedOrWarn() || !state.detailDraft) return;

  const validIngredients = state.detailDraft.ingredients
    .map((ing) => ({
      name: ing.name.trim(),
      quantity: ing.quantity.trim() || '1',
      unit: ing.unit.trim(),
    }))
    .filter((ing) => ing.name.length > 0);

  if (validIngredients.length === 0) {
    showToast('Add ingredients first before sending to Shopping List.', true);
    return;
  }

  const missing = validIngredients.filter(
    (ing) => !isIngredientInPantry(ing.name, state.pantry),
  );
  const skippedPantry = validIngredients.length - missing.length;

  if (missing.length === 0) {
    showToast('All ingredients are already stocked in your Pantry!');
    return;
  }

  const rowsToInsert = missing.map((ing) => ({
    user_id: state.session.user.id,
    name: ing.name,
    quantity: ing.quantity || '1',
    unit: ing.unit || '',
    checked: false,
    recipe_id: state.detailRecipeId,
  }));

  const { data, error } = await supabase
    .from('shopping_list_items')
    .insert(rowsToInsert)
    .select();

  if (error) {
    showToast(`Could not add to Shopping List: ${error.message}`, true);
    return;
  }

  state.shoppingList = [...(data || []), ...state.shoppingList];
  renderActiveView();
  showToast(
    `Added ${rowsToInsert.length} to Shopping List${skippedPantry > 0 ? ` (skipped ${skippedPantry} in Pantry)` : ''}!`,
  );
}

async function handleToggleShoppingItem(id, checked) {
  if (!ensureAuthedOrWarn()) return;
  const { data, error } = await supabase
    .from('shopping_list_items')
    .update({ checked })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    showToast(`Update failed: ${error.message}`, true);
    return;
  }

  state.shoppingList = state.shoppingList.map((item) =>
    item.id === id ? data : item,
  );
  renderActiveView();
}

async function handleDeleteShoppingItem(id) {
  if (!ensureAuthedOrWarn()) return;
  const { error } = await supabase
    .from('shopping_list_items')
    .delete()
    .eq('id', id);

  if (error) {
    showToast(`Delete failed: ${error.message}`, true);
    return;
  }

  state.shoppingList = state.shoppingList.filter((item) => item.id !== id);
  renderActiveView();
}

async function handleMoveBoughtToPantry() {
  if (!ensureAuthedOrWarn()) return;
  const boughtItems = state.shoppingList.filter((item) => item.checked);
  if (boughtItems.length === 0) return;

  const pantryPayload = boughtItems.map((item) => ({
    user_id: state.session.user.id,
    name: item.name,
    quantity: item.quantity || '1',
    unit: item.unit || '',
    expiry_date: null,
  }));

  const { data: insertedPantry, error: insertErr } = await supabase
    .from('pantry_items')
    .insert(pantryPayload)
    .select();

  if (insertErr) {
    showToast(`Could not move to Pantry: ${insertErr.message}`, true);
    return;
  }

  const boughtIds = boughtItems.map((i) => i.id);
  const { error: deleteErr } = await supabase
    .from('shopping_list_items')
    .delete()
    .in('id', boughtIds);

  if (deleteErr) {
    showToast(`Moved to Pantry, but cleanup failed: ${deleteErr.message}`, true);
  }

  state.pantry = [...(insertedPantry || []), ...state.pantry];
  state.shoppingList = state.shoppingList.filter(
    (item) => !boughtIds.includes(item.id),
  );
  renderActiveView();
  showToast(`Moved ${boughtItems.length} item${boughtItems.length === 1 ? '' : 's'} to Pantry!`);
}

async function handleDeletePantryItem(id) {
  if (!ensureAuthedOrWarn()) return;
  const { error } = await supabase.from('pantry_items').delete().eq('id', id);
  if (error) {
    showToast(`Delete failed: ${error.message}`, true);
    return;
  }
  state.pantry = state.pantry.filter((item) => item.id !== id);
  renderActiveView();
}

async function handleFetchSuggestions() {
  if (!ensureAuthedOrWarn()) return;

  state.suggestionsLoading = true;
  state.suggestionsError = null;
  renderActiveView();

  try {
    const favourites = state.recipes.filter((r) => r.is_favourite);
    const { data, error } = await supabase.functions.invoke('suggest-recipes', {
      body: {
        favourites,
        pantry: state.pantry,
      },
    });

    if (error) {
      let friendly = error.message || 'Failed to invoke AI suggestion service.';
      if (error.context && typeof error.context.json === 'function') {
        try {
          const payload = await error.context.json();
          if (payload?.message) friendly = payload.message;
        } catch {
          // keep default message
        }
      }
      state.suggestionsError = friendly;
      state.suggestionsLoading = false;
      renderActiveView();
      return;
    }

    state.suggestions = Array.isArray(data?.suggestions) ? data.suggestions : [];
    state.savedSuggestionIndexes = [];
    state.suggestionsLoading = false;
    renderActiveView();
  } catch (err) {
    state.suggestionsError = err instanceof Error ? err.message : 'Unexpected error.';
    state.suggestionsLoading = false;
    renderActiveView();
  }
}

async function handleSaveSuggestionToFavourites(index) {
  if (!ensureAuthedOrWarn()) return;
  const suggestion = state.suggestions[index];
  if (!suggestion) return;

  const { data, error } = await supabase
    .from('recipes')
    .insert({
      user_id: state.session.user.id,
      title: suggestion.name,
      url: null,
      platform: 'Galley AI',
      notes: suggestion.description || '',
      tags: Array.isArray(suggestion.tags) ? suggestion.tags : [],
      is_favourite: true,
      source_type: 'ai_suggestion',
      ingredients: Array.isArray(suggestion.ingredients) ? suggestion.ingredients : [],
      instructions: Array.isArray(suggestion.instructions) ? suggestion.instructions : [],
      cooking_time: suggestion.cooking_time || '',
      rating: null,
      cooked_it: false,
    })
    .select()
    .single();

  if (error) {
    showToast(`Could not save suggestion: ${error.message}`, true);
    return;
  }

  state.recipes = [data, ...state.recipes];
  if (!state.savedSuggestionIndexes.includes(index)) {
    state.savedSuggestionIndexes = [...state.savedSuggestionIndexes, index];
  }
  renderActiveView();
  showToast(`Saved "${suggestion.name}" to Favourites!`);
}

// Global Click Delegation
document.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action], .nav-tab');
  if (!target) {
    if (event.target === els.modalBackdrop) closeModal();
    return;
  }

  if (target.classList.contains('nav-tab')) {
    const nextTab = target.dataset.tab;
    if (nextTab && nextTab !== state.activeTab) {
      state.activeTab = nextTab;
      renderActiveView();
    }
    return;
  }

  const action = target.dataset.action;

  switch (action) {
    case 'retry-auth':
      await loadAllData();
      break;
    case 'switch-tab':
      state.activeTab = target.dataset.tab || 'videos';
      renderActiveView();
      break;
    case 'open-add-video':
      openModal(renderAddVideoModalHtml());
      break;
    case 'fetch-video-preview':
      await handleFetchVideoPreview();
      break;
    case 'close-modal':
      closeModal();
      break;
    case 'append-video-tag': {
      const input = document.getElementById('video-tags-input');
      if (input) {
        const current = parseTagsInput(input.value);
        const tagToAdd = target.dataset.tag;
        if (tagToAdd && !current.includes(tagToAdd)) {
          current.push(tagToAdd);
          input.value = current.join(', ');
        }
      }
      break;
    }
    case 'filter-video-tag':
      state.videoTagFilter = target.dataset.tag || '';
      renderActiveView();
      break;
    case 'reset-video-filters':
      state.videoSearch = '';
      state.videoTagFilter = '';
      renderActiveView();
      break;
    case 'toggle-favourite':
      event.stopPropagation();
      await handleToggleFavourite(Number(target.dataset.id));
      break;
    case 'confirm-delete-recipe':
      event.stopPropagation();
      handleConfirmDeleteRecipe(Number(target.dataset.id));
      break;
    case 'delete-recipe-confirmed':
      await handleDeleteRecipeConfirmed(Number(target.dataset.id));
      break;
    case 'open-favourite-detail':
      openDetailOverlay(Number(target.dataset.id));
      break;
    case 'close-detail':
      closeDetailOverlay();
      break;
    case 'set-detail-rating': {
      if (!state.detailDraft) break;
      const val = Number(target.dataset.rating);
      state.detailDraft.rating = val === 0 ? null : val;
      renderDetailOverlay();
      await persistDetailPartial(
        { rating: state.detailDraft.rating },
        state.detailDraft.rating ? `Rated ${state.detailDraft.rating}/5 stars` : 'Rating cleared',
      );
      break;
    }
    case 'set-cook-time': {
      if (!state.detailDraft) break;
      state.detailDraft.cooking_time = target.dataset.time || '';
      renderDetailOverlay();
      break;
    }
    case 'cycle-ingredient-scale': {
      if (!state.detailDraft) break;
      const steps = [1, 2, 3, 0.5];
      const current = Number(state.detailDraft.ingredientScale || 1);
      const nextIdx = (steps.indexOf(current) + 1) % steps.length;
      state.detailDraft.ingredientScale = steps[nextIdx];
      renderDetailOverlay();
      break;
    }
    case 'toggle-edit-ingredients':
      if (!state.detailDraft) break;
      if (state.detailDraft.ingredients.length === 0 && !state.detailDraft.editingIngredients) {
        state.detailDraft.ingredients.push({ name: '', quantity: '1', unit: '' });
        state.detailDraft.editingIngredients = true;
      } else {
        state.detailDraft.editingIngredients = !state.detailDraft.editingIngredients;
      }
      renderDetailOverlay();
      break;
    case 'toggle-ingredient-check': {
      if (!state.detailDraft) break;
      const idx = Number(target.dataset.index);
      const checked = Array.isArray(state.detailDraft.checkedIngredients)
        ? state.detailDraft.checkedIngredients
        : [];
      state.detailDraft.checkedIngredients = checked.includes(idx)
        ? checked.filter((i) => i !== idx)
        : [...checked, idx];
      renderDetailOverlay();
      break;
    }
    case 'edit-ingredient-row': {
      if (!state.detailDraft) break;
      const idx = Number(target.dataset.index);
      state.detailDraft.editingIngredients = true;
      renderDetailOverlay();
      const nameInput = els.detailOverlay.querySelector(
        `input[data-ing-field="name"][data-index="${idx}"]`,
      );
      if (nameInput) nameInput.focus();
      break;
    }
    case 'add-detail-ingredient':
      if (!state.detailDraft) break;
      state.detailDraft.editingIngredients = true;
      state.detailDraft.ingredients.push({ name: '', quantity: '1', unit: '' });
      renderDetailOverlay();
      break;
    case 'extract-recipe-ingredients':
      await handleExtractRecipeIngredients();
      break;
    case 'remove-detail-ingredient': {
      if (!state.detailDraft) break;
      const idx = Number(target.dataset.index);
      state.detailDraft.ingredients.splice(idx, 1);
      renderDetailOverlay();
      break;
    }
    case 'add-detail-step':
      if (!state.detailDraft) break;
      state.detailDraft.instructions.push('');
      renderDetailOverlay();
      break;
    case 'remove-detail-step': {
      if (!state.detailDraft) break;
      const idx = Number(target.dataset.index);
      state.detailDraft.instructions.splice(idx, 1);
      renderDetailOverlay();
      break;
    }
    case 'save-detail':
      await handleSaveDetailChanges();
      break;
    case 'add-missing-to-shopping':
      await handleAddMissingToShopping();
      break;
    case 'switch-groceries-section':
      state.groceriesSection = target.dataset.section || 'shopping';
      renderActiveView();
      break;
    case 'delete-shopping-item':
      await handleDeleteShoppingItem(Number(target.dataset.id));
      break;
    case 'move-bought-to-pantry':
      await handleMoveBoughtToPantry();
      break;
    case 'delete-pantry-item':
      await handleDeletePantryItem(Number(target.dataset.id));
      break;
    case 'open-edit-pantry': {
      const item = state.pantry.find((p) => p.id === Number(target.dataset.id));
      if (item) openModal(renderEditPantryModalHtml(item));
      break;
    }
    case 'fetch-suggestions':
      await handleFetchSuggestions();
      break;
    case 'save-suggestion-favourite':
      await handleSaveSuggestionToFavourites(Number(target.dataset.index));
      break;
    default:
      break;
  }
});

// Top Header + and FAB +
els.headerAddBtn.addEventListener('click', () => {
  openModal(renderAddVideoModalHtml());
});
els.videosFab.addEventListener('click', () => {
  openModal(renderAddVideoModalHtml());
});

// Input & Change Listeners
document.addEventListener('input', (event) => {
  const target = event.target;

  if (target.id === 'video-search-input') {
    state.videoSearch = target.value;
    renderActiveView();
    return;
  }

  if (target.id === 'video-url-input') {
    const preview = document.getElementById('detected-platform-preview');
    if (preview) {
      const platform = detectPlatform(target.value);
      preview.innerHTML = `Platform: <span class="platform-pill">${escapeHtml(platform)}</span>`;
    }
    const derivedThumb = deriveThumbnailFromUrl(target.value);
    const thumbInput = document.getElementById('video-thumb-input');
    if (derivedThumb && thumbInput && !thumbInput.value.trim()) {
      thumbInput.value = derivedThumb;
      updateModalThumbPreview(derivedThumb);
    }
    return;
  }

  if (target.id === 'video-thumb-input') {
    updateModalThumbPreview(target.value);
    return;
  }

  if (target.dataset.detailField && state.detailDraft) {
    state.detailDraft[target.dataset.detailField] = target.value;
    return;
  }

  if (target.dataset.ingField && state.detailDraft) {
    const idx = Number(target.dataset.index);
    if (state.detailDraft.ingredients[idx]) {
      state.detailDraft.ingredients[idx][target.dataset.ingField] = target.value;
    }
    return;
  }

  if (target.dataset.stepIndex !== undefined && state.detailDraft) {
    const idx = Number(target.dataset.stepIndex);
    state.detailDraft.instructions[idx] = target.value;
  }
});

document.addEventListener('click', (event) => {
  if (event.target.id === 'video-search-clear') {
    state.videoSearch = '';
    renderActiveView();
  }
});

document.addEventListener('change', async (event) => {
  const target = event.target;
  const action = target.dataset.action;

  if (target.id === 'video-url-input') {
    const thumbInput = document.getElementById('video-thumb-input');
    if (thumbInput && !thumbInput.value.trim() && sanitizeExternalUrl(target.value)) {
      await handleFetchVideoPreview(true);
    }
    return;
  }

  if (action === 'toggle-detail-cooked' && state.detailDraft) {
    state.detailDraft.cooked_it = target.checked;
    await persistDetailPartial(
      { cooked_it: target.checked },
      target.checked ? 'Marked as cooked!' : 'Unmarked cooked status',
    );
    return;
  }

  if (action === 'toggle-shopping-item') {
    await handleToggleShoppingItem(Number(target.dataset.id), target.checked);
  }
});

// Form Submissions
document.addEventListener('submit', async (event) => {
  const form = event.target;

  if (form.id === 'add-video-form') {
    event.preventDefault();
    if (!ensureAuthedOrWarn()) return;

    const formData = new FormData(form);
    const rawUrl = String(formData.get('url') || '');
    const safeUrl = sanitizeExternalUrl(rawUrl);
    const rawThumb = String(formData.get('thumbnail_url') || '');
    const safeThumb =
      sanitizeExternalUrl(rawThumb) || deriveThumbnailFromUrl(safeUrl);
    const title = String(formData.get('title') || '').trim();
    const notes = String(formData.get('notes') || '').trim();
    const tags = parseTagsInput(formData.get('tags'));

    if (!safeUrl) {
      showToast('Please enter a valid http/https video link.', true);
      return;
    }
    if (!title) {
      showToast('Please enter a recipe title.', true);
      return;
    }

    const submitBtn = document.getElementById('save-video-submit');
    if (submitBtn) submitBtn.disabled = true;

    const platform = detectPlatform(safeUrl);
    const { data, error } = await supabase
      .from('recipes')
      .insert({
        user_id: state.session.user.id,
        title,
        url: safeUrl,
        thumbnail_url: safeThumb,
        platform,
        notes,
        tags,
        is_favourite: false,
        source_type: 'video',
      })
      .select()
      .single();

    if (submitBtn) submitBtn.disabled = false;

    if (error) {
      showToast(`Could not save recipe: ${error.message}`, true);
      return;
    }

    state.recipes = [data, ...state.recipes];
    closeModal();
    renderActiveView();
    const shouldAutoExtract = formData.get('auto_extract') === 'on';
    if (shouldAutoExtract) {
      openDetailOverlay(data.id);
      await handleExtractRecipeIngredients();
    } else {
      showToast('Recipe saved to All Recipes!');
    }
    return;
  }

  if (form.id === 'add-shopping-form') {
    event.preventDefault();
    if (!ensureAuthedOrWarn()) return;

    const formData = new FormData(form);
    const name = String(formData.get('name') || '').trim();
    const quantity = String(formData.get('quantity') || '1').trim() || '1';
    if (!name) return;

    const { data, error } = await supabase
      .from('shopping_list_items')
      .insert({
        user_id: state.session.user.id,
        name,
        quantity,
        unit: '',
        checked: false,
      })
      .select()
      .single();

    if (error) {
      showToast(`Could not add item: ${error.message}`, true);
      return;
    }

    state.shoppingList = [data, ...state.shoppingList];
    renderActiveView();
    showToast(`Added "${name}" to Shopping List`);
    return;
  }

  if (form.id === 'add-pantry-form') {
    event.preventDefault();
    if (!ensureAuthedOrWarn()) return;

    const formData = new FormData(form);
    const name = String(formData.get('name') || '').trim();
    const quantity = String(formData.get('quantity') || '1').trim() || '1';
    const unit = String(formData.get('unit') || '').trim();
    const expiryDate = String(formData.get('expiry_date') || '').trim() || null;
    if (!name) return;

    const { data, error } = await supabase
      .from('pantry_items')
      .insert({
        user_id: state.session.user.id,
        name,
        quantity,
        unit,
        expiry_date: expiryDate,
      })
      .select()
      .single();

    if (error) {
      showToast(`Could not add to Pantry: ${error.message}`, true);
      return;
    }

    state.pantry = [data, ...state.pantry];
    renderActiveView();
    showToast(`Stocked "${name}" in Pantry`);
    return;
  }

  if (form.id === 'edit-pantry-form') {
    event.preventDefault();
    if (!ensureAuthedOrWarn()) return;

    const id = Number(form.dataset.id);
    const formData = new FormData(form);
    const name = String(formData.get('name') || '').trim();
    const quantity = String(formData.get('quantity') || '1').trim() || '1';
    const unit = String(formData.get('unit') || '').trim();
    const expiryDate = String(formData.get('expiry_date') || '').trim() || null;
    if (!name) return;

    const { data, error } = await supabase
      .from('pantry_items')
      .update({
        name,
        quantity,
        unit,
        expiry_date: expiryDate,
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      showToast(`Could not update Pantry item: ${error.message}`, true);
      return;
    }

    state.pantry = state.pantry.map((item) => (item.id === id ? data : item));
    closeModal();
    renderActiveView();
    showToast(`Updated "${name}"`);
  }
});

// Boot: 2.5s Splash Screen + Background Data Load
function init() {
  loadAllData();

  setTimeout(() => {
    els.splash.classList.add('fade-out');
    els.mainApp.classList.remove('hidden');
    els.mainApp.setAttribute('aria-hidden', 'false');

    setTimeout(() => {
      els.splash.classList.add('hidden');
    }, 460);
  }, 2500);
}

init();

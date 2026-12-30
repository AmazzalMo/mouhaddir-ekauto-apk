/**
 * catalog-commercial — Main UI Controller
 * Standalone, mobile-first PWA for commercial auto-parts catalog.
 * Starts completely empty (0 products, 0 images).
 */
(function () {
  'use strict';

  const state = {
    items: [],
    filtered: [],
    viewMode: 'grid',
    editingId: null,
    deletingItem: null,
    quickPhotoTargetId: null,
    pendingImageDataUrl: '',
    pendingImageBlob: null,
    deferredInstallPrompt: null,
    filters: {
      search: '',
      category: 'all',
      make: 'all',
      model: 'all',
      year: 'all'
    }
  };

  /* ------------------------------------------------------------------------
     DOM Helpers
     ------------------------------------------------------------------------ */
  const $ = (id) => document.getElementById(id);

  const els = {
    grid: $('catalog-grid'),
    emptyState: $('empty-state'),
    emptyTitle: $('empty-title'),
    emptyDesc: $('empty-desc'),
    emptyAddBtn: $('empty-add-btn'),
    emptyResetBtn: $('empty-reset-btn'),
    resultsCount: $('results-count'),
    searchInput: $('search-input'),
    clearSearchBtn: $('clear-search-btn'),
    categorySelect: $('category-select'),
    makeSelect: $('make-select'),
    modelSelect: $('model-select'),
    yearSelect: $('year-select'),
    clearFiltersBtn: $('clear-filters-btn'),
    mobileFiltersToggle: $('mobile-filters-toggle-btn'),
    filterCascadeBar: $('filter-cascade-bar'),
    viewGridBtn: $('view-grid-btn'),
    viewListBtn: $('view-list-btn'),
    newProductBtn: $('new-product-btn'),
    fabAddBtn: $('fab-add-btn'),
    quickPhotoInput: $('quick-photo-input'),
    installBtn: $('install-pwa-btn'),
    openCloudBtn: $('open-cloud-btn'),
    syncStatusLabel: $('sync-status-label'),

    // Product modal
    productModal: $('product-modal'),
    productModalTitle: $('product-modal-title'),
    productModalClose: $('product-modal-close'),
    productForm: $('product-form'),
    productCancelBtn: $('product-cancel-btn'),
    productSaveBtn: $('product-save-btn'),
    modalPhotoPreview: $('modal-photo-preview'),
    formPhotoInput: $('form-photo-input'),
    removePhotoBtn: $('remove-photo-btn'),
    fReference: $('f-reference'),
    fPrice: $('f-price'),
    fName: $('f-name'),
    fBrand: $('f-brand'),
    fCategory: $('f-category'),
    fEquiv: $('f-equiv'),
    fVehMake: $('f-veh-make'),
    fVehModel: $('f-veh-model'),
    fVehYears: $('f-veh-years'),
    fNotes: $('f-notes'),
    fVehicles: $('f-vehicles'),
    brandsList: $('brands-datalist'),
    categoriesList: $('categories-datalist'),
    makesList: $('makes-datalist'),
    modelsList: $('models-datalist'),

    // Zoom modal
    zoomModal: $('zoom-modal'),
    zoomImg: $('zoom-img'),
    zoomTitle: $('zoom-title'),
    zoomSub: $('zoom-sub'),
    zoomPriceFooter: $('zoom-price-footer'),
    zoomCloseBtn: $('zoom-close-btn'),

    // Delete modal
    deleteModal: $('delete-modal'),
    deleteModalClose: $('delete-modal-close'),
    deleteTargetLabel: $('delete-target-label'),
    deleteCancelBtn: $('delete-cancel-btn'),
    deleteConfirmBtn: $('delete-confirm-btn'),

    // Cloud modal
    cloudModal: $('cloud-modal'),
    cloudModalClose: $('cloud-modal-close'),
    cfgUrl: $('cfg-url'),
    cfgKey: $('cfg-key'),
    cfgTable: $('cfg-table'),
    cfgBucket: $('cfg-bucket'),
    cloudClearBtn: $('cloud-clear-btn'),
    cloudSyncNowBtn: $('cloud-sync-now-btn'),
    cloudSaveBtn: $('cloud-save-btn'),

    toastContainer: $('toast-container')
  };

  /* ------------------------------------------------------------------------
     Utility Functions
     ------------------------------------------------------------------------ */
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatPrice(val) {
    const n = Number(val) || 0;
    return n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function norm(s) {
    return String(s ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  function showToast(message, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type === 'success' ? 'toast-success' : type === 'error' ? 'toast-error' : ''}`;
    el.textContent = message;
    els.toastContainer.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3200);
  }

  function parseYearsFromItem(item) {
    const text = `${item.vehicle_years || ''} ${item.vehicles || ''}`;
    const years = new Set();
    const rangeRe = /\b(19\d{2}|20\d{2})\s*[-–/]\s*(19\d{2}|20\d{2})\b/g;
    let m;
    while ((m = rangeRe.exec(text)) !== null) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      if (b >= a && b - a <= 40) {
        for (let y = a; y <= b; y++) years.add(String(y));
      }
    }
    const singleRe = /\b(19\d{2}|20\d{2})\b/g;
    while ((m = singleRe.exec(text)) !== null) {
      years.add(m[1]);
    }
    return Array.from(years);
  }

  function uniqueSorted(values) {
    return Array.from(new Set(values.map((v) => String(v || '').trim()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }));
  }

  function updateDatalists() {
    const fill = (dl, values) => {
      dl.innerHTML = values.map((v) => `<option value="${escapeHtml(v)}"></option>`).join('');
    };
    fill(els.brandsList, uniqueSorted(state.items.map((i) => i.brand)));
    fill(els.categoriesList, uniqueSorted(state.items.map((i) => i.category)));
    fill(els.makesList, uniqueSorted(state.items.map((i) => i.vehicle_make)));
    fill(els.modelsList, uniqueSorted(state.items.map((i) => i.vehicle_model)));
  }

  /* ------------------------------------------------------------------------
     Sync Status Indicator
     ------------------------------------------------------------------------ */
  function updateSyncPill(mode = 'idle', labelOverride = null) {
    const cfg = window.CatalogStorage.getCloudConfig();
    els.openCloudBtn.classList.remove('is-cloud', 'is-syncing', 'is-error');
    if (mode === 'syncing') {
      els.openCloudBtn.classList.add('is-syncing');
      els.syncStatusLabel.textContent = labelOverride || 'Sync...';
      return;
    }
    if (mode === 'error') {
      els.openCloudBtn.classList.add('is-error');
      els.syncStatusLabel.textContent = labelOverride || 'Erreur Sync';
      return;
    }
    if (cfg.enabled) {
      els.openCloudBtn.classList.add('is-cloud');
      els.syncStatusLabel.textContent = labelOverride || (navigator.onLine ? 'Supabase Sync' : 'Hors-ligne');
    } else {
      els.syncStatusLabel.textContent = labelOverride || 'Local (IndexedDB)';
    }
  }

  /* ------------------------------------------------------------------------
     Populate Cascading Filter Dropdowns (Catégorie, Marque, Modèle, Année)
     ------------------------------------------------------------------------ */
  function rebuildFilterDropdowns() {
    const categories = uniqueSorted(state.items.map((i) => i.category));
    const makes = uniqueSorted(state.items.map((i) => i.vehicle_make || i.brand));

    const prevCat = state.filters.category;
    els.categorySelect.innerHTML =
      `<option value="all">Toutes catégories</option>` +
      categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    state.filters.category = categories.includes(prevCat) ? prevCat : 'all';
    els.categorySelect.value = state.filters.category;

    const prevMake = state.filters.make;
    els.makeSelect.innerHTML =
      `<option value="all">Toutes marques</option>` +
      makes.map((mk) => `<option value="${escapeHtml(mk)}">${escapeHtml(mk)}</option>`).join('');
    state.filters.make = makes.includes(prevMake) ? prevMake : 'all';
    els.makeSelect.value = state.filters.make;

    // Models depend on selected make (or all items if make === 'all' and models exist)
    const makeFiltered = state.filters.make === 'all'
      ? state.items
      : state.items.filter((i) => norm(i.vehicle_make) === norm(state.filters.make) || norm(i.brand) === norm(state.filters.make));

    const models = uniqueSorted(makeFiltered.map((i) => i.vehicle_model));
    const enableModel = state.filters.make !== 'all' && models.length > 0;
    els.modelSelect.disabled = !enableModel;
    const prevModel = state.filters.model;
    els.modelSelect.innerHTML =
      `<option value="all">Tous modèles</option>` +
      models.map((md) => `<option value="${escapeHtml(md)}">${escapeHtml(md)}</option>`).join('');
    state.filters.model = enableModel && models.includes(prevModel) ? prevModel : 'all';
    els.modelSelect.value = state.filters.model;

    // Years depend on selected make/model
    const modelFiltered = state.filters.model === 'all'
      ? makeFiltered
      : makeFiltered.filter((i) => norm(i.vehicle_model) === norm(state.filters.model));

    const yearsSet = new Set();
    modelFiltered.forEach((i) => parseYearsFromItem(i).forEach((y) => yearsSet.add(y)));
    const years = Array.from(yearsSet).sort((a, b) => Number(b) - Number(a));
    const enableYear = (state.filters.make !== 'all' || state.filters.model !== 'all') && years.length > 0;
    els.yearSelect.disabled = !enableYear;
    const prevYear = state.filters.year;
    els.yearSelect.innerHTML =
      `<option value="all">Toutes années</option>` +
      years.map((y) => `<option value="${escapeHtml(y)}">${escapeHtml(y)}</option>`).join('');
    state.filters.year = enableYear && years.includes(prevYear) ? prevYear : 'all';
    els.yearSelect.value = state.filters.year;

    const hasActive =
      state.filters.category !== 'all' ||
      state.filters.make !== 'all' ||
      state.filters.model !== 'all' ||
      state.filters.year !== 'all';
    els.clearFiltersBtn.classList.toggle('is-active', hasActive);
    els.mobileFiltersToggle.classList.toggle('has-active', hasActive);
  }

  /* ------------------------------------------------------------------------
     Filtering & Rendering
     ------------------------------------------------------------------------ */
  function applyFiltersAndRender() {
    rebuildFilterDropdowns();
    const q = norm(state.filters.search);
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

    state.filtered = state.items.filter((item) => {
      if (state.filters.category !== 'all' && norm(item.category) !== norm(state.filters.category)) {
        return false;
      }
      if (state.filters.make !== 'all') {
        const matchMake =
          norm(item.vehicle_make) === norm(state.filters.make) ||
          norm(item.brand) === norm(state.filters.make);
        if (!matchMake) return false;
      }
      if (state.filters.model !== 'all' && norm(item.vehicle_model) !== norm(state.filters.model)) {
        return false;
      }
      if (state.filters.year !== 'all') {
        const itemYears = parseYearsFromItem(item);
        if (!itemYears.includes(state.filters.year)) return false;
      }
      if (tokens.length) {
        const haystack = norm(
          [
            item.reference,
            item.equivalences,
            item.name,
            item.brand,
            item.category,
            item.vehicles,
            item.vehicle_make,
            item.vehicle_model,
            item.vehicle_years,
            item.notes
          ].join(' ')
        );
        for (const t of tokens) {
          if (!haystack.includes(t)) return false;
        }
      }
      return true;
    });

    renderCatalog();
  }

  function buildVehicleDisplay(item) {
    if (item.vehicles) return item.vehicles;
    const parts = [item.vehicle_make, item.vehicle_model].filter(Boolean).join(' ');
    if (parts && item.vehicle_years) return `${parts} (${item.vehicle_years})`;
    return parts || item.vehicle_years || '';
  }

  function renderCatalog() {
    const total = state.items.length;
    const count = state.filtered.length;
    const label = count > 1 ? 'références' : 'référence';
    els.resultsCount.innerHTML =
      total === count
        ? `<strong>${count}</strong> ${label}`
        : `<strong>${count}</strong> / ${total} ${label}`;

    els.grid.classList.toggle('list-view', state.viewMode === 'list');
    els.viewGridBtn.classList.toggle('active', state.viewMode === 'grid');
    els.viewListBtn.classList.toggle('active', state.viewMode === 'list');

    if (count === 0) {
      els.grid.innerHTML = '';
      els.emptyState.classList.remove('hidden');
      if (total === 0) {
        els.emptyTitle.textContent = 'Votre catalogue est vide';
        els.emptyDesc.textContent =
          "Aucune référence ni photo n'a été importée. Ajoutez vos produits manuellement pour démarrer votre catalogue commercial.";
        els.emptyResetBtn.classList.add('hidden');
      } else {
        els.emptyTitle.textContent = 'Aucun produit trouvé';
        els.emptyDesc.textContent = 'Essayez une autre référence, marque, modèle ou réinitialisez les filtres.';
        els.emptyResetBtn.classList.remove('hidden');
      }
      return;
    }

    els.emptyState.classList.add('hidden');
    els.grid.innerHTML = state.filtered
      .map((item) => {
        const vehText = buildVehicleDisplay(item);
        const hasImg = Boolean(item.image_url);
        const imgSection = hasImg
          ? `
            <div class="part-img-box" data-action="zoom" data-id="${escapeHtml(item.id)}" title="Cliquer pour zoomer">
              ${item.brand ? `<span class="brand-badge">${escapeHtml(item.brand)}</span>` : ''}
              <img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.name)}" loading="lazy" />
              <span class="zoom-hint">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4">
                  <circle cx="11" cy="11" r="8"></circle>
                  <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                  <line x1="11" y1="8" x2="11" y2="14"></line>
                  <line x1="8" y1="11" x2="14" y2="11"></line>
                </svg>
                Cliquer pour zoomer
              </span>
            </div>`
          : `
            <div class="part-img-box">
              ${item.brand ? `<span class="brand-badge">${escapeHtml(item.brand)}</span>` : ''}
              <div class="part-img-placeholder" data-action="add-photo" data-id="${escapeHtml(item.id)}" title="Ajouter une photo">
                <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.8">
                  <rect x="3" y="5" width="18" height="14" rx="2"></rect>
                  <circle cx="12" cy="12" r="3"></circle>
                  <path d="M8 5l1.5-2h5L16 5"></path>
                </svg>
                <span>Ajouter une photo</span>
              </div>
            </div>`;

        return `
          <article class="part-card" data-id="${escapeHtml(item.id)}">
            ${imgSection}
            <div class="part-body">
              <div class="part-top-meta">
                <span class="part-category">${escapeHtml(item.category || 'Non classé')}</span>
                <div class="part-price">${formatPrice(item.price_dh)} <span>DH</span></div>
              </div>
              <h3 class="part-title">${escapeHtml(item.name)}</h3>
              <div class="part-ref-box">
                <div class="part-ref-row">
                  <span class="part-ref-label">Réf :</span>
                  <span class="part-ref-value">${escapeHtml(item.reference)}</span>
                </div>
                ${
                  item.equivalences
                    ? `<div class="part-ref-row">
                        <span class="part-ref-label">Équiv :</span>
                        <span class="part-equiv-value">${escapeHtml(item.equivalences)}</span>
                      </div>`
                    : ''
                }
              </div>
              ${
                vehText
                  ? `<div class="part-vehicles">
                      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M5 17h14l-1.5-5h-11L5 17z"></path>
                        <circle cx="7.5" cy="17.5" r="1.5"></circle>
                        <circle cx="16.5" cy="17.5" r="1.5"></circle>
                        <path d="M6.5 12L8 7h8l1.5 5"></path>
                      </svg>
                      <span>${escapeHtml(vehText)}</span>
                    </div>`
                  : ''
              }
              ${
                item.notes
                  ? `<div style="font-size:0.75rem;color:var(--text-light);">${escapeHtml(item.notes)}</div>`
                  : ''
              }
            </div>
            <div class="part-actions">
              <button class="btn btn-outline btn-sm" type="button" data-action="edit" data-id="${escapeHtml(item.id)}">
                ✏️ Modifier
              </button>
              <button class="btn btn-outline btn-sm" type="button" data-action="add-photo" data-id="${escapeHtml(item.id)}">
                📷 Ajouter une photo
              </button>
              <button class="btn btn-danger-outline btn-sm" type="button" data-action="delete" data-id="${escapeHtml(item.id)}">
                🗑️ Supprimer
              </button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  /* ------------------------------------------------------------------------
     Product Modal (Add / Edit)
     ------------------------------------------------------------------------ */
  function updateModalPhotoPreview() {
    if (state.pendingImageDataUrl) {
      els.modalPhotoPreview.innerHTML = `<img src="${escapeHtml(state.pendingImageDataUrl)}" alt="Aperçu" />`;
      els.removePhotoBtn.classList.remove('hidden');
    } else {
      els.modalPhotoPreview.innerHTML = `<span>Aucune photo</span>`;
      els.removePhotoBtn.classList.add('hidden');
    }
  }

  function openProductModal(item = null) {
    state.editingId = item ? item.id : null;
    state.pendingImageBlob = null;
    state.pendingImageDataUrl = item ? item.image_url || '' : '';

    els.productModalTitle.textContent = item ? 'Modifier la référence' : '+ Nouvelle référence';
    els.fReference.value = item ? item.reference || '' : '';
    els.fPrice.value = item ? item.price_dh ?? '' : '';
    els.fName.value = item ? item.name || '' : '';
    els.fBrand.value = item ? item.brand || '' : '';
    els.fCategory.value = item ? item.category || '' : '';
    els.fEquiv.value = item ? item.equivalences || '' : '';
    els.fVehMake.value = item ? item.vehicle_make || '' : '';
    els.fVehModel.value = item ? item.vehicle_model || '' : '';
    els.fVehYears.value = item ? item.vehicle_years || '' : '';
    els.fNotes.value = item ? item.notes || '' : '';
    els.fVehicles.value = item ? item.vehicles || '' : '';
    els.formPhotoInput.value = '';

    updateDatalists();
    updateModalPhotoPreview();
    els.productModal.classList.remove('hidden');
    setTimeout(() => els.fReference.focus(), 60);
  }

  function closeProductModal() {
    els.productModal.classList.add('hidden');
    state.editingId = null;
    state.pendingImageBlob = null;
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    const reference = els.fReference.value.trim();
    const name = els.fName.value.trim();
    const price = Number(els.fPrice.value);

    if (!reference || !name || Number.isNaN(price) || price < 0) {
      showToast('Veuillez remplir Référence, Nom et Prix (DH).', 'error');
      return;
    }

    const existing = state.editingId ? state.items.find((x) => x.id === state.editingId) : null;
    const payload = {
      id: existing ? existing.id : undefined,
      created_at: existing ? existing.created_at : undefined,
      image_path: existing && state.pendingImageDataUrl === existing.image_url ? existing.image_path : '',
      image_url: state.pendingImageDataUrl,
      reference,
      name,
      price_dh: price,
      brand: els.fBrand.value.trim(),
      category: els.fCategory.value.trim(),
      equivalences: els.fEquiv.value.trim(),
      vehicle_make: els.fVehMake.value.trim(),
      vehicle_model: els.fVehModel.value.trim(),
      vehicle_years: els.fVehYears.value.trim(),
      notes: els.fNotes.value.trim(),
      vehicles: els.fVehicles.value.trim()
    };

    els.productSaveBtn.disabled = true;
    els.productSaveBtn.textContent = 'Enregistrement...';
    try {
      const res = await window.CatalogStorage.saveItem(payload, state.pendingImageBlob);
      await reloadItems();
      closeProductModal();
      if (res.cloudError) {
        showToast('Enregistré localement (sync Supabase en attente).', 'info');
        updateSyncPill('error', 'Sync en attente');
      } else if (res.cloudSynced) {
        showToast('Référence enregistrée et synchronisée !', 'success');
        updateSyncPill('idle');
      } else {
        showToast(existing ? 'Référence modifiée.' : 'Référence ajoutée.', 'success');
      }
    } catch (err) {
      showToast(`Erreur : ${err.message}`, 'error');
    } finally {
      els.productSaveBtn.disabled = false;
      els.productSaveBtn.textContent = 'Enregistrer';
    }
  }

  /* ------------------------------------------------------------------------
     Zoom Modal
     ------------------------------------------------------------------------ */
  function openZoomModal(item) {
    if (!item || !item.image_url) return;
    els.zoomImg.src = item.image_url;
    els.zoomTitle.textContent = item.name;
    els.zoomSub.textContent = item.brand ? `${item.brand} • Réf: ${item.reference}` : `Réf: ${item.reference}`;
    els.zoomPriceFooter.textContent = `${formatPrice(item.price_dh)} DH`;
    els.zoomModal.classList.remove('hidden');
  }

  function closeZoomModal() {
    els.zoomModal.classList.add('hidden');
    els.zoomImg.src = '';
  }

  /* ------------------------------------------------------------------------
     Delete Modal
     ------------------------------------------------------------------------ */
  function openDeleteModal(item) {
    state.deletingItem = item;
    els.deleteTargetLabel.textContent = `${item.reference} — ${item.name}`;
    els.deleteModal.classList.remove('hidden');
  }

  function closeDeleteModal() {
    state.deletingItem = null;
    els.deleteModal.classList.add('hidden');
  }

  async function confirmDelete() {
    if (!state.deletingItem) return;
    els.deleteConfirmBtn.disabled = true;
    try {
      await window.CatalogStorage.deleteItem(state.deletingItem);
      closeDeleteModal();
      await reloadItems();
      showToast('Référence supprimée.', 'success');
    } catch (err) {
      showToast(`Erreur suppression : ${err.message}`, 'error');
    } finally {
      els.deleteConfirmBtn.disabled = false;
    }
  }

  /* ------------------------------------------------------------------------
     Cloud Sync Modal
     ------------------------------------------------------------------------ */
  function openCloudModal() {
    const cfg = window.CatalogStorage.getCloudConfig();
    els.cfgUrl.value = cfg.SUPABASE_URL || '';
    els.cfgKey.value = cfg.SUPABASE_ANON_KEY || '';
    els.cfgTable.value = cfg.TABLE_NAME || 'commercial_catalog';
    els.cfgBucket.value = cfg.BUCKET_NAME || 'commercial_catalog_images';
    els.cloudModal.classList.remove('hidden');
  }

  function closeCloudModal() {
    els.cloudModal.classList.add('hidden');
  }

  async function runSync() {
    updateSyncPill('syncing');
    try {
      const result = await window.CatalogStorage.syncWithCloud();
      await reloadItems();
      if (result.mode === 'local') {
        updateSyncPill('idle');
        showToast('Mode local IndexedDB actif.', 'info');
      } else {
        updateSyncPill('idle');
        showToast(`Sync réussie (${result.total} réf., ↑${result.pushed} ↓${result.pulled})`, 'success');
      }
    } catch (err) {
      updateSyncPill('error');
      showToast(err.message, 'error');
    }
  }

  /* ------------------------------------------------------------------------
     Data Loading & Reset
     ------------------------------------------------------------------------ */
  async function reloadItems() {
    state.items = await window.CatalogStorage.getAll();
    applyFiltersAndRender();
  }

  function resetAllFilters() {
    state.filters = { search: '', category: 'all', make: 'all', model: 'all', year: 'all' };
    els.searchInput.value = '';
    els.clearSearchBtn.classList.add('hidden');
    applyFiltersAndRender();
  }

  /* ------------------------------------------------------------------------
     Event Listeners
     ------------------------------------------------------------------------ */
  function bindEvents() {
    // Search
    els.searchInput.addEventListener('input', () => {
      state.filters.search = els.searchInput.value;
      els.clearSearchBtn.classList.toggle('hidden', !state.filters.search);
      applyFiltersAndRender();
    });

    els.clearSearchBtn.addEventListener('click', () => {
      state.filters.search = '';
      els.searchInput.value = '';
      els.clearSearchBtn.classList.add('hidden');
      els.searchInput.focus();
      applyFiltersAndRender();
    });

    // Filters
    els.categorySelect.addEventListener('change', () => {
      state.filters.category = els.categorySelect.value;
      applyFiltersAndRender();
    });

    els.makeSelect.addEventListener('change', () => {
      state.filters.make = els.makeSelect.value;
      state.filters.model = 'all';
      state.filters.year = 'all';
      applyFiltersAndRender();
    });

    els.modelSelect.addEventListener('change', () => {
      state.filters.model = els.modelSelect.value;
      state.filters.year = 'all';
      applyFiltersAndRender();
    });

    els.yearSelect.addEventListener('change', () => {
      state.filters.year = els.yearSelect.value;
      applyFiltersAndRender();
    });

    els.clearFiltersBtn.addEventListener('click', resetAllFilters);
    els.emptyResetBtn.addEventListener('click', resetAllFilters);

    els.mobileFiltersToggle.addEventListener('click', () => {
      const open = els.filterCascadeBar.classList.toggle('is-open');
      els.mobileFiltersToggle.setAttribute('aria-expanded', String(open));
    });

    // View toggle
    els.viewGridBtn.addEventListener('click', () => {
      state.viewMode = 'grid';
      renderCatalog();
    });
    els.viewListBtn.addEventListener('click', () => {
      state.viewMode = 'list';
      renderCatalog();
    });

    // Add buttons
    els.newProductBtn.addEventListener('click', () => openProductModal(null));
    els.emptyAddBtn.addEventListener('click', () => openProductModal(null));
    els.fabAddBtn.addEventListener('click', () => openProductModal(null));

    // Card delegated actions
    els.grid.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      const action = target.dataset.action;
      const id = target.dataset.id;
      const item = state.items.find((x) => x.id === id);
      if (!item) return;

      if (action === 'zoom') {
        openZoomModal(item);
      } else if (action === 'edit') {
        openProductModal(item);
      } else if (action === 'delete') {
        openDeleteModal(item);
      } else if (action === 'add-photo') {
        state.quickPhotoTargetId = item.id;
        els.quickPhotoInput.value = '';
        els.quickPhotoInput.click();
      }
    });

    // Quick photo upload directly from product card
    els.quickPhotoInput.addEventListener('change', async () => {
      const file = els.quickPhotoInput.files && els.quickPhotoInput.files[0];
      const item = state.items.find((x) => x.id === state.quickPhotoTargetId);
      if (!file || !item) return;
      try {
        const compressed = await window.CatalogStorage.compressImageFile(file);
        const updated = Object.assign({}, item, { image_url: compressed.dataUrl });
        const res = await window.CatalogStorage.saveItem(updated, compressed.blob);
        await reloadItems();
        showToast(res.cloudSynced ? 'Photo ajoutée et synchronisée !' : 'Photo ajoutée.', 'success');
      } catch (err) {
        showToast(`Erreur photo : ${err.message}`, 'error');
      } finally {
        state.quickPhotoTargetId = null;
      }
    });

    // Form photo picker
    els.formPhotoInput.addEventListener('change', async () => {
      const file = els.formPhotoInput.files && els.formPhotoInput.files[0];
      if (!file) return;
      try {
        const compressed = await window.CatalogStorage.compressImageFile(file);
        state.pendingImageDataUrl = compressed.dataUrl;
        state.pendingImageBlob = compressed.blob;
        updateModalPhotoPreview();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    els.removePhotoBtn.addEventListener('click', () => {
      state.pendingImageDataUrl = '';
      state.pendingImageBlob = null;
      els.formPhotoInput.value = '';
      updateModalPhotoPreview();
    });

    // Product modal events
    els.productForm.addEventListener('submit', handleFormSubmit);
    els.productModalClose.addEventListener('click', closeProductModal);
    els.productCancelBtn.addEventListener('click', closeProductModal);
    els.productModal.addEventListener('click', (e) => {
      if (e.target === els.productModal) closeProductModal();
    });

    // Zoom modal events
    els.zoomCloseBtn.addEventListener('click', closeZoomModal);
    els.zoomModal.addEventListener('click', (e) => {
      if (e.target === els.zoomModal || e.target === els.zoomImg) closeZoomModal();
    });

    // Delete modal events
    els.deleteModalClose.addEventListener('click', closeDeleteModal);
    els.deleteCancelBtn.addEventListener('click', closeDeleteModal);
    els.deleteConfirmBtn.addEventListener('click', confirmDelete);
    els.deleteModal.addEventListener('click', (e) => {
      if (e.target === els.deleteModal) closeDeleteModal();
    });

    // Cloud modal events
    els.openCloudBtn.addEventListener('click', openCloudModal);
    els.cloudModalClose.addEventListener('click', closeCloudModal);
    els.cloudModal.addEventListener('click', (e) => {
      if (e.target === els.cloudModal) closeCloudModal();
    });
    els.cloudSaveBtn.addEventListener('click', async () => {
      window.CatalogStorage.saveCloudConfig({
        SUPABASE_URL: els.cfgUrl.value,
        SUPABASE_ANON_KEY: els.cfgKey.value,
        TABLE_NAME: els.cfgTable.value,
        BUCKET_NAME: els.cfgBucket.value
      });
      closeCloudModal();
      updateSyncPill('idle');
      showToast('Configuration enregistrée.', 'success');
      if (window.CatalogStorage.getCloudConfig().enabled) {
        await runSync();
      }
    });
    els.cloudClearBtn.addEventListener('click', () => {
      window.CatalogStorage.clearCloudConfig();
      closeCloudModal();
      updateSyncPill('idle');
      showToast('Mode 100% local (IndexedDB) activé.', 'info');
    });
    els.cloudSyncNowBtn.addEventListener('click', async () => {
      window.CatalogStorage.saveCloudConfig({
        SUPABASE_URL: els.cfgUrl.value,
        SUPABASE_ANON_KEY: els.cfgKey.value,
        TABLE_NAME: els.cfgTable.value,
        BUCKET_NAME: els.cfgBucket.value
      });
      await runSync();
    });

    // Keyboard Escape closes open modals
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!els.zoomModal.classList.contains('hidden')) closeZoomModal();
        else if (!els.deleteModal.classList.contains('hidden')) closeDeleteModal();
        else if (!els.cloudModal.classList.contains('hidden')) closeCloudModal();
        else if (!els.productModal.classList.contains('hidden')) closeProductModal();
      }
    });

    // Online / offline listeners
    window.addEventListener('online', () => {
      updateSyncPill('idle');
      if (window.CatalogStorage.getCloudConfig().enabled) runSync();
    });
    window.addEventListener('offline', () => updateSyncPill('idle'));

    // PWA Install Prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      els.installBtn.classList.remove('hidden');
    });
    els.installBtn.addEventListener('click', async () => {
      if (!state.deferredInstallPrompt) return;
      state.deferredInstallPrompt.prompt();
      await state.deferredInstallPrompt.userChoice.catch(() => {});
      state.deferredInstallPrompt = null;
      els.installBtn.classList.add('hidden');
    });
    window.addEventListener('appinstalled', () => {
      els.installBtn.classList.add('hidden');
      showToast('Application installée !', 'success');
    });
  }

  /* ------------------------------------------------------------------------
     Service Worker Registration & Boot
     ------------------------------------------------------------------------ */
  function registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  async function init() {
    bindEvents();
    registerServiceWorker();
    updateSyncPill('idle');
    await reloadItems();

    if (window.CatalogStorage.getCloudConfig().enabled && navigator.onLine) {
      runSync();
    }
  }

  init();
})();

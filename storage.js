/**
 * catalog-commercial — Standalone Storage Layer
 * 1) Offline-first IndexedDB (`commercial_catalog_db` — completely isolated)
 * 2) Optional Supabase REST + Storage sync (`commercial_catalog` & `commercial_catalog_images`)
 *
 * Starts 100% EMPTY (0 products, 0 images). Never touches store_data.db or b2b_catalog.
 */
(function () {
  'use strict';

  const DB_NAME = 'commercial_catalog_db';
  const DB_VERSION = 1;
  const STORE_ITEMS = 'items';
  const CLOUD_SETTINGS_KEY = 'commercial_catalog_cloud_settings';

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_ITEMS)) {
          const store = db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
          store.createIndex('updated_at', 'updated_at', { unique: false });
          store.createIndex('reference', 'reference', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  function uuid() {
    if (crypto && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  /* ------------------------------------------------------------------------
     IndexedDB Helpers
     ------------------------------------------------------------------------ */
  async function idbGetAll() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ITEMS, 'readonly');
      const req = tx.objectStore(STORE_ITEMS).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbPut(item) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ITEMS, 'readwrite');
      tx.objectStore(STORE_ITEMS).put(item);
      tx.oncomplete = () => resolve(item);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbDelete(id) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ITEMS, 'readwrite');
      tx.objectStore(STORE_ITEMS).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  /* ------------------------------------------------------------------------
     Image Compression Helper (ideal for phone camera uploads)
     ------------------------------------------------------------------------ */
  function compressImageFile(file, maxDim = 1200, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Format image non reconnu.'));
        img.onload = () => {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);

          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          canvas.toBlob(
            (blob) => resolve({ dataUrl, blob, mimeType: 'image/jpeg', ext: 'jpg' }),
            'image/jpeg',
            quality
          );
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ------------------------------------------------------------------------
     Cloud Config (Supabase — optional, strictly separate table & bucket)
     ------------------------------------------------------------------------ */
  function getCloudConfig() {
    const base = window.COMMERCIAL_CATALOG_CONFIG || {};
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(CLOUD_SETTINGS_KEY) || '{}') || {};
    } catch (_) {
      saved = {};
    }
    const url = String(saved.SUPABASE_URL ?? base.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
    const key = String(saved.SUPABASE_ANON_KEY ?? base.SUPABASE_ANON_KEY ?? '').trim();
    const table = String(saved.TABLE_NAME ?? base.TABLE_NAME ?? 'commercial_catalog').trim() || 'commercial_catalog';
    const bucket = String(saved.BUCKET_NAME ?? base.BUCKET_NAME ?? 'commercial_catalog_images').trim() || 'commercial_catalog_images';
    return {
      SUPABASE_URL: url,
      SUPABASE_ANON_KEY: key,
      TABLE_NAME: table,
      BUCKET_NAME: bucket,
      enabled: Boolean(url && key)
    };
  }

  function saveCloudConfig(cfg) {
    const clean = {
      SUPABASE_URL: String(cfg.SUPABASE_URL || '').trim().replace(/\/+$/, ''),
      SUPABASE_ANON_KEY: String(cfg.SUPABASE_ANON_KEY || '').trim(),
      TABLE_NAME: String(cfg.TABLE_NAME || 'commercial_catalog').trim() || 'commercial_catalog',
      BUCKET_NAME: String(cfg.BUCKET_NAME || 'commercial_catalog_images').trim() || 'commercial_catalog_images'
    };
    localStorage.setItem(CLOUD_SETTINGS_KEY, JSON.stringify(clean));
    return getCloudConfig();
  }

  function clearCloudConfig() {
    localStorage.removeItem(CLOUD_SETTINGS_KEY);
    return getCloudConfig();
  }

  function cloudHeaders(cfg, extra = {}) {
    return Object.assign(
      {
        apikey: cfg.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}`
      },
      extra
    );
  }

  async function cloudUploadImage(cfg, itemId, blob, ext = 'jpg') {
    const path = `products/${itemId}-${Date.now()}.${ext}`;
    const endpoint = `${cfg.SUPABASE_URL}/storage/v1/object/${encodeURIComponent(cfg.BUCKET_NAME)}/${path}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: cloudHeaders(cfg, {
        'Content-Type': blob.type || 'image/jpeg',
        'x-upsert': 'true'
      }),
      body: blob
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Upload photo Supabase échoué (${res.status}): ${txt.slice(0, 140)}`);
    }
    const publicUrl = `${cfg.SUPABASE_URL}/storage/v1/object/public/${encodeURIComponent(cfg.BUCKET_NAME)}/${path}`;
    return { image_url: publicUrl, image_path: path };
  }

  async function cloudDeleteImage(cfg, imagePath) {
    if (!imagePath) return;
    const endpoint = `${cfg.SUPABASE_URL}/storage/v1/object/${encodeURIComponent(cfg.BUCKET_NAME)}/${imagePath}`;
    await fetch(endpoint, {
      method: 'DELETE',
      headers: cloudHeaders(cfg)
    }).catch(() => {});
  }

  async function cloudUpsertItem(cfg, item) {
    const payload = {
      id: item.id,
      reference: item.reference || '',
      equivalences: item.equivalences || '',
      name: item.name || '',
      brand: item.brand || '',
      category: item.category || '',
      vehicles: item.vehicles || '',
      vehicle_make: item.vehicle_make || '',
      vehicle_model: item.vehicle_model || '',
      vehicle_years: item.vehicle_years || '',
      price_dh: Number(item.price_dh) || 0,
      image_url: item.image_url && !item.image_url.startsWith('data:') ? item.image_url : '',
      image_path: item.image_path || '',
      notes: item.notes || '',
      created_at: item.created_at || new Date().toISOString(),
      updated_at: item.updated_at || new Date().toISOString(),
      deleted_at: null
    };
    const endpoint = `${cfg.SUPABASE_URL}/rest/v1/${encodeURIComponent(cfg.TABLE_NAME)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: cloudHeaders(cfg, {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation'
      }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Sync Supabase échouée (${res.status}): ${txt.slice(0, 140)}`);
    }
    const rows = await res.json().catch(() => []);
    return rows[0] || payload;
  }

  async function cloudDeleteItem(cfg, item) {
    const endpoint = `${cfg.SUPABASE_URL}/rest/v1/${encodeURIComponent(cfg.TABLE_NAME)}?id=eq.${encodeURIComponent(item.id)}`;
    const res = await fetch(endpoint, {
      method: 'DELETE',
      headers: cloudHeaders(cfg)
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Suppression Supabase échouée (${res.status}): ${txt.slice(0, 140)}`);
    }
    if (item.image_path) {
      await cloudDeleteImage(cfg, item.image_path);
    }
  }

  async function cloudFetchAll(cfg) {
    const endpoint = `${cfg.SUPABASE_URL}/rest/v1/${encodeURIComponent(cfg.TABLE_NAME)}?select=*&deleted_at=is.null&order=updated_at.desc`;
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: cloudHeaders(cfg)
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Lecture Supabase échouée (${res.status}): ${txt.slice(0, 140)}`);
    }
    return (await res.json()) || [];
  }

  function dataUrlToBlob(dataUrl) {
    const parts = dataUrl.split(',');
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const binary = atob(parts[1]);
    const len = binary.length;
    const arr = new Uint8Array(len);
    for (let i = 0; i < len; i++) arr[i] = binary.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  /* ------------------------------------------------------------------------
     Public API
     ------------------------------------------------------------------------ */
  window.CatalogStorage = {
    uuid,
    compressImageFile,
    getCloudConfig,
    saveCloudConfig,
    clearCloudConfig,

    async getAll() {
      const items = await idbGetAll();
      return items.sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
    },

    async saveItem(rawItem, imageBlob = null) {
      const now = new Date().toISOString();
      const id = rawItem.id || uuid();
      const item = {
        id,
        reference: String(rawItem.reference || '').trim(),
        equivalences: String(rawItem.equivalences || '').trim(),
        name: String(rawItem.name || '').trim(),
        brand: String(rawItem.brand || '').trim(),
        category: String(rawItem.category || '').trim(),
        vehicles: String(rawItem.vehicles || '').trim(),
        vehicle_make: String(rawItem.vehicle_make || '').trim(),
        vehicle_model: String(rawItem.vehicle_model || '').trim(),
        vehicle_years: String(rawItem.vehicle_years || '').trim(),
        price_dh: Number(rawItem.price_dh) || 0,
        image_url: String(rawItem.image_url || ''),
        image_path: String(rawItem.image_path || ''),
        notes: String(rawItem.notes || '').trim(),
        created_at: rawItem.created_at || now,
        updated_at: now,
        _pending_sync: false
      };

      const cfg = getCloudConfig();
      let cloudSynced = false;
      let cloudError = null;

      if (cfg.enabled && navigator.onLine) {
        try {
          if (imageBlob) {
            const uploaded = await cloudUploadImage(cfg, id, imageBlob, 'jpg');
            item.image_url = uploaded.image_url;
            item.image_path = uploaded.image_path;
          } else if (item.image_url && item.image_url.startsWith('data:')) {
            const blob = dataUrlToBlob(item.image_url);
            const uploaded = await cloudUploadImage(cfg, id, blob, 'jpg');
            item.image_url = uploaded.image_url;
            item.image_path = uploaded.image_path;
          }
          await cloudUpsertItem(cfg, item);
          cloudSynced = true;
        } catch (err) {
          cloudError = err;
          item._pending_sync = true;
        }
      } else if (cfg.enabled) {
        item._pending_sync = true;
      }

      await idbPut(item);
      return { item, cloudSynced, cloudError };
    },

    async deleteItem(item) {
      await idbDelete(item.id);
      const cfg = getCloudConfig();
      if (cfg.enabled && navigator.onLine) {
        await cloudDeleteItem(cfg, item);
      }
      return true;
    },

    async syncWithCloud() {
      const cfg = getCloudConfig();
      if (!cfg.enabled) {
        return { mode: 'local', pushed: 0, pulled: 0, total: (await this.getAll()).length };
      }
      if (!navigator.onLine) {
        throw new Error('Hors-ligne : impossible de synchroniser pour le moment.');
      }

      const localItems = await idbGetAll();
      let pushed = 0;

      // 1) Push pending local items first
      for (const local of localItems) {
        if (local._pending_sync) {
          if (local.image_url && local.image_url.startsWith('data:')) {
            const blob = dataUrlToBlob(local.image_url);
            const uploaded = await cloudUploadImage(cfg, local.id, blob, 'jpg');
            local.image_url = uploaded.image_url;
            local.image_path = uploaded.image_path;
          }
          await cloudUpsertItem(cfg, local);
          local._pending_sync = false;
          await idbPut(local);
          pushed++;
        }
      }

      // 2) Pull latest remote rows into IndexedDB
      const remoteRows = await cloudFetchAll(cfg);
      let pulled = 0;
      const localMap = new Map(localItems.map((x) => [x.id, x]));

      for (const r of remoteRows) {
        const existing = localMap.get(r.id);
        if (!existing || String(r.updated_at || '') >= String(existing.updated_at || '')) {
          await idbPut(Object.assign({}, r, { _pending_sync: false }));
          pulled++;
        }
      }

      return {
        mode: 'cloud',
        pushed,
        pulled,
        total: (await this.getAll()).length
      };
    }
  };
})();

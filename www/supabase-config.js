/**
 * catalog-commercial — Standalone Supabase Configuration (OPTIONAL)
 *
 * IMPORTANT:
 * - This app works 100% offline-first using local IndexedDB by default.
 * - It does NOT connect to store_data.db or b2b_catalog.
 * - To enable cross-device cloud sync for your commercial team:
 *   1. Run `supabase_commercial_catalog.sql` in your Supabase SQL Editor.
 *   2. Fill in SUPABASE_URL and SUPABASE_ANON_KEY below (or via the Cloud Sync button in the app).
 *   3. NEVER put a service_role key here — only the public anon/publishable key.
 */
window.COMMERCIAL_CATALOG_CONFIG = {
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
  TABLE_NAME: 'commercial_catalog',
  BUCKET_NAME: 'commercial_catalog_images',
  AUTO_SYNC: true
};

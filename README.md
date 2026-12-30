# catalog-commercial

Standalone, mobile-first PWA web app for your commercial team's auto parts catalog.

- **Completely empty initial state**: 0 products, 0 images.
- **100% isolated**: Does NOT read or modify `store_data.db`, `b2b_catalog`, or any existing ERP table.
- **Offline-first**: Uses local IndexedDB (`commercial_catalog_db`) by default.
- **Optional Cloud Sync**: Uses a separate Supabase table (`commercial_catalog`) and storage bucket (`commercial_catalog_images`).

## Files
- `index.html` — Mobile-first catalog UI & modals
- `styles.css` — Visual design matching `auto-parts-catalog` (responsive phone/tablet/desktop)
- `app.js` — Search, cascading filters (`Catégorie`, `Marque`, `Modèle`, `Année`), CRUD, image zoom, PWA install
- `storage.js` — IndexedDB + optional Supabase REST/Storage sync + image compression
- `supabase-config.js` — Optional cloud configuration placeholders
- `supabase_commercial_catalog.sql` — Separate empty table & bucket SQL migration
- `manifest.json`, `sw.js`, `assets/icons/` — Full-screen PWA installability

## Quick Local Preview
For Service Worker & PWA installability, serve over HTTP (not `file://`):
```powershell
cd C:\Users\moham\.gemini\antigravity\scratch\catalog-commercial
python -m http.server 8080
```
Then open `http://localhost:8080`.

## Optional Supabase Cross-Device Sync
1. Open your Supabase SQL Editor and run `supabase_commercial_catalog.sql`.
2. In the app, click **Local (IndexedDB)** in the top bar (or edit `supabase-config.js`).
3. Enter your `SUPABASE_URL` and public `SUPABASE_ANON_KEY` (never `service_role`).
4. Keep Table Name = `commercial_catalog` and Bucket Name = `commercial_catalog_images`.
5. Click **Enregistrer config** to sync across phones and tablets.

## Installing as a Full-Screen PWA
- Deploy this folder to any HTTPS host (e.g., Cloudflare Pages, Netlify, Vercel) and share the link with your commercial.
- **Android (Chrome)**: Tap the **Installer** button in the header or `Menu → Installer l'application`.
- **iOS (Safari)**: Tap `Partager → Sur l'écran d'accueil`.

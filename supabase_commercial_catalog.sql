-- ============================================================================
-- catalog-commercial — Separate & Empty Supabase Schema
-- ============================================================================
-- IMPORTANT:
-- This script creates a completely SEPARATE table (`commercial_catalog`)
-- and storage bucket (`commercial_catalog_images`).
-- It does NOT modify `store_data.db`, `b2b_catalog`, or any existing ERP table.
-- ============================================================================

-- 1. Create the standalone table (starts completely empty)
CREATE TABLE IF NOT EXISTS public.commercial_catalog (
  id UUID PRIMARY KEY,
  reference TEXT NOT NULL,
  equivalences TEXT DEFAULT '',
  name TEXT NOT NULL,
  brand TEXT DEFAULT '',
  category TEXT DEFAULT '',
  vehicles TEXT DEFAULT '',
  vehicle_make TEXT DEFAULT '',
  vehicle_model TEXT DEFAULT '',
  vehicle_years TEXT DEFAULT '',
  price_dh NUMERIC(12, 2) NOT NULL DEFAULT 0,
  image_url TEXT DEFAULT '',
  image_path TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

-- Indexes for fast search and filtering
CREATE INDEX IF NOT EXISTS idx_commercial_catalog_reference
  ON public.commercial_catalog (reference);

CREATE INDEX IF NOT EXISTS idx_commercial_catalog_category
  ON public.commercial_catalog (category);

CREATE INDEX IF NOT EXISTS idx_commercial_catalog_brand
  ON public.commercial_catalog (brand);

CREATE INDEX IF NOT EXISTS idx_commercial_catalog_vehicle_make
  ON public.commercial_catalog (vehicle_make);

CREATE INDEX IF NOT EXISTS idx_commercial_catalog_updated_at
  ON public.commercial_catalog (updated_at DESC);

-- Auto-update `updated_at`
CREATE OR REPLACE FUNCTION public.set_commercial_catalog_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_commercial_catalog_updated_at ON public.commercial_catalog;
CREATE TRIGGER trg_commercial_catalog_updated_at
  BEFORE UPDATE ON public.commercial_catalog
  FOR EACH ROW
  EXECUTE FUNCTION public.set_commercial_catalog_updated_at();

-- Enable Row Level Security (adjust policies to match your auth setup!)
ALTER TABLE public.commercial_catalog ENABLE ROW LEVEL SECURITY;

-- Option A (Simple shared team catalog via anon key):
DROP POLICY IF EXISTS "Allow read commercial_catalog" ON public.commercial_catalog;
CREATE POLICY "Allow read commercial_catalog"
  ON public.commercial_catalog FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow insert commercial_catalog" ON public.commercial_catalog;
CREATE POLICY "Allow insert commercial_catalog"
  ON public.commercial_catalog FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update commercial_catalog" ON public.commercial_catalog;
CREATE POLICY "Allow update commercial_catalog"
  ON public.commercial_catalog FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow delete commercial_catalog" ON public.commercial_catalog;
CREATE POLICY "Allow delete commercial_catalog"
  ON public.commercial_catalog FOR DELETE
  TO anon, authenticated
  USING (true);

-- 2. Create the standalone storage bucket (public read for fast image loading)
INSERT INTO storage.buckets (id, name, public)
VALUES ('commercial_catalog_images', 'commercial_catalog_images', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for `commercial_catalog_images` ONLY
DROP POLICY IF EXISTS "Public read commercial_catalog_images" ON storage.objects;
CREATE POLICY "Public read commercial_catalog_images"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'commercial_catalog_images');

DROP POLICY IF EXISTS "Allow upload commercial_catalog_images" ON storage.objects;
CREATE POLICY "Allow upload commercial_catalog_images"
  ON storage.objects FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'commercial_catalog_images');

DROP POLICY IF EXISTS "Allow update commercial_catalog_images" ON storage.objects;
CREATE POLICY "Allow update commercial_catalog_images"
  ON storage.objects FOR UPDATE
  TO anon, authenticated
  USING (bucket_id = 'commercial_catalog_images');

DROP POLICY IF EXISTS "Allow delete commercial_catalog_images" ON storage.objects;
CREATE POLICY "Allow delete commercial_catalog_images"
  ON storage.objects FOR DELETE
  TO anon, authenticated
  USING (bucket_id = 'commercial_catalog_images');

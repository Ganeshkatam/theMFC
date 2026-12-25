-- MFC V1 Migration: 028_gallery_images.sql
--
-- Additive, idempotent migration introducing public.gallery_images for the
-- database-driven "Inside MFC" Food Gallery.
--
-- Design & integrity rules:
--   - Zero seeded rows: only verified MFC-owned photographs uploaded or
--     approved by an owner may be published.
--   - Strict URL policy at the database boundary (HTTPS or approved /images/
--     path only; no data:, javascript:, http://, or path traversal).
--   - Partial covering index for active ordered reads.
--   - Least-privilege RLS matching existing operational tables.

BEGIN;

CREATE TABLE IF NOT EXISTS public.gallery_images (
  id TEXT PRIMARY KEY,
  image_url TEXT NOT NULL,
  storage_object_path TEXT,
  alt_text TEXT NOT NULL CHECK (char_length(btrim(alt_text)) >= 3 AND char_length(alt_text) <= 240),
  caption TEXT CHECK (caption IS NULL OR char_length(caption) <= 180),
  category_group TEXT NOT NULL DEFAULT 'general'
    CHECK (category_group IN ('food', 'dining', 'kitchen', 'general')),
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0 AND sort_order <= 10000),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_gallery_image_url_safe CHECK (
    (image_url ~ '^https://[^[:space:]]+$' OR image_url ~ '^/images/[a-zA-Z0-9/_.-]+$')
    AND image_url NOT LIKE '%..%'
  )
);

CREATE INDEX IF NOT EXISTS idx_gallery_images_active_order
  ON public.gallery_images(sort_order ASC, created_at ASC)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_gallery_images_admin_order
  ON public.gallery_images(sort_order ASC, created_at ASC);

ALTER TABLE public.gallery_images ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mfc_app_role') THEN
    REVOKE ALL ON TABLE public.gallery_images FROM PUBLIC;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      REVOKE ALL ON TABLE public.gallery_images FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      REVOKE ALL ON TABLE public.gallery_images FROM authenticated;
    END IF;

    REVOKE ALL ON TABLE public.gallery_images FROM mfc_app_role;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.gallery_images TO mfc_app_role;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'gallery_images' AND policyname = 'gallery_images_backend_all'
    ) THEN
      CREATE POLICY gallery_images_backend_all ON public.gallery_images
        FOR ALL TO mfc_app_role
        USING (true)
        WITH CHECK (true);
    END IF;
  END IF;
END $$;

COMMIT;

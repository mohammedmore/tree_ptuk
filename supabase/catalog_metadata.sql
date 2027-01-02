-- ============================================================================
-- Catalog Sync Metadata Table (tracks when course sections were last updated)
-- Public read-only for students; writable strictly by service_role admin sync.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.catalog_metadata (
  id integer PRIMARY KEY CHECK (id = 1),
  last_synced_at timestamptz NOT NULL DEFAULT now(),
  total_courses integer NOT NULL DEFAULT 0,
  total_sections integer NOT NULL DEFAULT 0,
  total_blocks integer NOT NULL DEFAULT 0,
  semester_label text,
  synced_by text DEFAULT 'admin'
);

ALTER TABLE public.catalog_metadata ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read-only on catalog_metadata" ON public.catalog_metadata;
CREATE POLICY "Public read-only on catalog_metadata"
  ON public.catalog_metadata
  FOR SELECT
  TO anon, authenticated
  USING (true);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.catalog_metadata FROM public, anon, authenticated;
GRANT SELECT ON public.catalog_metadata TO anon, authenticated;
GRANT ALL ON public.catalog_metadata TO service_role;

SELECT pg_notify('pgrst', 'reload schema');

COMMIT;

-- 0015: normalized-table columns for the tenant landing CMS and private logo object id.
-- Production currently reads the versioned repository_state contract; these columns keep the
-- normalized schema ready for the later per-aggregate migration.
ALTER TABLE vendors
  ADD COLUMN IF NOT EXISTS landing_content JSONB
    CHECK (landing_content IS NULL OR jsonb_typeof(landing_content) = 'object'),
  ADD COLUMN IF NOT EXISTS logo_file_id TEXT;

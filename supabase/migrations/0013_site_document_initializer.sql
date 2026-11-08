-- 0013: initialize and return the website document on the primary in one transaction.
-- This avoids a first-visit race where a read replica has not observed a concurrent insert yet.
CREATE FUNCTION site_document_get_or_create(p_document JSONB, p_version JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted_count INTEGER;
  result JSONB;
BEGIN
  INSERT INTO site_documents (
    id,
    draft,
    draft_revision,
    draft_updated_at,
    draft_updated_by,
    published,
    published_at,
    published_by
  ) VALUES (
    'main',
    p_document -> 'draft',
    (p_document ->> 'draft_revision')::INTEGER,
    (p_document ->> 'draft_updated_at')::TIMESTAMPTZ,
    p_document ->> 'draft_updated_by',
    p_document -> 'published',
    (p_document ->> 'published_at')::TIMESTAMPTZ,
    p_document ->> 'published_by'
  )
  ON CONFLICT (id) DO NOTHING;
  GET DIAGNOSTICS inserted_count = ROW_COUNT;

  IF inserted_count > 0 THEN
    INSERT INTO site_versions (id, content, note, published_at, published_by)
    VALUES (
      p_version ->> 'id',
      p_version -> 'content',
      p_version ->> 'note',
      (p_version ->> 'published_at')::TIMESTAMPTZ,
      p_version ->> 'published_by'
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  SELECT to_jsonb(document_row) || jsonb_build_object(
    'versions', COALESCE(
      (
        SELECT jsonb_agg(to_jsonb(version_row) ORDER BY version_row.published_at DESC)
        FROM (
          SELECT * FROM site_versions ORDER BY published_at DESC LIMIT 20
        ) AS version_row
      ),
      '[]'::JSONB
    )
  )
  INTO result
  FROM site_documents AS document_row
  WHERE document_row.id = 'main';

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION site_document_get_or_create(JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION site_document_get_or_create(JSONB, JSONB) TO service_role;

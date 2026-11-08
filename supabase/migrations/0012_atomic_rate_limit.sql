-- 0012: make simultaneous failures increment atomically instead of resetting each other to one.
CREATE OR REPLACE FUNCTION rate_limit_apply(
  p_scope TEXT,
  p_key_hash TEXT,
  p_window_ms BIGINT,
  p_action TEXT,
  p_now TIMESTAMPTZ DEFAULT NOW()
) RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_count INTEGER;
  current_expiry TIMESTAMPTZ;
  next_expiry TIMESTAMPTZ := p_now + make_interval(secs => p_window_ms / 1000.0);
BEGIN
  IF p_action NOT IN ('check', 'failure', 'reset') OR p_window_ms < 1 THEN
    RAISE EXCEPTION 'invalid rate limit operation';
  END IF;

  IF p_action = 'reset' THEN
    DELETE FROM rate_limit_entries WHERE scope = p_scope AND key_hash = p_key_hash;
    RETURN 0;
  END IF;

  IF p_action = 'failure' THEN
    INSERT INTO rate_limit_entries (scope, key_hash, failures, window_started_at, expires_at)
    VALUES (p_scope, p_key_hash, 1, p_now, next_expiry)
    ON CONFLICT (scope, key_hash) DO UPDATE SET
      failures = CASE
        WHEN p_now >= rate_limit_entries.expires_at THEN 1
        ELSE rate_limit_entries.failures + 1
      END,
      window_started_at = CASE
        WHEN p_now >= rate_limit_entries.expires_at THEN p_now
        ELSE rate_limit_entries.window_started_at
      END,
      expires_at = CASE
        WHEN p_now >= rate_limit_entries.expires_at THEN next_expiry
        ELSE rate_limit_entries.expires_at
      END
    RETURNING failures INTO current_count;
    RETURN current_count;
  END IF;

  SELECT failures, expires_at INTO current_count, current_expiry
  FROM rate_limit_entries
  WHERE scope = p_scope AND key_hash = p_key_hash;
  IF NOT FOUND OR p_now >= current_expiry THEN
    DELETE FROM rate_limit_entries WHERE scope = p_scope AND key_hash = p_key_hash;
    RETURN 0;
  END IF;
  RETURN current_count;
END;
$$;

REVOKE ALL ON FUNCTION rate_limit_apply(TEXT, TEXT, BIGINT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION rate_limit_apply(TEXT, TEXT, BIGINT, TEXT, TIMESTAMPTZ) TO service_role;

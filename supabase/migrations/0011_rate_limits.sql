-- 0011: shared login and public-form rate limits for all Vercel Functions.
-- Raw e-mail addresses, application codes and IP addresses are never stored; the app sends an
-- HMAC digest. The SECURITY DEFINER function is executable only by the service role.

CREATE TABLE rate_limit_entries (
  scope TEXT NOT NULL,
  key_hash TEXT NOT NULL CHECK (key_hash ~ '^[a-f0-9]{64}$'),
  failures INTEGER NOT NULL CHECK (failures >= 0),
  window_started_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (scope, key_hash)
);
CREATE INDEX rate_limit_entries_expires ON rate_limit_entries (expires_at);
ALTER TABLE rate_limit_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE rate_limit_entries FROM anon, authenticated;

CREATE FUNCTION rate_limit_apply(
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

  SELECT failures, expires_at INTO current_count, current_expiry
  FROM rate_limit_entries
  WHERE scope = p_scope AND key_hash = p_key_hash
  FOR UPDATE;

  IF NOT FOUND OR p_now >= current_expiry THEN
    IF p_action = 'check' THEN
      DELETE FROM rate_limit_entries WHERE scope = p_scope AND key_hash = p_key_hash;
      RETURN 0;
    END IF;
    INSERT INTO rate_limit_entries (scope, key_hash, failures, window_started_at, expires_at)
    VALUES (p_scope, p_key_hash, 1, p_now, next_expiry)
    ON CONFLICT (scope, key_hash) DO UPDATE SET
      failures = 1,
      window_started_at = EXCLUDED.window_started_at,
      expires_at = EXCLUDED.expires_at;
    RETURN 1;
  END IF;

  IF p_action = 'failure' THEN
    UPDATE rate_limit_entries
    SET failures = failures + 1
    WHERE scope = p_scope AND key_hash = p_key_hash
    RETURNING failures INTO current_count;
  END IF;
  RETURN current_count;
END;
$$;

REVOKE ALL ON FUNCTION rate_limit_apply(TEXT, TEXT, BIGINT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION rate_limit_apply(TEXT, TEXT, BIGINT, TEXT, TIMESTAMPTZ) TO service_role;

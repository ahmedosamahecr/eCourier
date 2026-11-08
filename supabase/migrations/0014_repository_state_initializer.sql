-- 0014: initialize and return repository_state on the primary in one transaction.
CREATE FUNCTION repository_state_get_or_create(p_data JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result JSONB;
BEGIN
  INSERT INTO repository_state (id, version, data)
  VALUES ('main', 1, p_data)
  ON CONFLICT (id) DO NOTHING;

  SELECT jsonb_build_object('version', version, 'data', data)
  INTO result
  FROM repository_state
  WHERE id = 'main';

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION repository_state_get_or_create(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION repository_state_get_or_create(JSONB) TO service_role;

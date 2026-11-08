-- 0010: durable state for the existing repository contract.
--
-- The application already centralizes all business data access in src/lib/repository.ts. For the
-- first production trial, its complete state is persisted as one versioned JSON document. Writes
-- use optimistic compare-and-swap, so separate Vercel Functions cannot silently overwrite each
-- other. The normalized tables remain the target for a later, per-aggregate migration.

CREATE TABLE repository_state (
  id TEXT PRIMARY KEY DEFAULT 'main' CHECK (id = 'main'),
  version BIGINT NOT NULL DEFAULT 1 CHECK (version >= 1),
  data JSONB NOT NULL CHECK (jsonb_typeof(data) = 'object'),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE repository_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE repository_state FROM anon, authenticated;

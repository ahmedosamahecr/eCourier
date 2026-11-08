-- 0009: audit history accepts both current mock tenant IDs (for example v-001) and future UUIDs.
-- The audit table deliberately has no vendor foreign key so history survives tenant deletion.
ALTER TABLE platform_audit_events
  ALTER COLUMN vendor_id TYPE TEXT USING vendor_id::text;

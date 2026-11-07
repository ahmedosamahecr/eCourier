-- ============================================================
-- 0005: Supervisor roles, access flags and dashboard login
-- ------------------------------------------------------------
-- Spec: .kiro/specs/vendor-cms-and-rbac/design.md §2 (wave B).
-- The supervisors table becomes the hiring company's team, owner included:
--   role                  what the member may do (src/lib/staff/permissions.ts maps roles → permissions)
--   is_active             false = cannot sign in; open sessions stop on the next request
--   is_owner              exactly one per company; always supervisor_full, never deactivated or deleted
--   password_hash         scrypt (src/lib/security/password.ts); NULL = no dashboard login yet
--   must_change_password  true after a one-time password is issued (creation, reset)
--   last_login_at         audit convenience
-- vendors.password_hash from 0001_init.sql is no longer used (the owner signs in as a supervisor row);
-- it is dropped in a later clean-up migration once nothing reads it.
-- ============================================================

ALTER TABLE supervisors
  ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'supervisor_full',
  ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN is_owner BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN password_hash TEXT,
  ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN last_login_at TIMESTAMP;

-- The DEFAULT above only serves the rows that already exist; the API never assumes a role.
ALTER TABLE supervisors
  ADD CONSTRAINT supervisors_role_check
    CHECK (role IN ('accounts', 'activations', 'recruiter', 'supervisor_full')),
  ADD CONSTRAINT supervisors_owner_role_check
    CHECK (NOT is_owner OR role = 'supervisor_full');

-- Email is the login identifier: unique across all companies, case-insensitive.
-- Legacy rows without an email stay but cannot sign in until one is set.
CREATE UNIQUE INDEX supervisors_email_unique ON supervisors (lower(email)) WHERE email IS NOT NULL;

-- One owner per company.
CREATE UNIQUE INDEX supervisors_one_owner_per_vendor ON supervisors (vendor_id) WHERE is_owner;

-- Seed an owner row for every existing company from its vendors record, so each company has a
-- member with full access from the first deploy. Owners get a password through the reset flow.
INSERT INTO supervisors (vendor_id, name, email, phone, role, is_active, is_owner, password_hash, must_change_password)
SELECT v.id, v.owner_name, v.email, v.phone, 'supervisor_full', TRUE, TRUE, NULL, TRUE
FROM vendors v
WHERE NOT EXISTS (SELECT 1 FROM supervisors s WHERE s.vendor_id = v.id AND s.is_owner);

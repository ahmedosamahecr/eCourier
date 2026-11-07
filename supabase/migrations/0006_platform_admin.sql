-- ============================================================
-- 0006: Platform console (/admin): operators, plans, subscriptions, entitlements, coupons,
-- billing fields and the audit log.
-- ------------------------------------------------------------
-- Spec: .kiro/specs/platform-admin-panel/design.md §11 (approved by the owner).
-- 0004 stays reserved for vendor-cms wave A; this migration does not depend on it.
-- Money is integer piasters everywhere (100 = 1 EGP).
-- ============================================================

-- 1. Operators
ALTER TABLE super_admins
  ADD COLUMN name VARCHAR(120) NOT NULL DEFAULT '',
  ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'support',
  ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN last_login_at TIMESTAMP,
  ADD CONSTRAINT super_admins_role_check CHECK (role IN ('super_admin', 'support'));
CREATE UNIQUE INDEX super_admins_email_lower ON super_admins (lower(email));

-- 2. Plans (entitlements JSONB: key → true/false, a number, or null = unlimited)
CREATE TABLE plans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code VARCHAR(32) NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9-]{2,32}$'),
  name VARCHAR(80) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  currency CHAR(3) NOT NULL DEFAULT 'EGP' CHECK (currency = 'EGP'),
  monthly_price_piasters BIGINT NOT NULL CHECK (monthly_price_piasters >= 0),
  annual_price_piasters BIGINT NOT NULL CHECK (annual_price_piasters >= 0),
  trial_days INTEGER NOT NULL DEFAULT 14 CHECK (trial_days BETWEEN 0 AND 90),
  entitlements JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(entitlements) = 'object'),
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Coupons and redemptions
CREATE TABLE coupons (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code VARCHAR(24) NOT NULL CHECK (code ~ '^[A-Z0-9][A-Z0-9-]{2,23}$'),
  description TEXT NOT NULL DEFAULT '',
  discount_type VARCHAR(10) NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
  discount_percent INTEGER CHECK (discount_percent BETWEEN 1 AND 100),
  discount_amount_piasters BIGINT CHECK (discount_amount_piasters >= 1),
  plan_ids UUID[],                                     -- NULL = every plan
  billing_interval VARCHAR(10) CHECK (billing_interval IN ('monthly', 'annual')),  -- NULL = any interval
  starts_at TIMESTAMP NOT NULL,
  ends_at TIMESTAMP,
  max_redemptions INTEGER CHECK (max_redemptions >= 1),
  once_per_tenant BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES super_admins(id),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (ends_at IS NULL OR ends_at > starts_at),
  CHECK ((discount_type = 'percent' AND discount_percent IS NOT NULL AND discount_amount_piasters IS NULL)
      OR (discount_type = 'fixed' AND discount_amount_piasters IS NOT NULL AND discount_percent IS NULL))
);
CREATE UNIQUE INDEX coupons_code_unique ON coupons (upper(code));

CREATE TABLE coupon_redemptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  coupon_id UUID NOT NULL REFERENCES coupons(id),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES plans(id),
  billing_interval VARCHAR(10) NOT NULL CHECK (billing_interval IN ('monthly', 'annual')),
  discount_piasters BIGINT NOT NULL CHECK (discount_piasters >= 0),
  redeemed_by UUID REFERENCES super_admins(id),
  redeemed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX coupon_redemptions_coupon ON coupon_redemptions (coupon_id);
-- once_per_tenant and max_redemptions are checked by src/lib/platform/service.ts (they depend on coupon columns).

-- 4. Tenant subscription (1:1). Status and dates stay on vendors (design.md D1).
CREATE TABLE vendor_subscriptions (
  vendor_id UUID PRIMARY KEY REFERENCES vendors(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES plans(id),
  billing_interval VARCHAR(10) NOT NULL CHECK (billing_interval IN ('monthly', 'annual')),
  list_price_piasters BIGINT NOT NULL CHECK (list_price_piasters >= 0),
  discount_piasters BIGINT NOT NULL DEFAULT 0 CHECK (discount_piasters >= 0),
  price_piasters BIGINT NOT NULL CHECK (price_piasters >= 0 AND price_piasters = list_price_piasters - discount_piasters),
  coupon_redemption_id UUID REFERENCES coupon_redemptions(id),
  started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  current_period_start TIMESTAMP,
  external_provider VARCHAR(20),
  external_subscription_id VARCHAR(120),
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX vendor_subscriptions_plan ON vendor_subscriptions (plan_id);

-- 5. Entitlement overrides (value JSONB: true/false, a number, or JSON null = unlimited)
CREATE TABLE tenant_entitlement_overrides (
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  key VARCHAR(40) NOT NULL,
  value JSONB NOT NULL,
  reason TEXT NOT NULL,
  expires_at TIMESTAMP,
  created_by UUID REFERENCES super_admins(id),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (vendor_id, key)
);

-- 6. Payment log: integer piasters + billing fields (replaces the pounds DECIMAL amount)
ALTER TABLE payment_logs
  ADD COLUMN amount_piasters BIGINT,
  ADD COLUMN plan_id UUID REFERENCES plans(id),
  ADD COLUMN billing_interval VARCHAR(10) CHECK (billing_interval IN ('monthly', 'annual')),
  ADD COLUMN period_start TIMESTAMP,
  ADD COLUMN period_end TIMESTAMP,
  ADD COLUMN reference VARCHAR(80),
  ADD COLUMN note TEXT,
  ADD COLUMN source VARCHAR(10) NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'gateway')),
  ADD COLUMN external_id VARCHAR(120),
  ADD COLUMN recorded_by UUID REFERENCES super_admins(id),
  ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE payment_logs SET amount_piasters = ROUND(amount * 100);
ALTER TABLE payment_logs
  ALTER COLUMN amount_piasters SET NOT NULL,
  ADD CONSTRAINT payment_logs_amount_check CHECK (amount_piasters >= 0),
  DROP COLUMN amount;
CREATE UNIQUE INDEX payment_logs_external_unique ON payment_logs (source, external_id) WHERE external_id IS NOT NULL;
CREATE INDEX payment_logs_vendor_paid ON payment_logs (vendor_id, paid_at DESC);

-- 7. vendors.password_hash is unused since 0005 (owners sign in as a supervisors row);
--    creating a tenant must not need it.
ALTER TABLE vendors ALTER COLUMN password_hash DROP NOT NULL;

-- 8. Audit log (append-only). vendor_id has no FK on purpose: history survives a deleted tenant.
CREATE TABLE platform_audit_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actor_type VARCHAR(10) NOT NULL CHECK (actor_type IN ('operator', 'system')),
  actor_id UUID REFERENCES super_admins(id),
  actor_label VARCHAR(255) NOT NULL,
  action VARCHAR(40) NOT NULL,
  vendor_id UUID,
  target_type VARCHAR(20),
  target_id TEXT,
  summary TEXT NOT NULL,
  reason TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX platform_audit_vendor_at ON platform_audit_events (vendor_id, at DESC);
CREATE INDEX platform_audit_at ON platform_audit_events (at DESC);
CREATE FUNCTION platform_audit_append_only() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'platform_audit_events is append-only'; END $$ LANGUAGE plpgsql;
CREATE TRIGGER platform_audit_no_change BEFORE UPDATE OR DELETE ON platform_audit_events
  FOR EACH ROW EXECUTE FUNCTION platform_audit_append_only();

-- 9. No reads with the anon or authenticated keys: these tables are for the server (service role).
--    super_admins (operator password hashes) and payment_logs exist without RLS since 0001; the anon
--    key is public (NEXT_PUBLIC_), so without this any browser could read them once Supabase is
--    connected. Requires the repository to use the service role key on the server. RLS for the
--    remaining tables belongs to production-guardrails (Task 5).
ALTER TABLE super_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupon_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_entitlement_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_audit_events ENABLE ROW LEVEL SECURITY;

-- 10. One permissive "legacy" plan (takes nothing away from any tenant) and a subscription for
--     every existing tenant. Real plans are created in the UI; the migration does not set pricing.
INSERT INTO plans (code, name, monthly_price_piasters, annual_price_piasters, trial_days, entitlements)
VALUES ('legacy', 'الباقة الحالية', 20000, 200000, 7, '{}'::jsonb);
INSERT INTO vendor_subscriptions (vendor_id, plan_id, billing_interval, list_price_piasters, discount_piasters, price_piasters, current_period_start)
SELECT v.id, p.id, 'monthly', p.monthly_price_piasters, 0, p.monthly_price_piasters,
       CASE WHEN v.subscription_status = 'trial' THEN NULL ELSE v.created_at END
FROM vendors v CROSS JOIN plans p
WHERE p.code = 'legacy'
ON CONFLICT (vendor_id) DO NOTHING;

-- ============================================================
-- eCourier — Client projects, branches, weekly payroll, optional services, courier portal
-- Mirrors src/types/index.ts (Project, Branch, Payslip, OptionalService, ServiceSubscription)
-- and the pure engine in src/lib/payroll/engine.ts.
--
-- Money is integer piasters (100 = 1 EGP). Weeks run Sunday to Saturday and are keyed by the
-- Sunday (week_start). Pay terms are JSONB with this shape:
--   { "daily_piasters", "day_order_piasters", "night_enabled", "night_order_piasters",
--     "day_window_start": "HH:MM", "day_window_end": "HH:MM" }
-- ============================================================

-- 1. Projects: the clients the company supplies couriers to (Amazon Now, noon…)
CREATE TABLE projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    name VARCHAR(60) NOT NULL,
    client_name VARCHAR(60) NOT NULL,
    default_terms JSONB NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_projects_vendor ON projects(vendor_id);

-- 2. Branches: a project's site in one area; terms_override NULL = follows the project default
CREATE TABLE branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name VARCHAR(60) NOT NULL,
    zone_id UUID REFERENCES service_zones(id) ON DELETE SET NULL,
    terms_override JSONB,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_branches_project ON branches(project_id);

-- 3. Courier work assignment, payout details and portal account
ALTER TABLE applicants
    ADD COLUMN project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    ADD COLUMN branch_id UUID REFERENCES branches(id) ON DELETE SET NULL,
    ADD COLUMN payout_method VARCHAR(20),          -- 'vodafone_cash' | 'instapay' | 'cash' | 'bank'
    ADD COLUMN payout_account VARCHAR(60),
    ADD COLUMN portal_username VARCHAR(24),        -- lowercase [a-z0-9._], 4-24 chars
    ADD COLUMN portal_password_hash TEXT,          -- scrypt$N$salt$hash (src/lib/security/password.ts)
    ADD COLUMN portal_must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN portal_last_login_at TIMESTAMPTZ;

ALTER TABLE applicants
    ADD CONSTRAINT applicants_payout_method CHECK (payout_method IS NULL OR payout_method IN ('vodafone_cash', 'instapay', 'cash', 'bank')),
    ADD CONSTRAINT applicants_portal_username_format CHECK (portal_username IS NULL OR portal_username ~ '^[a-z0-9][a-z0-9._]{3,23}$');

-- One username per company
CREATE UNIQUE INDEX applicants_vendor_portal_username_key ON applicants(vendor_id, portal_username) WHERE portal_username IS NOT NULL;
CREATE INDEX idx_applicants_branch ON applicants(branch_id);

-- 4. Optional services (health insurance, emergency fund…) and courier subscriptions
CREATE TABLE optional_services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    name VARCHAR(60) NOT NULL,
    description VARCHAR(200) NOT NULL DEFAULT '',
    weekly_fee_piasters INTEGER NOT NULL CHECK (weekly_fee_piasters > 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_services_vendor ON optional_services(vendor_id);

CREATE TABLE service_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    applicant_id UUID NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
    service_id UUID NOT NULL REFERENCES optional_services(id) ON DELETE CASCADE,
    started_week DATE NOT NULL,                    -- Sunday of the first charged week
    ended_week DATE,                               -- Sunday of the first week no longer charged
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (ended_week IS NULL OR ended_week > started_week),
    CHECK (EXTRACT(DOW FROM started_week) = 0)
);
CREATE INDEX idx_subscriptions_applicant ON service_subscriptions(applicant_id);

-- 5. Weekly payslips: inputs, a snapshot of the terms, and the engine's result
CREATE TABLE payslips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    applicant_id UUID NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    week_start DATE NOT NULL CHECK (EXTRACT(DOW FROM week_start) = 0),
    terms_snapshot JSONB NOT NULL,
    -- [{ "date", "day_orders", "night_orders" }] — the same columns a spreadsheet import carries
    days JSONB NOT NULL DEFAULT '[]',
    -- { tips_piasters, distance_piasters, client_bonus_piasters, company_bonus_piasters,
    --   other_earning_piasters, other_earning_note, deductions: [{ label, amount_piasters, reason }] }
    extras JSONB NOT NULL DEFAULT '{}',
    -- [{ service_id, label, fee_piasters }] copied at calculation time
    service_fees JSONB NOT NULL DEFAULT '[]',
    -- The engine output: days, lines, gross/deductions/net, worked_days, totals, exceptions
    result JSONB NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'paid')),
    -- { method, account, reference, paid_at }
    payout JSONB NOT NULL DEFAULT '{}',
    published_at TIMESTAMPTZ,
    updated_after_publish_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (applicant_id, week_start)
);
CREATE INDEX idx_payslips_vendor_week ON payslips(vendor_id, week_start);
CREATE INDEX idx_payslips_applicant ON payslips(applicant_id, week_start DESC);
CREATE INDEX idx_payslips_status ON payslips(status);

-- Row level security sketch for the courier portal: a courier reads only their own rows.
-- ALTER TABLE payslips ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY payslips_own ON payslips FOR SELECT USING (applicant_id = current_setting('app.applicant_id')::uuid AND status <> 'draft');

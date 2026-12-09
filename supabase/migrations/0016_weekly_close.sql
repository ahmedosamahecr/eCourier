-- ============================================================
-- 0016 — Weekly close: the v1 records from docs/planning/04-data-model.md
--
-- The accepted v1 cut (docs/planning/03-mvp-scope.md, agreed 9 Dec 2026) closes one week per
-- courier from two sources: the weekly Amazon invoice (read as it arrives, never edited) and the
-- vendor charges a supervisor types (a one-off deduction, or an installment of an advance).
--
-- Design notes (why the shape is what it is):
--   * Relational, not documents. A week touches projects, branches, couriers, imports and rules at
--     once; foreign keys are the point. JSONB stays only for raw imported values, which are
--     evidence, not something we query.
--   * Money is integer piasters everywhere (100 = 1 EGP), matching 0003 and src/lib/money.ts.
--   * Invoice lines are append-only evidence: a trigger rejects UPDATE and DELETE, so a disputed
--     week can always be traced to the file that produced it.
--   * The close is a snapshot. Reopening a closed week writes version 2 with supersedes_id set;
--     version 1 is never rewritten.
--   * Re-uploading the same file is idempotent: (week_id, content_sha256) is unique.
--   * Unmatched invoice lines are kept with courier_id NULL and surfaced by a partial index, so
--     they are never silently dropped.
-- ============================================================

-- 1. Platform codes: the invoice carries Amazon's code, not ours. Matching is by code + company.
CREATE TABLE courier_platform_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    applicant_id UUID NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
    platform VARCHAR(40) NOT NULL,                 -- 'amazon_now' | 'talabat' | 'breadfast' | 'noon_minutes'
    code VARCHAR(40) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (vendor_id, platform, code)
);
CREATE INDEX idx_platform_codes_applicant ON courier_platform_codes(applicant_id);

-- 2. Courier documents as first-class rows. Expiry is a field, not a JSON key, because the close
--    depends on who is active and whose papers are valid. applicants.documents stays as-is until
--    the backfill runs; new uploads write here.
CREATE TABLE courier_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    applicant_id UUID NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
    document_type VARCHAR(40) NOT NULL,            -- 'national_id_front' | 'national_id_back' | 'driving_license' | 'criminal_record'
    number VARCHAR(60),
    issued_on DATE,
    expires_on DATE,
    file_id TEXT,                                  -- id in the private-files bucket
    verification VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (verification IN ('pending', 'verified', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (expires_on IS NULL OR issued_on IS NULL OR expires_on >= issued_on)
);
CREATE INDEX idx_courier_documents_applicant ON courier_documents(applicant_id, document_type);
CREATE INDEX idx_courier_documents_expiry ON courier_documents(vendor_id, expires_on)
    WHERE expires_on IS NOT NULL;

-- 3. Assignment history: which courier is on which project, branch and shift, under which
--    supervisor, and for which period. One open assignment per courier at a time.
CREATE TABLE courier_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    applicant_id UUID NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    supervisor_id UUID REFERENCES supervisors(id) ON DELETE SET NULL,
    shift VARCHAR(40),
    valid_from DATE NOT NULL,
    valid_to DATE,                                 -- NULL = still in force
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (valid_to IS NULL OR valid_to >= valid_from)
);
CREATE INDEX idx_assignments_courier ON courier_assignments(applicant_id, valid_from DESC);
CREATE UNIQUE INDEX courier_assignments_one_open
    ON courier_assignments(applicant_id) WHERE valid_to IS NULL;

-- 4. Week: the payroll period for one company and one project. Sunday to Saturday.
CREATE TABLE weeks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    week_start DATE NOT NULL,
    week_end DATE NOT NULL,
    state VARCHAR(20) NOT NULL DEFAULT 'open'
        CHECK (state IN ('open', 'imported', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (project_id, week_start),
    CHECK (EXTRACT(DOW FROM week_start) = 0),
    CHECK (week_end = week_start + 6)
);
CREATE INDEX idx_weeks_vendor ON weeks(vendor_id, week_start DESC);

-- 5. Invoice import: the uploaded Amazon file, its mapping and its state. The mapping is settings,
--    so a change in Amazon's layout is a new mapping, not a code change.
CREATE TABLE invoice_imports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    week_id UUID NOT NULL REFERENCES weeks(id) ON DELETE CASCADE,
    file_name VARCHAR(200) NOT NULL,
    file_id TEXT,                                  -- object in the private-files bucket
    content_sha256 CHAR(64) NOT NULL CHECK (content_sha256 ~ '^[a-f0-9]{64}$'),
    -- { "columns": { "courier_code": "A", "worked": "D", ... }, "header_row": 1 }
    mapping JSONB,
    row_count INTEGER NOT NULL DEFAULT 0 CHECK (row_count >= 0),
    state VARCHAR(20) NOT NULL DEFAULT 'uploaded'
        CHECK (state IN ('uploaded', 'mapped', 'reviewed', 'posted')),
    uploaded_by UUID REFERENCES supervisors(id) ON DELETE SET NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (week_id, content_sha256)
);
CREATE INDEX idx_invoice_imports_week ON invoice_imports(week_id, uploaded_at DESC);

-- 6. Invoice line: one courier's row from one import. Immutable evidence. Raw values are kept so a
--    disputed week can be traced back to the file.
CREATE TABLE invoice_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    import_id UUID NOT NULL REFERENCES invoice_imports(id) ON DELETE CASCADE,
    week_id UUID NOT NULL REFERENCES weeks(id) ON DELETE CASCADE,
    platform_code VARCHAR(40) NOT NULL,
    applicant_id UUID REFERENCES applicants(id) ON DELETE SET NULL,   -- NULL = unmatched, surfaced for a person
    worked_piasters BIGINT NOT NULL CHECK (worked_piasters >= 0),
    orders INTEGER NOT NULL DEFAULT 0 CHECK (orders >= 0),
    dues_piasters BIGINT NOT NULL DEFAULT 0 CHECK (dues_piasters >= 0),
    allowances_piasters BIGINT NOT NULL DEFAULT 0 CHECK (allowances_piasters >= 0),
    bonus_piasters BIGINT NOT NULL DEFAULT 0 CHECK (bonus_piasters >= 0),
    vendor_percent_bp INTEGER NOT NULL DEFAULT 0 CHECK (vendor_percent_bp BETWEEN 0 AND 10000),
    raw JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (import_id, platform_code)
);
CREATE INDEX idx_invoice_lines_week ON invoice_lines(week_id);
CREATE INDEX idx_invoice_lines_courier ON invoice_lines(applicant_id, week_id);
CREATE INDEX idx_invoice_lines_unmatched ON invoice_lines(week_id) WHERE applicant_id IS NULL;

-- 7. Advance: money paid ahead of the week it is earned in. The schedule is the supervisor's
--    choice, so the installments are stored one row each in vendor_charges.
CREATE TABLE advances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    applicant_id UUID NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
    total_piasters BIGINT NOT NULL CHECK (total_piasters > 0),
    installments SMALLINT NOT NULL CHECK (installments BETWEEN 1 AND 52),
    start_week DATE NOT NULL CHECK (EXTRACT(DOW FROM start_week) = 0),
    created_by UUID REFERENCES supervisors(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_advances_courier ON advances(applicant_id, start_week DESC);

-- 8. Vendor charge: what the company puts against a courier for one week. Separate records, never
--    edits to the invoice. amount_piasters is the amount removed from that week's net.
CREATE TABLE vendor_charges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    week_id UUID NOT NULL REFERENCES weeks(id) ON DELETE CASCADE,
    applicant_id UUID NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
    kind VARCHAR(24) NOT NULL
        CHECK (kind IN ('one_off_deduction', 'advance_installment')),
    amount_piasters BIGINT NOT NULL CHECK (amount_piasters > 0),
    advance_id UUID REFERENCES advances(id) ON DELETE RESTRICT,
    note VARCHAR(200) NOT NULL DEFAULT '',
    entered_by UUID REFERENCES supervisors(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK ((kind = 'advance_installment') = (advance_id IS NOT NULL))
);
CREATE INDEX idx_vendor_charges_week ON vendor_charges(week_id, applicant_id);
CREATE INDEX idx_vendor_charges_advance ON vendor_charges(advance_id);

-- 9. Rule: a deduction, commitment or incentive as settings, scoped to a company and optionally to
--    a project and a branch, with an effective date so changing a rate in March does not rewrite
--    February.
CREATE TABLE rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES branches(id) ON DELETE CASCADE,
    kind VARCHAR(20) NOT NULL CHECK (kind IN ('deduction', 'commitment', 'incentive')),
    label VARCHAR(80) NOT NULL,
    value_piasters BIGINT CHECK (value_piasters IS NULL OR value_piasters >= 0),
    formula TEXT,                                  -- NULL when the rule is a flat amount
    effective_from DATE NOT NULL,
    effective_to DATE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (value_piasters IS NOT NULL OR formula IS NOT NULL),
    CHECK (effective_to IS NULL OR effective_to >= effective_from)
);
CREATE INDEX idx_rules_scope ON rules(vendor_id, project_id, branch_id, effective_from DESC);

-- 10. Close run: the header of one snapshot of one week. Reopening writes a new version.
CREATE TABLE close_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    week_id UUID NOT NULL REFERENCES weeks(id) ON DELETE CASCADE,
    version INTEGER NOT NULL CHECK (version >= 1),
    supersedes_id UUID REFERENCES close_runs(id) ON DELETE RESTRICT,
    state VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'closed')),
    -- { invoice_total_piasters, charges_total_piasters, net_piasters, vendor_share_piasters,
    --   line_count, issue_count }
    totals JSONB NOT NULL,
    created_by UUID REFERENCES supervisors(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_at TIMESTAMPTZ,
    UNIQUE (week_id, version),
    CHECK ((state = 'closed') = (closed_at IS NOT NULL))
);
CREATE INDEX idx_close_runs_week ON close_runs(week_id, version DESC);

-- 11. Close line: one courier's week. Points back to its invoice line and to the charges that
--    changed it, so every number can be explained.
CREATE TABLE close_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    close_run_id UUID NOT NULL REFERENCES close_runs(id) ON DELETE CASCADE,
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    applicant_id UUID REFERENCES applicants(id) ON DELETE SET NULL,
    invoice_line_id UUID REFERENCES invoice_lines(id) ON DELETE SET NULL,
    invoice_total_piasters BIGINT NOT NULL,
    charges_total_piasters BIGINT NOT NULL,
    net_piasters BIGINT NOT NULL,
    vendor_percent_bp INTEGER NOT NULL DEFAULT 0 CHECK (vendor_percent_bp BETWEEN 0 AND 10000),
    vendor_share_piasters BIGINT NOT NULL DEFAULT 0,
    charge_ids UUID[] NOT NULL DEFAULT '{}',
    issues TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (close_run_id, applicant_id),
    CHECK (net_piasters = invoice_total_piasters - charges_total_piasters)
);
CREATE INDEX idx_close_lines_run ON close_lines(close_run_id);
CREATE INDEX idx_close_lines_courier ON close_lines(applicant_id);

-- 12. Payout record: what was paid against a close line. Transfers are out of v1; the record of
--    what was paid is what makes reconciliation possible.
CREATE TABLE payout_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    close_line_id UUID NOT NULL REFERENCES close_lines(id) ON DELETE CASCADE,
    amount_piasters BIGINT NOT NULL CHECK (amount_piasters > 0),
    method VARCHAR(20) NOT NULL CHECK (method IN ('vodafone_cash', 'instapay', 'cash', 'bank')),
    reference VARCHAR(80) NOT NULL DEFAULT '',
    paid_on DATE NOT NULL,
    state VARCHAR(20) NOT NULL DEFAULT 'recorded'
        CHECK (state IN ('recorded', 'confirmed', 'failed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_payout_records_close_line ON payout_records(close_line_id);

-- 13. Immutability: invoice lines and close lines are evidence. A correction is a new import or a
--    new close version, never an UPDATE.
CREATE FUNCTION reject_evidence_mutation() RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION '% is append-only; write a new version instead of changing a row', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER invoice_lines_append_only
  BEFORE UPDATE OR DELETE ON invoice_lines
  FOR EACH ROW EXECUTE FUNCTION reject_evidence_mutation();

CREATE TRIGGER close_lines_append_only
  BEFORE UPDATE OR DELETE ON close_lines
  FOR EACH ROW EXECUTE FUNCTION reject_evidence_mutation();

-- 14. The browser never reaches these tables: the service role is the only application path, the
--    same boundary 0008 draws for the rest of the model.
ALTER TABLE courier_platform_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE courier_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE courier_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE weeks ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE close_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE close_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE payout_records ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE courier_platform_codes, courier_documents, courier_assignments, weeks,
  invoice_imports, invoice_lines, advances, vendor_charges, rules, close_runs, close_lines,
  payout_records FROM anon, authenticated;

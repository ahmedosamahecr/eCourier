-- ============================================================
-- eCourier — Initial Schema
-- ============================================================

-- gen_random_uuid() is built into the PostgreSQL versions used by Supabase.

-- 1. SUPER ADMIN TABLE
CREATE TABLE super_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. VENDORS / DSPs TABLE
CREATE TABLE vendors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_name VARCHAR(255) NOT NULL,
    owner_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    phone VARCHAR(50) NOT NULL,
    logo_url TEXT,
    slug VARCHAR(100) UNIQUE NOT NULL,
    theme_color VARCHAR(20) DEFAULT '#FF9900',
    font_family VARCHAR(50) DEFAULT 'Cairo',
    calculator_settings JSONB DEFAULT '{
        "base_shift_rate": 200,
        "avg_orders_per_shift": 15,
        "per_order_bonus": 10,
        "peak_hour_bonus": 50
    }'::jsonb,
    subscription_status VARCHAR(20) DEFAULT 'trial', -- 'trial', 'active', 'expired', 'suspended'
    trial_ends_at TIMESTAMP DEFAULT (CURRENT_TIMESTAMP + INTERVAL '7 days'),
    subscription_ends_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. SUPERVISORS TABLE
CREATE TABLE supervisors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID REFERENCES vendors(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. SERVICE ZONES TABLE
CREATE TABLE service_zones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID REFERENCES vendors(id) ON DELETE CASCADE,
    zone_name VARCHAR(100) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. APPLICANTS / COURIERS TABLE
CREATE TABLE applicants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID REFERENCES vendors(id) ON DELETE CASCADE,
    application_code VARCHAR(20) UNIQUE NOT NULL, -- Format: #AMZ-XXXX
    full_name VARCHAR(255) NOT NULL,
    phone VARCHAR(50) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    national_id VARCHAR(50) NOT NULL,
    vehicle_type VARCHAR(50) NOT NULL, -- 'motorcycle', 'scooter', 'bicycle'
    zone_id UUID REFERENCES service_zones(id) ON DELETE SET NULL,
    assigned_supervisor_id UUID REFERENCES supervisors(id) ON DELETE SET NULL,
    status VARCHAR(30) DEFAULT 'new', -- 'new', 'screening', 'documents_pending', 'onboarding', 'activated', 'rejected'
    documents JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. APPLICANT NOTES & MESSAGES TABLE
CREATE TABLE applicant_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    applicant_id UUID REFERENCES applicants(id) ON DELETE CASCADE,
    author_type VARCHAR(20) NOT NULL, -- 'vendor', 'supervisor', 'applicant'
    author_id UUID NOT NULL,
    author_name VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    is_public_to_applicant BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 7. BILLING & PAYMENTS LOGS
CREATE TABLE payment_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID REFERENCES vendors(id) ON DELETE CASCADE,
    amount DECIMAL(10,2) NOT NULL DEFAULT 200.00,
    payment_method VARCHAR(50) DEFAULT 'vodafone_cash',
    status VARCHAR(20) DEFAULT 'completed', -- 'pending', 'completed', 'failed'
    paid_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE INDEX idx_applicants_vendor ON applicants(vendor_id);
CREATE INDEX idx_applicants_status ON applicants(status);
CREATE INDEX idx_supervisors_vendor ON supervisors(vendor_id);
CREATE INDEX idx_zones_vendor ON service_zones(vendor_id);
CREATE INDEX idx_notes_applicant ON applicant_notes(applicant_id);
CREATE INDEX idx_payments_vendor ON payment_logs(vendor_id);

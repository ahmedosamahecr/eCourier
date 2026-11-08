-- 0008: production boundary for the server-owned data model.
--
-- The browser never talks to these tables directly. Next.js route handlers and Server Components
-- use SUPABASE_SERVICE_ROLE_KEY; anon and authenticated receive no table privileges or RLS policy.
-- The service role has BYPASSRLS and remains the only application data path.

ALTER TABLE super_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE supervisors ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE applicants ENABLE ROW LEVEL SECURITY;
ALTER TABLE applicant_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE governorates ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE optional_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE payslips ENABLE ROW LEVEL SECURITY;
ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupon_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_entitlement_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_leads ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE super_admins, vendors, supervisors, service_zones, applicants,
  applicant_notes, payment_logs, governorates, projects, branches, optional_services,
  service_subscriptions, payslips, plans, coupons, coupon_redemptions, vendor_subscriptions,
  tenant_entitlement_overrides, platform_audit_events, site_documents, site_versions,
  site_leads FROM anon, authenticated;

-- Identity documents and tenant logos are private. Objects are returned only through the app's
-- signed-file route; no storage.objects policy grants browser access. Marketing images use the
-- public site-media bucket created by 0007.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'private-files',
  'private-files',
  FALSE,
  8388608,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

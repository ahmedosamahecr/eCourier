import { requireStaffPage, staffForClient } from '@/lib/staff/session';
import { DashboardSidebar, DashboardMobileNav } from '@/components/dashboard/DashboardSidebar';
import { SupportBanner } from '@/components/admin/SupportBanner';
import { getTenantEntitlements } from '@/lib/platform/entitlements-server';

/**
 * Every dashboard page lives under this layout, which requires a team session (redirecting to
 * /dashboard/login otherwise). Pages still call requireStaffPage() themselves for their vendor and
 * permission checks; the layout is a second line, not the only one. During a platform support
 * session a persistent read-only banner sits on top.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireStaffPage();
  const staff = staffForClient(session);
  const entitlements = await getTenantEntitlements(session.vendor.id);
  const features = {
    payroll: Boolean(session.support) || entitlements.has('payroll'),
    courierPortal: Boolean(session.support) || entitlements.has('courier_portal'),
    customBranding: Boolean(session.support) || entitlements.has('custom_branding'),
  };
  const dashboardVendor = features.customBranding ? session.vendor : { ...session.vendor, logo_url: null, logo_file_id: null };

  return (
    <>
      {session.support && <SupportBanner companyName={session.vendor.company_name} adminEmail={session.support.admin_email} expiresAt={session.support.expires_at} />}
      <div className="min-h-screen lg:flex">
        <DashboardSidebar vendor={dashboardVendor} staff={staff} features={features} />
        <DashboardMobileNav vendor={dashboardVendor} staff={staff} features={features} />
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="flex-1 pb-24 lg:pb-0">{children}</div>
        </div>
      </div>
    </>
  );
}

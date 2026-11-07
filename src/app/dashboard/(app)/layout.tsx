import { requireStaffPage, staffForClient } from '@/lib/staff/session';
import { DashboardSidebar, DashboardMobileNav } from '@/components/dashboard/DashboardSidebar';

/**
 * Every dashboard page lives under this layout, which requires a team session (redirecting to
 * /dashboard/login otherwise). Pages still call requireStaffPage() themselves for their vendor and
 * permission checks; the layout is a second line, not the only one.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireStaffPage();
  const staff = staffForClient(session);

  return (
    <div className="min-h-screen lg:flex">
      <DashboardSidebar vendor={session.vendor} staff={staff} />
      <DashboardMobileNav vendor={session.vendor} staff={staff} />
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex-1 pb-24 lg:pb-0">{children}</div>
      </div>
    </div>
  );
}

import { requireAdminPage, adminForClient } from '@/lib/platform/session';
import { countNewLeads } from '@/lib/site/store';
import { AdminSidebar } from '@/components/admin/AdminSidebar';

export const metadata = { title: 'إدارة المنصة' };

const isDemoMode = (process.env.NEXT_PUBLIC_DATA_SOURCE ?? 'mock') === 'mock';

/**
 * Every console page sits under this layout, which requires an operator session (redirecting to
 * /admin/login otherwise). Pages still call requireAdminPage() for their own permission checks.
 */
export default async function AdminConsoleLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdminPage();
  const newLeads = await countNewLeads();
  return (
    <div className="min-h-screen lg:flex">
      <AdminSidebar operator={adminForClient(session)} demo={isDemoMode} initialNewLeads={newLeads} />
      <main className="flex-1 min-w-0">
        <div className="max-w-screen-xl mx-auto p-5 lg:p-8">{children}</div>
      </main>
    </div>
  );
}

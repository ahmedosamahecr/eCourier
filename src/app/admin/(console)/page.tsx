import { getAllApplicants, getAllPayments, getVendors } from '@/lib/repository';
import { requireAdminPage } from '@/lib/platform/session';
import { AdminView } from '@/components/admin/AdminView';

export const dynamic = 'force-dynamic';

// Interim overview: the existing tenants and payments tables behind operator sign-in. Replaced by
// the command-center overview in tasks.md P11.
export default async function AdminPage() {
  const session = await requireAdminPage('/admin');
  const [vendors, payments, applicants] = await Promise.all([getVendors(), getAllPayments(), getAllApplicants()]);

  const applicantsByVendor = applicants.reduce<Record<string, number>>((acc, a) => {
    acc[a.vendor_id] = (acc[a.vendor_id] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <AdminView
      vendors={vendors}
      payments={payments}
      applicantsByVendor={applicantsByVendor}
      totalApplicants={applicants.length}
      canManage={session.permissions.has('tenants.manage')}
      now={Date.now()}
    />
  );
}

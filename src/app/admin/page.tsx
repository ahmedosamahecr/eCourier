import { getAllApplicants, getAllPayments, getVendors } from '@/lib/repository';
import { AdminView } from '@/components/admin/AdminView';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const [vendors, payments, applicants] = await Promise.all([getVendors(), getAllPayments(), getAllApplicants()]);

  const applicantsByVendor = applicants.reduce<Record<string, number>>((acc, a) => {
    acc[a.vendor_id] = (acc[a.vendor_id] ?? 0) + 1;
    return acc;
  }, {});

  return <AdminView vendors={vendors} payments={payments} applicantsByVendor={applicantsByVendor} totalApplicants={applicants.length} />;
}

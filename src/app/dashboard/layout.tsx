import { notFound } from 'next/navigation';
import { getVendorById } from '@/lib/repository';
import { DEMO_VENDOR_ID } from '@/lib/constants';
import { DashboardSidebar, DashboardMobileNav } from '@/components/dashboard/DashboardSidebar';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const vendor = await getVendorById(DEMO_VENDOR_ID);
  if (!vendor) notFound();

  return (
    <div className="min-h-screen lg:flex">
      <DashboardSidebar vendor={vendor} />
      <DashboardMobileNav vendor={vendor} />
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex-1 pb-24 lg:pb-0">{children}</div>
      </div>
    </div>
  );
}

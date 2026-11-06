import { notFound } from 'next/navigation';
import { getVendorById } from '@/lib/repository';
import { DEMO_VENDOR_ID } from '@/lib/constants';
import { cairoToday } from '@/lib/egypt/national-id';
import { weekStartOf } from '@/lib/payroll/engine';
import { readWeekStart } from '@/lib/payroll/rules';
import { loadWeek } from '@/lib/payroll/service';
import { PayrollView } from '@/components/payroll/PayrollView';

export const metadata = { title: 'المرتبات' };

// Reads the in-memory repository and depends on today's date, so render per request.
export const dynamic = 'force-dynamic';

export default async function PayrollPage({ searchParams }: { searchParams: { week?: string; open?: string } }) {
  const vendor = await getVendorById(DEMO_VENDOR_ID);
  if (!vendor) notFound();

  const currentWeek = weekStartOf(cairoToday());
  // Any Sunday up to this week; anything else (missing, invalid, future) falls back to this week.
  const requested = readWeekStart(searchParams.week);
  const weekStart = requested.ok && requested.value <= currentWeek ? requested.value : currentWeek;
  const data = await loadWeek(vendor.id, weekStart);

  return <PayrollView vendorId={vendor.id} currentWeek={currentWeek} initialData={data} openApplicantId={searchParams.open} />;
}

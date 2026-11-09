import { requireStaffPage } from '@/lib/staff/session';
import { cairoToday } from '@/lib/egypt/national-id';
import { weekStartOf } from '@/lib/payroll/engine';
import { readWeekStart } from '@/lib/payroll/rules';
import { loadWeek } from '@/lib/payroll/service';
import { getTenantEntitlements } from '@/lib/platform/entitlements-server';
import { PayrollView } from '@/components/payroll/PayrollView';
import { ForbiddenPage } from '@/components/dashboard/ForbiddenPage';

export const metadata = { title: 'المرتبات' };

// Reads the in-memory repository and depends on today's date, so render per request.
export const dynamic = 'force-dynamic';

export default async function PayrollPage({ searchParams }: { searchParams: { week?: string; open?: string } }) {
  const session = await requireStaffPage('/dashboard/payroll');
  if (!session.permissions.has('payroll.read')) return <ForbiddenPage />;
  const entitlements = await getTenantEntitlements(session.vendor.id);
  if (!session.support && !entitlements.has('payroll')) {
    return <ForbiddenPage title="المرتبات غير متاحة في الباقة الحالية" description="يمكن لمالك الشركة التواصل مع إدارة المنصة لترقية الباقة أو تفعيل الميزة." />;
  }
  const { vendor } = session;

  const currentWeek = weekStartOf(cairoToday());
  // Any Sunday up to this week; anything else (missing, invalid, future) falls back to this week.
  const requested = readWeekStart(searchParams.week);
  const weekStart = requested.ok && requested.value <= currentWeek ? requested.value : currentWeek;
  const data = await loadWeek(vendor.id, weekStart);

  return (
    <PayrollView
      currentWeek={currentWeek}
      initialData={data}
      openApplicantId={searchParams.open}
      canWrite={session.permissions.has('payroll.write')}
    />
  );
}

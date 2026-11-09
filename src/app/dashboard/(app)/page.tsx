import { getApplicantsByVendor, getPayslipsByWeek, getSupervisorsByVendor, getZonesByVendor, withoutCredentials, withoutIdentity, withoutStaffCredentials } from '@/lib/repository';
import { requireStaffPage, staffForClient } from '@/lib/staff/session';
import { cairoToday } from '@/lib/egypt/national-id';
import { addDays, weekStartOf } from '@/lib/payroll/engine';
import { OverviewView, type PayrollSnapshot } from '@/components/dashboard/OverviewWidgets';
import type { Payslip } from '@/types';
import { getTenantEntitlements } from '@/lib/platform/entitlements-server';

export const metadata = { title: 'نظرة عامة' };

// Data lives in the in-memory repository, so this page must render per request, not at build time.
export const dynamic = 'force-dynamic';

const count = (payslips: Payslip[], status: Payslip['status']) => payslips.filter((p) => p.status === status).length;
const net = (payslips: Payslip[]) => payslips.reduce((sum, p) => sum + p.result.net_piasters, 0);

export default async function DashboardOverview() {
  const session = await requireStaffPage('/dashboard');
  const { vendor } = session;
  const entitlements = await getTenantEntitlements(vendor.id);
  const canSeePayroll = session.permissions.has('payroll.read') && (Boolean(session.support) || entitlements.has('payroll'));
  const canSeeDocuments = session.permissions.has('applicants.documents');

  const currentWeek = weekStartOf(cairoToday());
  const [applicants, supervisors, zones, thisWeek, lastWeek] = await Promise.all([
    getApplicantsByVendor(vendor.id),
    getSupervisorsByVendor(vendor.id),
    getZonesByVendor(vendor.id),
    canSeePayroll ? getPayslipsByWeek(vendor.id, currentWeek) : Promise.resolve<Payslip[]>([]),
    canSeePayroll ? getPayslipsByWeek(vendor.id, addDays(currentWeek, -7)) : Promise.resolve<Payslip[]>([]),
  ]);

  // Payroll figures reach the browser only for roles that may read payroll.
  const payroll: PayrollSnapshot | null = canSeePayroll
    ? {
        current_week: currentWeek,
        couriers: applicants.filter((a) => a.status === 'activated').length,
        current: { entered: thisWeek.length, published: count(thisWeek, 'published'), paid: count(thisWeek, 'paid'), net_piasters: net(thisWeek) },
        last_week: lastWeek.length
          ? { net_piasters: net(lastWeek), paid: count(lastWeek, 'paid'), published: count(lastWeek, 'published'), drafts: count(lastWeek, 'draft') }
          : null,
      }
    : null;

  return (
    <OverviewView
      vendor={vendor}
      staff={staffForClient(session)}
      applicants={applicants.map((a) => (canSeeDocuments ? withoutCredentials(a) : withoutIdentity(withoutCredentials(a))))}
      canSeeDocuments={canSeeDocuments}
      supervisors={supervisors.map(withoutStaffCredentials)}
      zones={zones}
      payroll={payroll}
    />
  );
}

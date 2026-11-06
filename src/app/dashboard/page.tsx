import { notFound } from 'next/navigation';
import {
  getApplicantsByVendor,
  getPayslipsByWeek,
  getSupervisorsByVendor,
  getVendorById,
  getZonesByVendor,
  withoutCredentials,
} from '@/lib/repository';
import { DEMO_VENDOR_ID } from '@/lib/constants';
import { cairoToday } from '@/lib/egypt/national-id';
import { addDays, weekStartOf } from '@/lib/payroll/engine';
import { OverviewView, type PayrollSnapshot } from '@/components/dashboard/OverviewWidgets';
import type { Payslip } from '@/types';

export const metadata = { title: 'نظرة عامة' };

// Data lives in the in-memory repository, so this page must render per request, not at build time.
export const dynamic = 'force-dynamic';

const count = (payslips: Payslip[], status: Payslip['status']) => payslips.filter((p) => p.status === status).length;
const net = (payslips: Payslip[]) => payslips.reduce((sum, p) => sum + p.result.net_piasters, 0);

export default async function DashboardOverview() {
  const currentWeek = weekStartOf(cairoToday());
  const [vendor, applicants, supervisors, zones, thisWeek, lastWeek] = await Promise.all([
    getVendorById(DEMO_VENDOR_ID),
    getApplicantsByVendor(DEMO_VENDOR_ID),
    getSupervisorsByVendor(DEMO_VENDOR_ID),
    getZonesByVendor(DEMO_VENDOR_ID),
    getPayslipsByWeek(DEMO_VENDOR_ID, currentWeek),
    getPayslipsByWeek(DEMO_VENDOR_ID, addDays(currentWeek, -7)),
  ]);
  if (!vendor) notFound();

  const payroll: PayrollSnapshot = {
    current_week: currentWeek,
    couriers: applicants.filter((a) => a.status === 'activated').length,
    current: { entered: thisWeek.length, published: count(thisWeek, 'published'), paid: count(thisWeek, 'paid'), net_piasters: net(thisWeek) },
    last_week: lastWeek.length
      ? { net_piasters: net(lastWeek), paid: count(lastWeek, 'paid'), published: count(lastWeek, 'published'), drafts: count(lastWeek, 'draft') }
      : null,
  };

  return (
    <OverviewView vendor={vendor} applicants={applicants.map(withoutCredentials)} supervisors={supervisors} zones={zones} payroll={payroll} />
  );
}

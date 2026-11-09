import { NextRequest, NextResponse } from 'next/server';
import { getApplicantsByVendor, getBranchesByVendor, getPayslipsByWeek, getProjectsByVendor } from '@/lib/repository';
import { readWeekStart } from '@/lib/payroll/rules';
import { payoutSheetCsv, type PayoutRow } from '@/lib/payroll/payout-sheet';
import { branchFullName, PAYSLIP_STATUS_META } from '@/lib/payroll/format';
import { fieldError } from '@/lib/http/json';
import { requireStaff } from '@/lib/staff/session';

/**
 * GET /api/payroll/weeks/[weekStart]/payout-sheet?status=published|all (payroll.read)
 * The week's payout sheet as CSV for the signed-in member's company, grouped by payout method.
 * Published payslips only by default (what is ready to be paid); `status=all` adds drafts and paid ones.
 */
export async function GET(req: NextRequest, { params }: { params: { weekStart: string } }) {
  const auth = await requireStaff(req, 'payroll.read', { entitlements: ['payroll', 'payroll_export'] });
  if (!auth.ok) return auth.response;
  const vendorId = auth.session.vendor.id;
  const week = readWeekStart(params.weekStart);
  if (!week.ok) return fieldError(week.error);
  const all = req.nextUrl.searchParams.get('status') === 'all';
  const [applicants, payslips, projects, branches] = await Promise.all([
    getApplicantsByVendor(vendorId),
    getPayslipsByWeek(vendorId, week.value),
    getProjectsByVendor(vendorId),
    getBranchesByVendor(vendorId),
  ]);
  const rows: PayoutRow[] = payslips
    .filter((p) => all || p.status === 'published')
    .map((p) => {
      const applicant = applicants.find((a) => a.id === p.applicant_id);
      const branch = branches.find((b) => b.id === p.branch_id);
      const project = projects.find((x) => x.id === p.project_id);
      return {
        courier_name: applicant?.full_name ?? '—',
        application_code: applicant?.application_code ?? '',
        phone: applicant?.phone ?? '',
        branch: branchFullName(branch, project),
        method: p.payout.method ?? applicant?.payout_method ?? null,
        account: p.payout.account ?? applicant?.payout_account ?? null,
        net_piasters: p.result.net_piasters,
        status: PAYSLIP_STATUS_META[p.status].label,
      };
    });
  return new NextResponse(payoutSheetCsv(rows), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="payout-${week.value}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}

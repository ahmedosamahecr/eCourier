import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Info } from 'lucide-react';
import { formatPiasters } from '@/lib/money';
import { weekDatesLabel, weekLabel } from '@/lib/payroll/engine';
import { SALARY_COPY, salaryDaysHeading } from '@/lib/payroll/presentation';
import { branchFullName, describeTerms } from '@/lib/payroll/format';
import { maskAccount, PAYOUT_METHOD_META } from '@/lib/payroll/rules';
import { formatDate } from '@/lib/utils';
import { requirePortalPage, toPortalApplicant } from '@/lib/portal/session';
import { portalPayslip } from '@/lib/portal/data';
import { portalPaths } from '@/lib/portal/paths';
import { getBranchById, getProjectById } from '@/lib/repository';
import { PortalShell } from '@/components/portal/PortalShell';
import { PayslipDaysTable, PayslipStatusChip, UpdatedBadge } from '@/components/portal/PayslipCards';
import { MarkPayslipSeen } from '@/components/portal/NewPayslipBanner';
import { payslipVersion } from '@/components/portal/portal-helpers';
import { PayslipLines } from '@/components/payroll/PayslipLines';
import { SalaryBreakdownSummary } from '@/components/payroll/SalaryBreakdown';
import { Card } from '@/components/ui/Card';
import { Alert } from '@/components/ui/Alert';

export const metadata = { title: 'تفاصيل التقفيلة' };

export default async function PayslipPage({ params }: { params: { slug: string; id: string } }) {
  const { vendor, applicant } = await requirePortalPage(params.slug);
  const payslip = await portalPayslip(applicant.id, params.id);
  if (!payslip) notFound();
  const [branch, project] = await Promise.all([getBranchById(payslip.branch_id), getProjectById(payslip.project_id)]);
  const method = payslip.payout.method ?? applicant.payout_method;
  const account = payslip.payout.account ?? applicant.payout_account;

  return (
    <PortalShell vendor={vendor} applicant={toPortalApplicant(applicant)}>
      <MarkPayslipSeen applicantId={applicant.id} version={payslipVersion(payslip)} />
      <Link href={portalPaths.earnings(vendor.slug)} className="inline-flex min-h-11 items-center gap-2 text-small font-medium text-muted-foreground hover:text-foreground rounded-sm mb-2">
        <ArrowRight size={16} aria-hidden /> كل الحسابات
      </Link>

      <Card className="relative overflow-hidden p-6 bg-navy text-on-navy border-transparent mb-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-h3">{weekLabel(payslip.week_start)}</h1>
            <p className="text-caption font-normal text-on-navy-subtle"><bdi>{weekDatesLabel(payslip.week_start)}</bdi></p>
          </div>
          <div className="flex items-center gap-2">
            <UpdatedBadge payslip={payslip} />
            <PayslipStatusChip payslip={payslip} />
          </div>
        </div>
        <p className="mt-4 text-caption text-on-navy-muted">صافي الأسبوع</p>
        <p className="text-display tabular-nums">{formatPiasters(payslip.result.net_piasters)}</p>
        <p className="text-small text-on-navy-muted mt-1">
          {payslip.result.worked_days} أيام عمل · {payslip.result.total_orders} طلب
          {payslip.terms_snapshot.night_enabled && payslip.result.total_night_orders > 0 ? ` (${payslip.result.total_night_orders} ليلي)` : ''}
        </p>
      </Card>

      {payslip.updated_after_publish_at && (
        <Alert tone="info" icon={<Info size={18} />} compact className="mb-4">
          عدّل الفريق هذه التقفيلة بتاريخ {formatDate(payslip.updated_after_publish_at)} بعد نشرها. الأرقام أدناه هي الأحدث.
        </Alert>
      )}

      <section className="mb-4" aria-labelledby="payout-heading">
        <Card className="p-4">
          <h2 id="payout-heading" className="text-caption text-muted-foreground mb-2">
            الدفع
          </h2>
          {payslip.status === 'paid' ? (
            <>
              <p className="text-small font-bold text-success-strong">تم الدفع{payslip.payout.paid_at ? ` يوم ${formatDate(payslip.payout.paid_at)}` : ''}</p>
              <p className="text-small text-muted-foreground mt-0.5">
                {method ? PAYOUT_METHOD_META[method].label : 'طريقة غير محددة'}
                {account ? ` · ${maskAccount(account)}` : ''}
                {payslip.payout.reference ? ` · مرجع ${payslip.payout.reference}` : ''}
              </p>
            </>
          ) : (
            <>
              <p className="text-small font-bold text-warning-strong">قيد الدفع</p>
              <p className="text-small text-muted-foreground mt-0.5">
                {method ? `سيُحوَّل عبر ${PAYOUT_METHOD_META[method].label}${account ? ` · ${maskAccount(account)}` : ''}` : 'لم تحدد طريقة القبض بعد؛ أضفها من «حسابي».'}
              </p>
            </>
          )}
        </Card>
      </section>

      <section className="mb-4" aria-labelledby="days-heading">
        <h2 id="days-heading" className="text-caption text-muted-foreground mb-2 px-1">
          {salaryDaysHeading(payslip.week_start)}
        </h2>
        <PayslipDaysTable payslip={payslip} />
        <p className="mt-2 px-1 text-caption font-normal leading-relaxed text-muted-foreground">
          {SALARY_COPY.dayAmountExplanation}
        </p>
      </section>

      <section className="mb-4" aria-labelledby="lines-heading">
        <h2 id="lines-heading" className="text-caption text-muted-foreground mb-2 px-1">
          تفاصيل الحساب
        </h2>
        <Card className="p-4">
          <SalaryBreakdownSummary extras={payslip.extras} result={payslip.result} />
          <div className="my-4 border-t" aria-hidden="true" />
          <PayslipLines lines={payslip.result.lines} gross={payslip.result.gross_piasters} deductions={payslip.result.deductions_piasters} net={payslip.result.net_piasters} explain />
        </Card>
      </section>

      <p className="text-caption font-normal text-muted-foreground px-1">
        {branchFullName(branch, project)} · {describeTerms(payslip.terms_snapshot)}
        {payslip.terms_snapshot.night_enabled ? ` · النهاري من ${payslip.terms_snapshot.day_window_start} إلى ${payslip.terms_snapshot.day_window_end}` : ''}
      </p>
    </PortalShell>
  );
}

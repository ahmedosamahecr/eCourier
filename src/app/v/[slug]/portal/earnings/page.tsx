import { Wallet } from 'lucide-react';
import { requirePortalPage, toPortalApplicant } from '@/lib/portal/session';
import { portalPayslips } from '@/lib/portal/data';
import { formatPiasters } from '@/lib/money';
import { PortalHeading, PortalShell } from '@/components/portal/PortalShell';
import { PayslipRow } from '@/components/portal/PayslipCards';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/Primitives';

export const metadata = { title: 'الحسابات' };

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/** "أكتوبر 2026" of the week's Sunday. */
function monthOf(weekStart: string): string {
  const [year, month] = weekStart.split('-').map(Number);
  return `${MONTHS[month - 1]} ${year}`;
}

export default async function EarningsPage({ params }: { params: { slug: string } }) {
  const { vendor, applicant } = await requirePortalPage(params.slug);
  const payslips = await portalPayslips(applicant.id);
  const paidNet = payslips.filter((p) => p.status === 'paid').reduce((sum, p) => sum + p.result.net_piasters, 0);
  const awaitingNet = payslips.filter((p) => p.status === 'published').reduce((sum, p) => sum + p.result.net_piasters, 0);

  const groups: { month: string; items: typeof payslips }[] = [];
  for (const payslip of payslips) {
    const month = monthOf(payslip.week_start);
    const group = groups.find((g) => g.month === month);
    if (group) group.items.push(payslip);
    else groups.push({ month, items: [payslip] });
  }

  return (
    <PortalShell vendor={vendor} applicant={toPortalApplicant(applicant)}>
      <PortalHeading title="الحسابات" description="تقفيلاتك الأسبوعية بعد مراجعة الفريق ونشرها." />
      <div className="grid grid-cols-2 gap-3 mb-6">
        <Card className="p-4">
          <p className="text-caption text-muted-foreground">قيد الدفع</p>
          <p className="mt-1 text-h3 tabular-nums text-warning-strong">{formatPiasters(awaitingNet)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-caption text-muted-foreground">تم دفعه</p>
          <p className="mt-1 text-h3 tabular-nums text-success-strong">{formatPiasters(paidNet)}</p>
        </Card>
      </div>
      {payslips.length === 0 ? (
        <EmptyState pattern="parcel" icon={<Wallet size={24} />} title="لا توجد تقفيلات بعد" description="تظهر هنا تقفيلاتك بعد أن يراجعها الفريق وينشرها." />
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.month} aria-labelledby={`month-${group.month}`}>
              <h2 id={`month-${group.month}`} className="text-caption text-muted-foreground mb-2 px-1">
                {group.month}
              </h2>
              <Card className="p-1">
                <ul className="divide-y">
                  {group.items.map((payslip) => (
                    <PayslipRow key={payslip.id} slug={vendor.slug} payslip={payslip} />
                  ))}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </PortalShell>
  );
}

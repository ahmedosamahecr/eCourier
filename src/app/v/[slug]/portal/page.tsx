import Link from 'next/link';
import { AlertTriangle, ChevronLeft, HeartHandshake, MapPin, Wallet } from 'lucide-react';
import { formatPiasters } from '@/lib/money';
import { weekDatesLabel, weekLabel } from '@/lib/payroll/engine';
import { branchFullName } from '@/lib/payroll/format';
import { PAYOUT_METHOD_META } from '@/lib/payroll/rules';
import { requirePortalPage, toPortalApplicant } from '@/lib/portal/session';
import { portalAssignment, portalPayslips, portalServices } from '@/lib/portal/data';
import { portalPaths } from '@/lib/portal/paths';
import { PortalShell } from '@/components/portal/PortalShell';
import { PayslipStatusChip, UpdatedBadge } from '@/components/portal/PayslipCards';
import { NewPayslipBanner } from '@/components/portal/NewPayslipBanner';
import { InstallBanner } from '@/components/portal/InstallBanner';
import { firstName, payslipVersion } from '@/components/portal/portal-helpers';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Alert } from '@/components/ui/Alert';
import { ApplicantStatusBadge } from '@/components/ui/Badge';

export const metadata = { title: 'الرئيسية' };

export default async function PortalHomePage({ params }: { params: { slug: string } }) {
  const { vendor, applicant } = await requirePortalPage(params.slug);
  const [payslips, { project, branch }, services] = await Promise.all([portalPayslips(applicant.id), portalAssignment(applicant), portalServices(applicant)]);
  const latest = payslips[0] ?? null;
  const recent = payslips.slice(0, 4);
  const recentNet = recent.reduce((sum, p) => sum + p.result.net_piasters, 0);
  const awaiting = payslips.filter((p) => p.status === 'published');
  const awaitingNet = awaiting.reduce((sum, p) => sum + p.result.net_piasters, 0);
  const activeServices = services.filter((s) => s.subscription);
  const slug = vendor.slug;

  return (
    <PortalShell vendor={vendor} applicant={toPortalApplicant(applicant)}>
      <InstallBanner slug={slug} />
      <div className="mb-6">
        <p className="text-small text-muted-foreground">أهلًا</p>
        <h1 className="text-h2">{firstName(applicant.full_name)} 👋</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
          <ApplicantStatusBadge status={applicant.status} size="sm" />
          <span className="inline-flex items-center gap-1">
            <MapPin size={12} aria-hidden /> {branchFullName(branch, project)}
          </span>
        </div>
      </div>

      {latest && <NewPayslipBanner slug={slug} applicantId={applicant.id} payslipId={latest.id} version={payslipVersion(latest)} weekLabel={weekLabel(latest.week_start)} />}

      {!applicant.payout_method && (
        <Alert
          tone="warning"
          icon={<AlertTriangle size={18} />}
          title="أضف طريقة القبض"
          className="mb-6"
          action={
            <Link href={`${portalPaths.account(slug)}?open=payout`} className="text-small font-semibold text-warning-strong underline-offset-4 hover:underline min-h-11 inline-flex items-center">
              إضافة طريقة القبض
            </Link>
          }
        >
          لم تحدد بعد كيف تستلم مرتبك (فودافون كاش، إنستاباي…). أضفها حتى يُرسل لك الفريق المستحقات.
        </Alert>
      )}

      {/* Latest payslip */}
      <section aria-labelledby="latest-heading" className="mb-6">
        <h2 id="latest-heading" className="sr-only">
          آخر تقفيلة
        </h2>
        {latest ? (
          <Link href={portalPaths.payslip(slug, latest.id)} className="block rounded-lg">
            <Card className="relative overflow-hidden p-6 bg-navy text-on-navy border-transparent hover:shadow-md transition-shadow duration-200">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-caption text-on-navy-muted">{weekLabel(latest.week_start)} · آخر تقفيلة</p>
                  <p className="text-caption font-normal text-on-navy-subtle"><bdi>{weekDatesLabel(latest.week_start)}</bdi></p>
                </div>
                <div className="flex items-center gap-2">
                  <UpdatedBadge payslip={latest} />
                  <PayslipStatusChip payslip={latest} />
                </div>
              </div>
              <p className="mt-4 text-display tabular-nums">{formatPiasters(latest.result.net_piasters)}</p>
              <p className="text-small text-on-navy-muted mt-1">
                {latest.result.worked_days} أيام عمل · {latest.result.total_orders} طلب
              </p>
              <span className="mt-4 inline-flex items-center gap-1 text-small font-semibold text-on-navy">
                التفاصيل <ChevronLeft size={16} aria-hidden />
              </span>
            </Card>
          </Link>
        ) : (
          <Card className="p-6">
            <p className="text-body font-bold">لا توجد تقفيلات بعد</p>
            <p className="text-small text-muted-foreground mt-1">ستظهر هنا أول تقفيلة أسبوعية بعد أن يراجعها الفريق وينشرها، عادةً في بداية الأسبوع التالي.</p>
          </Card>
        )}
      </section>

      {/* Summary tiles */}
      <section className="grid grid-cols-2 gap-3 mb-6" aria-label="ملخص">
        <Card className="p-4">
          <p className="text-caption text-muted-foreground">قيد الدفع</p>
          <p className="mt-1 text-h3 tabular-nums">{formatPiasters(awaitingNet)}</p>
          <p className="text-caption font-normal text-muted-foreground">{awaiting.length ? `${awaiting.length} تقفيلة` : 'لا شيء معلّق'}</p>
        </Card>
        <Card className="p-4">
          <p className="text-caption text-muted-foreground">آخر {recent.length || 4} أسابيع</p>
          <p className="mt-1 text-h3 tabular-nums">{formatPiasters(recentNet)}</p>
          <p className="text-caption font-normal text-muted-foreground">
            {applicant.payout_method ? PAYOUT_METHOD_META[applicant.payout_method].label : 'بدون طريقة قبض'}
          </p>
        </Card>
      </section>

      {/* Shortcuts */}
      <section className="space-y-3" aria-label="اختصارات">
        <Link href={portalPaths.earnings(slug)} className="block rounded-md">
          <Card className="p-4 flex items-center gap-4 hover:bg-accent transition-colors duration-150">
            <span className="size-10 rounded-sm bg-primary-soft text-primary-strong flex items-center justify-center shrink-0">
              <Wallet size={20} />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-small font-bold">كل الحسابات</span>
              <span className="block text-caption font-normal text-muted-foreground">{payslips.length} تقفيلة منشورة</span>
            </span>
            <ChevronLeft size={18} className="text-muted-foreground" aria-hidden />
          </Card>
        </Link>
        <Link href={portalPaths.services(slug)} className="block rounded-md">
          <Card className="p-4 flex items-center gap-4 hover:bg-accent transition-colors duration-150">
            <span className="size-10 rounded-sm bg-teal-soft text-teal-strong flex items-center justify-center shrink-0">
              <HeartHandshake size={20} />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-small font-bold">الخدمات الاختيارية</span>
              <span className="block text-caption font-normal text-muted-foreground">
                {activeServices.length ? `مشترك في ${activeServices.map((s) => s.service.name).join(' و')}` : `${services.length} خدمة متاحة`}
              </span>
            </span>
            <ChevronLeft size={18} className="text-muted-foreground" aria-hidden />
          </Card>
        </Link>
      </section>

      {applicant.status !== 'activated' && (
        <div className="mt-6">
          <Button asChild variant="outline" className="w-full">
            <Link href={`/v/${slug}/track?code=${encodeURIComponent(applicant.application_code)}`}>متابعة طلب التقديم والمستندات</Link>
          </Button>
        </div>
      )}
    </PortalShell>
  );
}

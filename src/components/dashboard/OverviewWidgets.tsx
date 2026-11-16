'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  BadgeCheck,
  Clock,
  Copy,
  ExternalLink,
  FileWarning,
  Hourglass,
  ShieldAlert,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';
import type { DashboardApplicant, ServiceZone, TeamSupervisor, Vendor } from '@/types';
import type { StaffClientInfo } from '@/lib/staff/session';
import { cn, daysUntil, isolateLtr, timeAgo } from '@/lib/utils';
import { PIPELINE_ORDER, STATUS_META } from '@/lib/constants';
import { cairoToday } from '@/lib/egypt/national-id';
import { daysBetweenIso, formatDays, summarizeDocuments } from '@/lib/documents';
import { formatPiasters } from '@/lib/money';
import { addDays, weekDatesLabel, weekLabel } from '@/lib/payroll/engine';
import { fadeUp, staggerContainer } from '@/lib/motion';
import { Button } from '@/components/ui/Button';
import { Card, SectionHeading } from '@/components/ui/Card';
import { KpiCard, KpiGrid } from '@/components/ui/KpiCard';
import { ApplicantStatusBadge, Chip } from '@/components/ui/Badge';
import { Avatar, EmptyState, PageHeader, ProgressBar } from '@/components/ui/Primitives';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Pattern } from '@/components/ui/Pattern';
import { useToast } from '@/components/ui/Toast';

const WEEK = 7 * 24 * 60 * 60 * 1000;

/** This week's payroll progress and last week's total, computed on the server from the payslips. */
export interface PayrollSnapshot {
  current_week: string;
  /** Activated couriers, i.e. the rows the payroll page expects a payslip for. */
  couriers: number;
  current: { entered: number; published: number; paid: number; net_piasters: number };
  last_week: { net_piasters: number; paid: number; published: number; drafts: number } | null;
}

export function OverviewView({
  vendor,
  staff,
  canSeeDocuments,
  applicants,
  supervisors,
  zones,
  payroll,
}: {
  vendor: Vendor;
  staff: StaffClientInfo;
  /** applicants.documents: shows the document alerts card (identity data is stripped otherwise). */
  canSeeDocuments: boolean;
  applicants: DashboardApplicant[];
  supervisors: TeamSupervisor[];
  zones: ServiceZone[];
  /** Null when the member's role may not read payroll (the card is then not rendered). */
  payroll: PayrollSnapshot | null;
}) {
  const toast = useToast();
  const now = Date.now();

  const newThisWeek = applicants.filter((a) => now - new Date(a.created_at).getTime() < WEEK).length;
  const inReview = applicants.filter((a) => a.status === 'screening' || a.status === 'onboarding').length;
  const docsPending = applicants.filter((a) => a.status === 'documents_pending').length;
  const activated = applicants.filter((a) => a.status === 'activated').length;
  const trialDays = daysUntil(vendor.trial_ends_at);

  const recent = [...applicants]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 6);

  const landingUrl = `/v/${vendor.slug}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${landingUrl}`);
      toast.success('تم نسخ رابط صفحة التقديم', 'شاركه مع المناديب على واتساب أو فيسبوك.');
    } catch {
      toast.error('تعذر النسخ', 'انسخ الرابط يدويًا من شريط العنوان.');
    }
  }

  return (
    <div className="p-5 lg:p-8 max-w-screen-xl mx-auto">
      <PageHeader
        eyebrow={new Date().toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' })}
        title={<>أهلاً، {staff.name}</>}
        description={`حالة التوظيف في ${vendor.company_name} الآن. المؤشرات تتحدث مباشرة من لوحة المتقدمين.`}
        actions={
          <>
            <Button variant="outline" onClick={copyLink}>
              <Copy size={16} /> نسخ رابط التقديم
            </Button>
            <Button asChild>
              <a href={landingUrl} target="_blank" rel="noreferrer">
                فتح صفحة التقديم <ExternalLink size={16} />
              </a>
            </Button>
          </>
        }
      />

      {vendor.subscription_status === 'trial' && trialDays !== null && trialDays <= 7 && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          role="status"
          className="relative overflow-hidden mb-6 flex items-center gap-4 rounded-md border border-warning/40 bg-warning-soft px-5 py-4"
        >
          {/* Sekka "tape" pattern: caution, at low contrast. */}
          <Pattern name="tape" className="text-warning/[0.12]" />
          <span className="relative size-10 shrink-0 rounded-sm bg-warning text-navy flex items-center justify-center">
            <Hourglass size={18} />
          </span>
          <div className="relative">
            <p className="text-small font-bold">
              {trialDays > 0 ? `فترتك التجريبية تنتهي خلال ${trialDays} أيام` : 'انتهت فترتك التجريبية'}
            </p>
            <p className="text-caption font-normal text-warning-strong">
              فعّل الاشتراك قبل انتهائها لتظل صفحة التقديم مفتوحة للمتقدمين الجدد.
            </p>
          </div>
        </motion.div>
      )}

      <KpiGrid className="mb-6">
        <KpiCard
          label="إجمالي المتقدمين"
          value={applicants.length}
          icon={<Users size={18} />}
          tone="info"
          hint={newThisWeek > 0 ? `+${newThisWeek} خلال آخر 7 أيام` : 'لا طلبات جديدة هذا الأسبوع'}
        />
        <KpiCard
          label="قيد المراجعة والتدريب"
          value={inReview}
          icon={<Clock size={18} />}
          tone="warning"
          hint="يحتاجون قرارًا من الفريق"
        />
        <KpiCard
          label="مستندات مطلوبة"
          value={docsPending}
          icon={<FileWarning size={18} />}
          tone="urgent"
          hint="متوقفون في انتظار المندوب"
        />
        <KpiCard
          label="مناديب مفعّلين"
          value={activated}
          icon={<Truck size={18} />}
          tone="success"
          hint={`من ${applicants.length} متقدم`}
        />
      </KpiGrid>

      {/* minmax(0, …) tracks: a card's min-content width must never push the page past a phone screen. */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-5">
        <div className="space-y-5">
          <PipelineFunnel applicants={applicants} />
          <SupervisorsLoad supervisors={supervisors} applicants={applicants} />
        </div>
        <div className="space-y-5">
          {payroll && <PayrollCard payroll={payroll} />}
          {canSeeDocuments && <DocumentAlerts applicants={applicants} />}
          <RecentApplicants recent={recent} zones={zones} />
          <ZonesCard zones={zones} applicants={applicants} />
        </div>
      </div>
    </div>
  );
}
// ============================================================
// Payroll — where this week's payslips stand, and last week's total
// ============================================================
function PayrollCard({ payroll }: { payroll: PayrollSnapshot }) {
  const { couriers, current, last_week: lastWeek } = payroll;
  const missing = Math.max(0, couriers - current.entered);
  const tiles = [
    { key: 'missing', label: 'لم تُدخل', value: missing, tone: missing > 0 ? 'bg-urgent-soft text-urgent-strong' : 'bg-muted text-slate-700' },
    { key: 'published', label: 'قيد الدفع', value: current.published, tone: 'bg-warning-soft text-warning-strong' },
    { key: 'paid', label: 'تم الدفع', value: current.paid, tone: 'bg-success-soft text-success-strong' },
  ] as const;
  const lastWeekStart = addDays(payroll.current_week, -7);
  return (
    <Card className="p-6">
      <SectionHeading
        title="المرتبات"
        description={`${weekLabel(payroll.current_week)} · ${isolateLtr(weekDatesLabel(payroll.current_week))}`}
        action={
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/payroll">
              فتح <ArrowLeft size={14} />
            </Link>
          </Button>
        }
      />
      {couriers === 0 ? (
        <EmptyState compact title="لا مناديب مفعّلين بعد" description="تبدأ المرتبات بعد تفعيل أول مندوب وتعيينه على فرع." />
      ) : (
        <>
          <motion.div variants={staggerContainer(0.06)} initial="hidden" animate="show" className="grid grid-cols-3 gap-2 mb-4">
            {tiles.map((tile) => (
              <motion.div key={tile.key} variants={fadeUp} className={cn('rounded-sm p-3 text-center', tile.tone)}>
                <AnimatedNumber value={tile.value} className="block text-h3" />
                <span className="text-caption font-medium">{tile.label}</span>
              </motion.div>
            ))}
          </motion.div>
          <div className="flex items-center justify-between gap-3 text-small">
            <span className="text-muted-foreground">صافي هذا الأسبوع حتى الآن</span>
            <span className="font-bold tabular-nums">{formatPiasters(current.net_piasters)}</span>
          </div>
          {lastWeek && (
            <Link href={`/dashboard/payroll?week=${lastWeekStart}`} className="mt-3 flex items-center justify-between gap-3 rounded-sm border bg-subtle px-3 py-2.5 text-small hover:bg-accent transition-colors duration-150">
              <span className="min-w-0">
                <span className="block font-semibold">الأسبوع السابق</span>
                <span className="block text-caption font-normal text-muted-foreground">
                  {lastWeek.drafts > 0 ? `${lastWeek.drafts} مسودة لم تُنشر · ` : ''}
                  {lastWeek.published > 0 ? `${lastWeek.published} قيد الدفع · ` : ''}
                  {lastWeek.paid} مدفوعة
                </span>
              </span>
              <span className="font-bold tabular-nums whitespace-nowrap">{formatPiasters(lastWeek.net_piasters)}</span>
            </Link>
          )}
        </>
      )}
    </Card>
  );
}

// ============================================================
// Document alerts — expired / expiring licenses and missing files
// ============================================================
function DocumentAlerts({ applicants }: { applicants: DashboardApplicant[] }) {
  const today = useMemo(() => cairoToday(), []);
  const rows = applicants
    .filter((a) => a.status !== 'rejected')
    .map((a) => ({ applicant: a, summary: summarizeDocuments(a.vehicle_type, a.documents, today) }));
  const expired = rows.filter((row) => row.summary.expired > 0).length;
  const expiring = rows.filter((row) => row.summary.expiring > 0).length;
  const missing = rows.filter((row) => row.summary.missing > 0).length;

  // Licenses to act on, soonest (or longest expired) first; working couriers before applicants.
  const urgent = rows
    .flatMap(({ applicant }) => {
      const expiresOn = applicant.documents.driving_license?.expires_on;
      if (!expiresOn) return [];
      const daysLeft = daysBetweenIso(today, expiresOn);
      return daysLeft <= 30 ? [{ applicant, daysLeft }] : [];
    })
    .sort((a, b) => Number(b.applicant.status === 'activated') - Number(a.applicant.status === 'activated') || a.daysLeft - b.daysLeft)
    .slice(0, 4);

  const tiles = [
    { key: 'expired', label: 'مستندات منتهية', value: expired, tone: 'bg-danger-soft text-danger-strong' },
    { key: 'expiring', label: 'تنتهي خلال 30 يومًا', value: expiring, tone: 'bg-warning-soft text-warning-strong' },
    { key: 'missing', label: 'ملفات ناقصة', value: missing, tone: 'bg-urgent-soft text-urgent-strong' },
  ] as const;

  return (
    <Card className="p-6">
      <SectionHeading title="تنبيهات المستندات" description="رخص منتهية أو قاربت على الانتهاء، وملفات ينقصها مستند" />
      <motion.div variants={staggerContainer(0.06)} initial="hidden" animate="show" className="grid grid-cols-3 gap-2 mb-4">
        {tiles.map((tile) => (
          <motion.div key={tile.key} variants={fadeUp}>
            <Link
              href={`/dashboard/pipeline?docs=${tile.key}`}
              className={cn('block h-full rounded-sm p-3 transition-transform duration-150 ease-out hover:-translate-y-0.5', tile.tone)}
            >
              <AnimatedNumber value={tile.value} className="block text-numeric" />
              <span className="block text-caption mt-1">{tile.label}</span>
            </Link>
          </motion.div>
        ))}
      </motion.div>

      {urgent.length === 0 ? (
        <div className="flex items-center gap-2 rounded-sm border border-dashed border-border-strong p-4 text-caption font-normal text-muted-foreground">
          <BadgeCheck size={16} className="text-teal-strong shrink-0" aria-hidden />
          لا توجد رخص منتهية أو تنتهي خلال 30 يومًا.
        </div>
      ) : (
        <motion.ul variants={staggerContainer(0.05)} initial="hidden" animate="show" className="-mx-2">
          {urgent.map(({ applicant, daysLeft }) => (
            <motion.li key={applicant.id} variants={fadeUp}>
              <Link
                href={`/dashboard/pipeline?open=${encodeURIComponent(applicant.id)}`}
                className="flex items-center gap-3 px-2 py-2 rounded-sm hover:bg-accent transition-colors duration-150"
              >
                <span
                  className={cn(
                    'size-8 rounded-sm flex items-center justify-center shrink-0',
                    daysLeft < 0 ? 'bg-danger-soft text-danger-strong' : 'bg-warning-soft text-warning-strong'
                  )}
                  aria-hidden
                >
                  <ShieldAlert size={16} />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-small font-semibold truncate">{applicant.full_name}</p>
                  <p className="text-caption font-normal text-muted-foreground truncate">
                    {daysLeft < 0
                      ? `الرخصة انتهت منذ ${formatDays(Math.abs(daysLeft))}`
                      : daysLeft === 0
                        ? 'الرخصة تنتهي اليوم'
                        : `الرخصة تنتهي خلال ${formatDays(daysLeft)}`}
                  </p>
                </div>
                <ApplicantStatusBadge status={applicant.status} size="sm" />
              </Link>
            </motion.li>
          ))}
        </motion.ul>
      )}
    </Card>
  );
}

// ============================================================
// Funnel — stage distribution with animated bars
// ============================================================
function PipelineFunnel({ applicants }: { applicants: DashboardApplicant[] }) {
  const total = applicants.length || 1;
  const stages = PIPELINE_ORDER.map((status) => ({
    status,
    count: applicants.filter((a) => a.status === status).length,
  }));
  const conversion = Math.round((stages.find((s) => s.status === 'activated')!.count / total) * 100);

  return (
    <Card className="p-6">
      <SectionHeading
        title="خط التوظيف"
        description="توزيع المتقدمين على المراحل الآن"
        action={
          <Chip tone="brand" className="h-7 px-3 shrink-0">
            نسبة التفعيل <AnimatedNumber value={conversion} format={(n) => `${Math.round(n)}%`} />
          </Chip>
        }
      />
      <motion.ul variants={staggerContainer(0.06)} initial="hidden" animate="show" className="space-y-2">
        {stages.map(({ status, count }, i) => {
          const meta = STATUS_META[status];
          const pct = (count / total) * 100;
          return (
            <motion.li key={status} variants={fadeUp}>
              <Link
                href={`/dashboard/pipeline?status=${status}`}
                className="group block rounded-sm -mx-2 px-2 py-2 hover:bg-accent transition-colors duration-150"
              >
                <div className="flex items-center justify-between gap-3 mb-2 text-small">
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <span className={cn('size-2 rounded-full', meta.dot)} />
                    {meta.label}
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    <span className="font-bold text-foreground">{count}</span> · {Math.round(pct)}%
                  </span>
                </div>
                <ProgressBar value={pct} color={meta.hex} delay={0.1 + i * 0.06} />
              </Link>
            </motion.li>
          );
        })}
      </motion.ul>
    </Card>
  );
}

// ============================================================
// Recent applicants
// ============================================================
function RecentApplicants({ recent, zones }: { recent: DashboardApplicant[]; zones: ServiceZone[] }) {
  return (
    <Card className="p-6">
      <SectionHeading
        title="آخر المتقدمين"
        action={
          <Link
            href="/dashboard/pipeline"
            className="inline-flex min-h-9 items-center gap-1 rounded-sm text-caption text-primary-strong hover:underline shrink-0"
          >
            عرض الكل <ArrowLeft size={14} />
          </Link>
        }
      />
      {recent.length === 0 ? (
        <EmptyState compact title="لا يوجد متقدمون بعد" description="شارك رابط صفحة التقديم لتبدأ الطلبات بالوصول." />
      ) : (
        <motion.ul variants={staggerContainer(0.05)} initial="hidden" animate="show" className="-mx-2">
          {recent.map((a) => {
            const zone = zones.find((z) => z.id === a.zone_id);
            return (
              <motion.li key={a.id} variants={fadeUp}>
                <Link
                  href={`/dashboard/pipeline?open=${encodeURIComponent(a.id)}`}
                  className="flex items-center gap-3 px-2 py-2 rounded-sm hover:bg-accent transition-colors duration-150"
                >
                  <Avatar name={a.full_name} size="md" />
                  <div className="flex-1 min-w-0">
                    <p className="text-small font-semibold truncate">{a.full_name}</p>
                    <p className="text-caption font-normal text-muted-foreground truncate">
                      <bdi>{a.application_code}</bdi> · {zone?.zone_name ?? 'بدون منطقة'} · {timeAgo(a.created_at)}
                    </p>
                  </div>
                  <ApplicantStatusBadge status={a.status} size="sm" />
                </Link>
              </motion.li>
            );
          })}
        </motion.ul>
      )}
    </Card>
  );
}

// ============================================================
// Supervisors workload
// ============================================================
function SupervisorsLoad({ supervisors, applicants }: { supervisors: TeamSupervisor[]; applicants: DashboardApplicant[] }) {
  const rows = supervisors
    .map((s) => {
      const mine = applicants.filter((a) => a.assigned_supervisor_id === s.id);
      return {
        s,
        total: mine.length,
        active: mine.filter((a) => !['activated', 'rejected'].includes(a.status)).length,
      };
    })
    .sort((a, b) => b.active - a.active);
  const max = Math.max(1, ...rows.map((r) => r.active));
  const unassigned = applicants.filter((a) => !a.assigned_supervisor_id && !['rejected'].includes(a.status)).length;

  return (
    <Card className="p-6">
      <SectionHeading
        title="حمل المشرفين"
        description="عدد المتقدمين النشطين مع كل مشرف"
        action={
          unassigned > 0 ? (
            <Chip tone="outline" className="h-7 px-3 shrink-0">
              <UserCheck size={14} /> {unassigned} بدون مشرف
            </Chip>
          ) : undefined
        }
      />
      {rows.length === 0 ? (
        <EmptyState compact title="لم تضف مشرفين بعد" action={<Button size="sm" variant="outline" asChild><Link href="/dashboard/settings?tab=team">إضافة مشرف</Link></Button>} />
      ) : (
        <motion.ul variants={staggerContainer(0.05)} initial="hidden" animate="show" className="space-y-3">
          {rows.map(({ s, total, active }, i) => (
            <motion.li key={s.id} variants={fadeUp} className="flex items-center gap-3">
              <Avatar name={s.name} size="md" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-3 text-small mb-1">
                  <p className="font-semibold truncate">{s.name}</p>
                  <p className="text-caption font-normal text-muted-foreground tabular-nums whitespace-nowrap">
                    <span className="font-bold text-foreground">{active}</span> نشط · {total} إجمالي
                  </p>
                </div>
                <ProgressBar value={(active / max) * 100} className="bg-navy" delay={0.1 + i * 0.05} />
              </div>
            </motion.li>
          ))}
        </motion.ul>
      )}
    </Card>
  );
}

// ============================================================
// Zones coverage
// ============================================================
function ZonesCard({ zones, applicants }: { zones: ServiceZone[]; applicants: DashboardApplicant[] }) {
  return (
    <Card className="p-6">
      <SectionHeading title="مناطق الخدمة" description="عدد المتقدمين لكل منطقة" />
      {zones.length === 0 ? (
        <EmptyState compact title="لا توجد مناطق" />
      ) : (
        <div className="flex flex-wrap gap-2">
          {zones.map((z) => {
            const count = applicants.filter((a) => a.zone_id === z.id).length;
            return (
              <Link
                key={z.id}
                href={`/dashboard/pipeline?zone=${z.id}`}
                className="inline-flex h-10 items-center gap-2 rounded-sm border bg-subtle px-3 text-small hover:border-border-strong hover:bg-card transition-colors duration-150"
              >
                <span className="font-medium">{z.zone_name}</span>
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-xs bg-muted px-1 text-caption tabular-nums">{count}</span>
              </Link>
            );
          })}
        </div>
      )}
    </Card>
  );
}

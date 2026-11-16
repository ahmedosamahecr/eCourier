import Link from 'next/link';
import { BadgeCheck, Ban, Building2, ChevronLeft, Clock, Hourglass, Inbox, Plus, TrendingUp, Truck, type LucideIcon } from 'lucide-react';
import type { SubscriptionStatus } from '@/types';
import { getAllApplicants, getAllPayments, getAllSupervisors, getAuditEvents } from '@/lib/repository';
import { requireAdminPage } from '@/lib/platform/session';
import { PLATFORM_ROLE_META } from '@/lib/platform/permissions';
import { PLATFORM_AUDIT_ACTIONS } from '@/lib/platform/audit';
import { loadTenantRows } from '@/lib/platform/data';
import { attentionQueue } from '@/lib/platform/queries';
import { countNewLeads } from '@/lib/site/store';
import { cn } from '@/lib/utils';
import { DEFAULT_TENANT_THEME_COLOR } from '@/lib/constants';
import { Card, SectionHeading } from '@/components/ui/Card';
import { KpiCard, KpiGrid } from '@/components/ui/KpiCard';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Primitives';
import { AdminForbidden } from '@/components/admin/AdminForbidden';
import { AttentionQueue, type AttentionRow } from '@/components/admin/AttentionQueue';
import { AuditList } from '@/components/admin/AuditList';
import { MoneyKpiCard } from '@/components/admin/kit';

export const metadata = { title: 'نظرة عامة | إدارة المنصة' };
export const dynamic = 'force-dynamic';

/** Sign-ins are routine; the feed shows what changed. */
const FEED_ACTIONS = PLATFORM_AUDIT_ACTIONS.filter((action) => action !== 'operator.signed_in');

const STATUS_TILES: { status: SubscriptionStatus; label: string; hint: string; icon: LucideIcon; tone: string }[] = [
  { status: 'trial', label: 'تجريبي', hint: 'في الفترة التجريبية', icon: Hourglass, tone: 'bg-info-soft text-info-strong' },
  { status: 'active', label: 'نشط', hint: 'اشتراك مدفوع ساري', icon: BadgeCheck, tone: 'bg-success-soft text-success-strong' },
  { status: 'expired', label: 'منتهٍ', hint: 'انتهت التجربة أو الاشتراك', icon: Clock, tone: 'bg-warning-soft text-warning-strong' },
  { status: 'suspended', label: 'موقوف', hint: 'أوقفته المنصة', icon: Ban, tone: 'bg-danger-soft text-danger-strong' },
];

/**
 * Command center (screens.md §2): platform totals, tenants by effective status, what needs an
 * operator today, and the latest audited actions.
 */
export default async function AdminOverviewPage() {
  const session = await requireAdminPage('/admin');
  if (!session.permissions.has('platform.view')) return <AdminForbidden />;
  const now = Date.now();
  const [rows, payments, staff, applicants, events, newLeads] = await Promise.all([
    loadTenantRows(now),
    getAllPayments(),
    getAllSupervisors(),
    getAllApplicants(),
    getAuditEvents({ actions: FEED_ACTIONS, limit: 15 }),
    countNewLeads(),
  ]);

  const counts: Record<SubscriptionStatus, number> = { trial: 0, active: 0, expired: 0, suspended: 0 };
  for (const row of rows) counts[row.status] += 1;
  const mrr = rows.reduce((sum, row) => sum + row.mrr_piasters, 0);
  const couriers = rows.reduce((sum, row) => sum + row.active_couriers, 0);
  const applicants30d = rows.reduce((sum, row) => sum + row.applicants_30d, 0);
  const trialsEnding = rows.filter((row) => row.stored_status === 'trial' && !row.stale && row.days_left !== null && row.days_left <= 7).length;
  const names = Object.fromEntries(rows.map((row) => [row.id, row.company_name]));
  const byId = new Map(rows.map((row) => [row.id, row]));
  // Only list fields cross to the browser (no staff or payment records).
  const queue: AttentionRow[] = attentionQueue(rows, payments, staff, now).map((item) => {
    const row = byId.get(item.vendor_id);
    return {
      vendor_id: item.vendor_id,
      company_name: item.company_name,
      logo_url: row?.logo_url ?? null,
      theme_color: row?.theme_color ?? DEFAULT_TENANT_THEME_COLOR,
      reason: item.reason,
      days_left: item.days_left,
      status: row?.status ?? item.stored_status,
      plan_name: row?.plan_name ?? null,
    };
  });

  const canCreate = session.permissions.has('tenants.manage') && session.permissions.has('billing.manage');
  const readOnly = !session.permissions.has('tenants.manage');

  return (
    <>
      <PageHeader
        title="نظرة عامة"
        description="حالة المنصة الآن: الشركات، والإيراد، وما يحتاج تدخلك اليوم."
        actions={
          canCreate ? (
            <Button asChild>
              <Link href="/admin/tenants/new">
                <Plus size={16} aria-hidden /> شركة جديدة
              </Link>
            </Button>
          ) : readOnly ? (
            <span className="inline-flex h-8 items-center rounded-full bg-muted px-3 text-caption font-semibold">{PLATFORM_ROLE_META[session.admin.role].label} · للعرض فقط</span>
          ) : null
        }
      />

      {newLeads > 0 && (
        <Link
          href="/admin/website/leads"
          className="mb-5 flex items-center gap-3 rounded-md border border-brand/30 bg-brand-soft p-4 text-start shadow-xs transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-sm bg-brand text-brand-foreground">
            <Inbox size={20} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block text-body font-bold text-brand-strong">
              {newLeads === 1 ? 'طلب تواصل جديد ينتظر مراجعتك' : `${newLeads.toLocaleString('en-US')} طلبات تواصل جديدة تنتظر مراجعتك`}
            </span>
            <span className="block text-caption text-muted-foreground">وصلت من نموذج «اطلب عرضًا» على الموقع. افتحها وسجّل حالة التواصل.</span>
          </span>
          <ChevronLeft size={18} aria-hidden className="ms-auto shrink-0 text-brand-strong" />
        </Link>
      )}

      <KpiGrid className="mb-5">
        <KpiCard label="شركات نشطة" value={counts.active} icon={<Building2 size={18} />} tone="success" hint={`من ${rows.length} شركة مسجّلة`} />
        <MoneyKpiCard label="الإيراد الشهري المتكرر" value={mrr} icon={<TrendingUp size={18} />} tone="brand" hint="الاشتراكات النشطة فقط" />
        <KpiCard label="في الفترة التجريبية" value={counts.trial} icon={<Hourglass size={18} />} tone="info" hint={`${trialsEnding} تنتهي خلال 7 أيام`} />
        <KpiCard label="مناديب مفعّلون" value={couriers} icon={<Truck size={18} />} tone="navy" hint={`${applicants.length} متقدم إجمالًا · ${applicants30d} آخر 30 يومًا`} />
      </KpiGrid>

      <nav aria-label="الشركات حسب الحالة" className="grid grid-cols-2 xl:grid-cols-4 gap-3 mb-6">
        {STATUS_TILES.map((tile) => {
          const Icon = tile.icon;
          return (
            <Link
              key={tile.status}
              href={`/admin/tenants?status=${tile.status}`}
              className="group flex items-center gap-3 rounded-md border bg-card p-4 shadow-xs transition-shadow duration-150 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className={cn('size-10 shrink-0 rounded-sm flex items-center justify-center', tile.tone)}>
                <Icon size={18} aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-h3 tabular-nums">{counts[tile.status]}</span>
                <span className="block truncate text-caption text-muted-foreground">
                  {tile.label} · {tile.hint}
                </span>
              </span>
              <ChevronLeft size={16} aria-hidden className="ms-auto shrink-0 text-muted-foreground group-hover:text-foreground" />
            </Link>
          );
        })}
      </nav>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
        <Card className="xl:col-span-3 overflow-hidden">
          <div className="p-5 pb-3">
            <SectionHeading title="تحتاج انتباهك" description="تجارب واشتراكات تنتهي خلال 7 أيام، ومدفوعات فاشلة، وشركات بلا مالك نشط." className="mb-0" />
          </div>
          <AttentionQueue rows={queue} />
        </Card>
        <Card className="xl:col-span-2 overflow-hidden">
          <div className="p-5 pb-3">
            <SectionHeading
              title="آخر النشاط"
              description="آخر 15 إجراء على المنصة."
              className="mb-0"
              action={
                <Button asChild size="sm" variant="ghost">
                  <Link href="/admin/activity">السجل كاملًا</Link>
                </Button>
              }
            />
          </div>
          <AuditList events={events} companyNames={names} />
        </Card>
      </div>
    </>
  );
}

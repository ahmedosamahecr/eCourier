import Link from 'next/link';
import { CalendarClock, CircleAlert, TrendingUp, Wallet } from 'lucide-react';
import { getAllPayments, getVendors } from '@/lib/repository';
import { requireAdminPage } from '@/lib/platform/session';
import { loadTenantRows } from '@/lib/platform/data';
import { PAGE_SIZE, queryPayments, readPaymentQuery } from '@/lib/platform/queries';
import { PLATFORM_PAYMENT_METHODS } from '@/lib/platform/rules';
import { PAYMENT_METHOD_LABELS } from '@/lib/constants';
import { formatPiasters } from '@/lib/money';
import { cn, formatDate } from '@/lib/utils';
import { Card, SectionHeading } from '@/components/ui/Card';
import { KpiCard, KpiGrid } from '@/components/ui/KpiCard';
import { EmptyState, PageHeader } from '@/components/ui/Primitives';
import { AdminForbidden } from '@/components/admin/AdminForbidden';
import { ListFilters } from '@/components/admin/ListFilters';
import { PagerClient } from '@/components/admin/PagerClient';
import { PaymentStatusPill } from '@/components/admin/tenant/TenantBilling';
import { DaysLeft, MoneyKpiCard } from '@/components/admin/kit';
import { TD, TH, THEAD_ROW, TR } from '@/components/admin/table-styles';

export const metadata = { title: 'الفوترة | إدارة المنصة' };
export const dynamic = 'force-dynamic';

const DAY = 24 * 60 * 60 * 1000;

/** Aggregate billing (screens.md §7): totals, upcoming renewals and trial ends, and every payment. */
export default async function BillingPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const session = await requireAdminPage('/admin/billing');
  if (!session.permissions.has('platform.view')) return <AdminForbidden />;
  const now = Date.now();
  const query = readPaymentQuery(searchParams);
  const [payments, vendors, rows] = await Promise.all([getAllPayments(), getVendors(), loadTenantRows(now)]);
  const names = Object.fromEntries(vendors.map((v) => [v.id, v.company_name]));
  const result = queryPayments(payments, query);

  const monthStart = new Date(now);
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const collected = payments.filter((p) => p.status === 'completed' && Date.parse(p.paid_at) >= monthStart.getTime()).reduce((s, p) => s + p.amount_piasters, 0);
  const failures = payments.filter((p) => p.status === 'failed' && now - Date.parse(p.paid_at) <= 30 * DAY).length;
  const mrr = rows.reduce((s, r) => s + r.mrr_piasters, 0);
  const renewals = rows.filter((r) => r.stored_status === 'active' && r.days_left !== null && r.days_left >= 0 && r.days_left <= 14).sort((a, b) => (a.days_left ?? 0) - (b.days_left ?? 0));
  const trials = rows.filter((r) => r.stored_status === 'trial' && r.days_left !== null && r.days_left <= 7).sort((a, b) => (a.days_left ?? 0) - (b.days_left ?? 0));

  const upcoming = (title: string, list: typeof rows) => (
    <Card className="overflow-hidden">
      <div className="p-5 pb-3"><SectionHeading title={title} description={`${list.length} شركة`} className="mb-0" /></div>
      {list.length === 0 ? <EmptyState compact className="m-4" title="لا شيء الآن" /> : (
        <ul className="divide-y">
          {list.map((r) => (
            <li key={r.id} className="px-5 py-3 flex items-center justify-between gap-3">
              <Link href={`/admin/tenants/${r.id}#billing`} className="font-semibold hover:underline">{r.company_name}</Link>
              <span className="text-caption">{r.ends_at ? formatDate(r.ends_at) : '—'} · <DaysLeft days={r.days_left} /></span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );

  return (
    <>
      <PageHeader title="الفوترة" description="المدفوعات اليدوية عبر كل الشركات. تسجيل الدفعات وتعديل الفترات يتم من ملف كل شركة." />
      <KpiGrid className="mb-6">
        <MoneyKpiCard label="المحصّل هذا الشهر" value={collected} icon={<Wallet size={18} />} tone="success" />
        <MoneyKpiCard label="الإيراد الشهري المتكرر" value={mrr} icon={<TrendingUp size={18} />} tone="brand" hint="الاشتراكات النشطة فقط" />
        <KpiCard label="إخفاقات (30 يومًا)" value={failures} icon={<CircleAlert size={18} />} tone="urgent" />
        <KpiCard label="تجديدات خلال 14 يومًا" value={renewals.length} icon={<CalendarClock size={18} />} tone="warning" />
      </KpiGrid>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 mb-6">
        {upcoming('تجديدات قريبة', renewals)}
        {upcoming('تجارب تنتهي خلال 7 أيام', trials)}
      </div>
      <Card className="overflow-hidden">
        <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-b">
          <SectionHeading title="كل المدفوعات" description={`${result.total} معاملة`} className="mb-0" />
          <ListFilters
            values={{ status: query.status, method: query.method, tenant: query.tenant, from: query.from, to: query.to }}
            filters={[
              { key: 'status', label: 'الحالة', options: [{ value: 'completed', label: 'مكتمل' }, { value: 'failed', label: 'فشل' }, { value: 'pending', label: 'معلّق' }] },
              { key: 'method', label: 'الطريقة', options: PLATFORM_PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABELS[m] ?? m })) },
              { key: 'tenant', label: 'الشركة', options: vendors.map((v) => ({ value: v.id, label: v.company_name })) },
              { key: 'from', label: 'من تاريخ', date: true },
              { key: 'to', label: 'إلى تاريخ', date: true },
            ]}
          />
        </div>
        {result.rows.length === 0 ? <EmptyState compact className="m-6" title="لا توجد مدفوعات مطابقة" /> : (
          <div className="relative overflow-x-auto">
            <table className="w-full text-small min-w-[760px]">
              <thead><tr className={THEAD_ROW}><th className={TH}>التاريخ</th><th className={TH}>الشركة</th><th className={TH}>المبلغ</th><th className={TH}>الطريقة</th><th className={TH}>الحالة</th><th className={TH}>المصدر</th><th className={TH}>مرجع / ملاحظة</th></tr></thead>
              <tbody>
                {result.rows.map((p) => (
                  <tr key={p.id} className={TR}>
                    <td className={cn(TD, 'tabular-nums')}>{formatDate(p.paid_at)}</td>
                    <td className={TD}><Link href={`/admin/tenants/${p.vendor_id}#billing`} className="font-semibold hover:underline">{names[p.vendor_id] ?? p.vendor_id}</Link></td>
                    <td className={cn(TD, 'tabular-nums font-semibold')}>{formatPiasters(p.amount_piasters)}</td>
                    <td className={TD}>{PAYMENT_METHOD_LABELS[p.payment_method] ?? p.payment_method}</td>
                    <td className={TD}><PaymentStatusPill status={p.status} /></td>
                    <td className={cn(TD, 'text-caption')}>{p.source === 'manual' ? 'يدوي' : 'بوابة'}</td>
                    <td className={cn(TD, 'text-caption text-muted-foreground')}>{[p.reference, p.note].filter(Boolean).join(' · ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PagerClient page={result.page} pages={result.pages} total={result.total} pageSize={PAGE_SIZE} />
      </Card>
    </>
  );
}

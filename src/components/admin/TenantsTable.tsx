'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Ban, CalendarPlus, CalendarX2, Plus, RotateCcw, X } from 'lucide-react';
import type { TenantRow, StatusFilter, TenantQuery } from '@/lib/platform/queries';
import { cn, formatDate } from '@/lib/utils';
import { formatPiasters } from '@/lib/money';
import { adminFetch } from '@/lib/platform/client';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Input';
import { SubscriptionBadge } from '@/components/ui/Badge';
import { EmptyState, SegmentedControl } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/Toast';
import { ReasonDialog } from './ReasonDialog';
import { DaysLeft, Pagination, SearchBox, SortHeader, TD, TH, THEAD_ROW, TR, TenantLogo, useQueryParams } from './kit';

type BulkAction = 'extend_trial' | 'suspend' | 'reactivate' | 'mark_expired';

const BULK_META: Record<BulkAction, { label: string; icon: typeof Ban; tone: 'primary' | 'destructive' }> = {
  extend_trial: { label: 'تمديد التجربة', icon: CalendarPlus, tone: 'primary' },
  suspend: { label: 'إيقاف', icon: Ban, tone: 'destructive' },
  reactivate: { label: 'إعادة تفعيل', icon: RotateCcw, tone: 'primary' },
  mark_expired: { label: 'تحويل إلى منتهٍ', icon: CalendarX2, tone: 'primary' },
};

/**
 * The tenants list (screens.md §3): search, status and plan filters, sorting, paging (all in the
 * URL), row selection with confirmed bulk actions, and a click on a row opens the tenant.
 */
export function TenantsTable({
  rows,
  counts,
  plans,
  query,
  total,
  pages,
  pageSize,
  canManage,
  canBill,
}: {
  rows: TenantRow[];
  counts: Record<StatusFilter, number>;
  plans: { id: string; name: string }[];
  query: TenantQuery;
  total: number;
  pages: number;
  pageSize: number;
  canManage: boolean;
  canBill: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const { set } = useQueryParams();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<BulkAction | null>(null);
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);

  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const actions = (['extend_trial', 'suspend', 'reactivate', 'mark_expired'] as const).filter((a) => (a === 'extend_trial' ? canBill : canManage));

  async function runBulk(reason: string) {
    if (!pending) return;
    setBusy(true);
    const result = await adminFetch<{ done: string[]; skipped: { id: string; name: string; error: string }[] }>('/api/admin/tenants/bulk', {
      method: 'POST',
      body: { action: pending, vendor_ids: [...selected], reason, days },
    });
    setBusy(false);
    setPending(null);
    if (!result.ok) {
      if (result.error) toast.error(result.error);
      return;
    }
    const { done, skipped } = result.data;
    if (skipped.length === 0) toast.success(`تم ${BULK_META[pending].label} لـ ${done.length} شركة`);
    else toast.info(`تم لـ ${done.length} وتُخطّيت ${skipped.length}`, skipped.slice(0, 3).map((s) => `${s.name}: ${s.error}`).join(' · '));
    setSelected(new Set());
    router.refresh();
  }

  return (
    <Card className="overflow-hidden">
      {/* Wrap rather than squeeze: the status filter needs its full width to stay readable. */}
      <div className="p-4 flex flex-col gap-3 xl:flex-row xl:flex-wrap xl:items-center border-b">
        <SearchBox placeholder="ابحث باسم الشركة أو الرابط أو البريد" className="xl:w-80" />
        <SegmentedControl<StatusFilter>
          size="sm"
          ariaLabel="تصفية بحالة الاشتراك"
          value={query.status}
          onChange={(value) => set({ status: value })}
          className="overflow-x-auto"
          options={[
            { value: 'all', label: 'الكل', count: counts.all },
            { value: 'trial', label: 'تجريبي', count: counts.trial },
            { value: 'active', label: 'نشط', count: counts.active },
            { value: 'expired', label: 'منتهٍ', count: counts.expired },
            { value: 'suspended', label: 'موقوف', count: counts.suspended },
          ]}
        />
        <Select aria-label="تصفية بالباقة" value={query.plan} onChange={(e) => set({ plan: e.target.value })} wrapperClassName="xl:w-44">
          <option value="all">كل الباقات</option>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        {canManage && canBill && (
          <Button asChild className="xl:ms-auto">
            <Link href="/admin/tenants/new">
              <Plus size={16} /> شركة جديدة
            </Link>
          </Button>
        )}
      </div>

      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b bg-primary-soft" role="region" aria-label="إجراءات جماعية">
          <span className="text-small font-semibold">تم تحديد {selected.size}</span>
          {actions.map((action) => {
            const Icon = BULK_META[action].icon;
            return (
              <Button key={action} size="sm" variant="outline" onClick={() => setPending(action)}>
                <Icon size={14} /> {BULK_META[action].label}
              </Button>
            );
          })}
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())} className="ms-auto">
            <X size={14} /> إلغاء التحديد
          </Button>
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyState pattern="parcel" compact className="m-6" title="لا توجد شركات مطابقة" description="غيّر البحث أو التصفية." />
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full text-small min-w-[1040px]">
            <thead>
              <tr className={THEAD_ROW}>
                <th className={cn(TH, 'w-10')}>
                  <input
                    type="checkbox"
                    aria-label="تحديد كل الصفحة"
                    className="size-4 accent-primary"
                    checked={allOnPage}
                    onChange={() => setSelected(allOnPage ? new Set() : new Set(rows.map((r) => r.id)))}
                  />
                </th>
                <SortHeader label="الشركة" sortKey="name" current={query.sort} dir={query.dir} />
                <th className={TH}>الحالة</th>
                <th className={TH}>الباقة</th>
                <SortHeader label="نهاية التجربة / التجديد" sortKey="trial_end" current={query.sort} dir={query.dir} />
                <SortHeader label="القيمة الشهرية" sortKey="mrr" current={query.sort} dir={query.dir} />
                <th className={TH}>مناديب مفعّلون</th>
                <SortHeader label="التسجيل" sortKey="signup" current={query.sort} dir={query.dir} />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={cn(TR, 'cursor-pointer', selected.has(r.id) && 'bg-primary-soft/40')} onClick={() => router.push(`/admin/tenants/${r.id}`)}>
                  <td className={TD} onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" aria-label={`تحديد ${r.company_name}`} className="size-4 accent-primary" checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
                  </td>
                  <td className={TD}>
                    <div className="flex items-center gap-3 min-w-0">
                      <TenantLogo name={r.company_name} logoUrl={r.logo_url} color={r.theme_color} size="sm" />
                      {/* A table cell grows to fit nowrap text; the max width lets truncate take effect. */}
                      <div className="min-w-0 max-w-[18rem]">
                        <Link href={`/admin/tenants/${r.id}`} onClick={(e) => e.stopPropagation()} className="font-bold hover:underline truncate block">
                          {r.company_name}
                        </Link>
                        <p className="text-caption text-muted-foreground truncate">
                          <bdi dir="ltr">/v/{r.slug}</bdi> · <bdi dir="ltr">{r.email}</bdi>
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className={TD}>
                    <SubscriptionBadge status={r.status} />
                    {r.stale && <span className="block mt-1 text-caption text-warning-strong">لم تُحدَّث الحالة</span>}
                  </td>
                  <td className={TD}>
                    {r.plan_name ?? '—'}
                    {r.interval && <span className="ms-1 text-caption text-muted-foreground">({r.interval === 'monthly' ? 'شهري' : 'سنوي'})</span>}
                  </td>
                  <td className={TD}>
                    {r.ends_at ? (
                      <>
                        <span className="block tabular-nums">{formatDate(r.ends_at)}</span>
                        <DaysLeft days={r.days_left} />
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={cn(TD, 'tabular-nums')}>{r.mrr_piasters ? formatPiasters(r.mrr_piasters) : '—'}</td>
                  <td className={cn(TD, 'tabular-nums font-semibold')}>{r.active_couriers}</td>
                  <td className={cn(TD, 'text-caption text-muted-foreground tabular-nums')}>{formatDate(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={query.page} pages={pages} total={total} pageSize={pageSize} />

      <ReasonDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        onConfirm={runBulk}
        loading={busy}
        tone={pending ? BULK_META[pending].tone : 'primary'}
        title={pending ? `${BULK_META[pending].label} لـ ${selected.size} شركة؟` : ''}
        description="يُنفَّذ لكل شركة على حدة ويُسجَّل في سجل المنصة. الشركات التي لا يسري عليها الإجراء تُتخطّى مع ذكر السبب."
        confirmLabel={pending ? BULK_META[pending].label : undefined}
      >
        {pending === 'extend_trial' && (
          <Select aria-label="عدد أيام التمديد" value={String(days)} onChange={(e) => setDays(Number(e.target.value))}>
            {[7, 14, 30].map((d) => (
              <option key={d} value={d}>
                +{d} يومًا
              </option>
            ))}
          </Select>
        )}
      </ReasonDialog>
    </Card>
  );
}

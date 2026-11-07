'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, ArrowUpDown, CircleCheck } from 'lucide-react';
import type { SubscriptionStatus } from '@/types';
import type { AttentionReason } from '@/lib/platform/queries';
import { cn } from '@/lib/utils';
import { SubscriptionBadge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/Primitives';
import { DaysLeft, TenantLogo } from './kit';
import { TD, TH, THEAD_ROW, TR } from './table-styles';

export interface AttentionRow {
  vendor_id: string;
  company_name: string;
  logo_url: string | null;
  theme_color: string;
  reason: AttentionReason;
  days_left: number | null;
  /** Effective status. */
  status: SubscriptionStatus;
  plan_name: string | null;
}

const REASON_META: Record<AttentionReason, { label: string; next: string; section: string; tone: string }> = {
  stale: { label: 'انتهت الفترة ولم تُحدَّث الحالة', next: 'جدّد الفترة أو علّمها منتهية', section: 'profile', tone: 'bg-danger-soft text-danger-strong' },
  no_active_owner: { label: 'لا يوجد مالك نشط', next: 'أعد تفعيل حساب المالك', section: 'staff', tone: 'bg-danger-soft text-danger-strong' },
  payment_failed: { label: 'فشل آخر دفع', next: 'تواصل مع الشركة وسجّل الدفعة', section: 'billing', tone: 'bg-urgent-soft text-urgent-strong' },
  trial_ending: { label: 'التجربة تنتهي قريبًا', next: 'حوّلها لاشتراك مدفوع أو مدّد التجربة', section: 'billing', tone: 'bg-warning-soft text-warning-strong' },
  period_ending: { label: 'الاشتراك يقترب من التجديد', next: 'ذكّر الشركة بالتجديد', section: 'billing', tone: 'bg-info-soft text-info-strong' },
};

type SortKey = 'priority' | 'days' | 'name';

/**
 * Overview attention queue (screens.md §2): tenants that need an operator today, in priority order
 * by default (attentionQueue in queries.ts), sortable by days left or name. A row opens the tenant
 * at the section to act on.
 */
export function AttentionQueue({ rows }: { rows: AttentionRow[] }) {
  const router = useRouter();
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'priority', dir: 'asc' });

  const sorted = useMemo(() => {
    const sign = sort.dir === 'asc' ? 1 : -1;
    const indexed = rows.map((row, index) => ({ row, index }));
    indexed.sort((a, b) => {
      let diff = 0;
      if (sort.key === 'days') diff = (a.row.days_left ?? Number.MAX_SAFE_INTEGER) - (b.row.days_left ?? Number.MAX_SAFE_INTEGER);
      else if (sort.key === 'name') diff = a.row.company_name.localeCompare(b.row.company_name, 'ar');
      else diff = a.index - b.index;
      return diff * sign || a.index - b.index;
    });
    return indexed.map((entry) => entry.row);
  }, [rows, sort]);

  if (rows.length === 0) {
    return <EmptyState compact className="m-4" icon={<CircleCheck size={20} />} title="لا شيء يحتاج انتباهك الآن" description="لا تجارب أو اشتراكات تنتهي خلال 7 أيام، ولا مدفوعات فاشلة." />;
  }

  const header = (key: SortKey, label: string) => {
    const active = sort.key === key;
    const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
    return (
      <th className={TH} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button
          type="button"
          onClick={() => setSort(active ? { key, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' })}
          className={cn('inline-flex items-center gap-1 rounded-xs hover:text-foreground', active && 'text-foreground')}
        >
          {label}
          <Icon size={12} aria-hidden />
        </button>
      </th>
    );
  };

  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-small min-w-[640px]">
        <thead>
          <tr className={THEAD_ROW}>
            {header('name', 'الشركة')}
            {header('priority', 'السبب')}
            <th className={TH}>الحالة</th>
            {header('days', 'الموعد')}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => {
            const meta = REASON_META[row.reason];
            const href = `/admin/tenants/${row.vendor_id}#${meta.section}`;
            return (
              <tr key={`${row.vendor_id}-${row.reason}`} className={cn(TR, 'cursor-pointer')} onClick={() => router.push(href)}>
                <td className={TD}>
                  <div className="flex items-center gap-3 min-w-0">
                    <TenantLogo name={row.company_name} logoUrl={row.logo_url} color={row.theme_color} size="sm" />
                    <div className="min-w-0">
                      <Link href={href} onClick={(e) => e.stopPropagation()} className="font-semibold hover:underline">
                        {row.company_name}
                      </Link>
                      {row.plan_name && <p className="text-caption text-muted-foreground">{row.plan_name}</p>}
                    </div>
                  </div>
                </td>
                <td className={TD}>
                  <span className={cn('inline-flex h-6 items-center rounded-full px-2 text-caption font-semibold', meta.tone)}>{meta.label}</span>
                  <p className="mt-1 text-caption text-muted-foreground">{meta.next}</p>
                </td>
                <td className={TD}>
                  <SubscriptionBadge status={row.status} />
                </td>
                <td className={cn(TD, 'whitespace-nowrap')}>
                  <DaysLeft days={row.days_left} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

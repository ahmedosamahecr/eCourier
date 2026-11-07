'use client';

import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Building2, Copy, CreditCard, ExternalLink, Search, TrendingUp, Users } from 'lucide-react';
import type { PaymentLog, SubscriptionStatus, Vendor } from '@/types';
import { cn, daysUntil, formatDate } from '@/lib/utils';
import { PAYMENT_METHOD_LABELS } from '@/lib/constants';
import { formatPiasters } from '@/lib/money';
import { fadeUp, staggerContainer } from '@/lib/motion';
import { Card, SectionHeading } from '@/components/ui/Card';
import { KpiCard, KpiGrid } from '@/components/ui/KpiCard';
import { SubscriptionBadge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Avatar, EmptyState, PageHeader, SegmentedControl } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/Toast';
import { TenantStatusActions } from './TenantStatusActions';

type Filter = SubscriptionStatus | 'all';

export function AdminView({
  vendors,
  payments,
  applicantsByVendor,
  totalApplicants,
  canManage,
  now,
}: {
  vendors: Vendor[];
  payments: PaymentLog[];
  applicantsByVendor: Record<string, number>;
  totalApplicants: number;
  /** tenants.manage: shows the status actions (the API refuses them otherwise). */
  canManage: boolean;
  /** Server time of the render, so the actions shown match what the server will accept. */
  now: number;
}) {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const activeSubs = vendors.filter((v) => v.subscription_status === 'active').length;
  const trialSubs = vendors.filter((v) => v.subscription_status === 'trial').length;
  const revenue = payments.filter((p) => p.status === 'completed').reduce((sum, p) => sum + p.amount_piasters, 0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vendors.filter((v) => {
      const matchesQ = !q || v.company_name.toLowerCase().includes(q) || v.owner_name.toLowerCase().includes(q) || v.slug.includes(q);
      const matchesF = filter === 'all' || v.subscription_status === filter;
      return matchesQ && matchesF;
    });
  }, [vendors, query, filter]);

  const counts = (s: SubscriptionStatus) => vendors.filter((v) => v.subscription_status === s).length;

  async function copySlug(slug: string) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/v/${slug}`);
      toast.success('تم نسخ رابط الشركة');
    } catch {
      toast.error('تعذر النسخ');
    }
  }

  return (
    <>
      <PageHeader
        title="إدارة المنصة"
        description="كل الشركات المسجلة، حالات الاشتراك، والمدفوعات. التغييرات هنا تنعكس على صفحات الشركات فورًا."
      />

      <KpiGrid className="mb-8">
        <KpiCard label="الشركات المسجلة" value={vendors.length} icon={<Building2 size={18} />} tone="navy" hint={`${trialSubs} في الفترة التجريبية`} />
        <KpiCard label="إجمالي المتقدمين" value={totalApplicants} icon={<Users size={18} />} tone="info" hint="عبر كل الشركات" />
        <KpiCard label="اشتراكات نشطة" value={activeSubs} icon={<TrendingUp size={18} />} tone="success" hint={`من ${vendors.length} شركة`} />
        <KpiCard label="إجمالي المدفوعات" value={revenue} format={formatPiasters} icon={<CreditCard size={18} />} tone="brand" hint="المعاملات المكتملة فقط" />
      </KpiGrid>

      <Card className="mb-6 overflow-hidden">
        <div className="p-6 pb-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <SectionHeading title="الشركات" description={`${filtered.length} من ${vendors.length}`} className="mb-0" />
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative">
              <Search size={16} className="absolute start-4 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="بحث باسم الشركة أو المالك"
                aria-label="بحث في الشركات"
                className="ps-10 sm:w-64"
              />
            </div>
            <SegmentedControl<Filter>
              size="sm"
              ariaLabel="فلترة بحالة الاشتراك"
              value={filter}
              onChange={setFilter}
              className="overflow-x-auto"
              options={[
                { value: 'all', label: 'الكل' },
                { value: 'active', label: 'نشط', count: counts('active') },
                { value: 'trial', label: 'تجريبي', count: counts('trial') },
                { value: 'expired', label: 'منتهي', count: counts('expired') },
                { value: 'suspended', label: 'موقوف', count: counts('suspended') },
              ]}
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 pb-6">
            <EmptyState compact title="لا توجد شركات مطابقة" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-small min-w-[860px]">
              <thead>
                <tr className="text-caption text-muted-foreground bg-subtle border-y">
                  <th className="text-start px-6 py-3">الشركة</th>
                  <th className="text-start px-4 py-3">المتقدمون</th>
                  <th className="text-start px-4 py-3">الصفحة العامة</th>
                  <th className="text-start px-4 py-3">الاشتراك</th>
                  <th className="text-start px-4 py-3">الانتهاء</th>
                  <th className="text-start px-6 py-3">الإجراءات</th>
                </tr>
              </thead>
              <motion.tbody variants={staggerContainer(0.04)} initial="hidden" animate="show">
                {filtered.map((v) => {
                  const endsAt = v.subscription_status === 'trial' ? v.trial_ends_at : v.subscription_ends_at;
                  const days = daysUntil(endsAt);
                  return (
                    <motion.tr key={v.id} variants={fadeUp} className="border-b last:border-0 hover:bg-accent/50 transition-colors duration-150">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <Avatar name={v.company_name} color={v.theme_color} size="md" />
                          <div className="min-w-0">
                            <p className="font-bold truncate">{v.company_name}</p>
                            <p className="text-caption font-normal text-muted-foreground truncate">
                              {v.owner_name} · <span dir="ltr" className="tabular-nums">{v.phone}</span>
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 tabular-nums font-semibold">{applicantsByVendor[v.id] ?? 0}</td>
                      <td className="px-4 py-4">
                        <div className="inline-flex items-center gap-1">
                          <a
                            href={`/v/${v.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-caption text-primary-strong hover:underline"
                            dir="ltr"
                          >
                            /v/{v.slug} <ExternalLink size={12} />
                          </a>
                          <button
                            type="button"
                            onClick={() => copySlug(v.slug)}
                            aria-label={`نسخ رابط ${v.company_name}`}
                            className="size-8 rounded-xs text-muted-foreground hover:bg-accent hover:text-foreground flex items-center justify-center transition-colors duration-150"
                          >
                            <Copy size={14} />
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <SubscriptionBadge status={v.subscription_status} />
                      </td>
                      <td className="px-4 py-4 text-caption font-normal text-muted-foreground">
                        {endsAt ? (
                          <span className={cn(days !== null && days <= 3 && days >= 0 && 'text-warning-strong font-semibold', days !== null && days < 0 && 'text-danger-strong')}>
                            {formatDate(endsAt)}
                            {days !== null && (
                              <span className="block tabular-nums">
                                {days > 0 ? `بعد ${days} أيام` : days === 0 ? 'اليوم' : `منذ ${Math.abs(days)} أيام`}
                              </span>
                            )}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {canManage ? <TenantStatusActions vendor={v} now={now} /> : <span className="text-caption text-muted-foreground">للعرض فقط</span>}
                      </td>
                    </motion.tr>
                  );
                })}
              </motion.tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="p-6 pb-4">
          <SectionHeading title="سجل المدفوعات" description="آخر المعاملات عبر كل الشركات" className="mb-0" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-small min-w-[640px]">
            <thead>
              <tr className="text-caption text-muted-foreground bg-subtle border-y">
                <th className="text-start px-6 py-3">الشركة</th>
                <th className="text-start px-4 py-3">المبلغ</th>
                <th className="text-start px-4 py-3">الطريقة</th>
                <th className="text-start px-4 py-3">الحالة</th>
                <th className="text-start px-6 py-3">التاريخ</th>
              </tr>
            </thead>
            <tbody>
              {[...payments]
                .sort((a, b) => new Date(b.paid_at).getTime() - new Date(a.paid_at).getTime())
                .map((p) => {
                  const vendor = vendors.find((v) => v.id === p.vendor_id);
                  return (
                    <tr key={p.id} className="border-b last:border-0 hover:bg-accent/50 transition-colors duration-150">
                      <td className="px-6 py-4 font-semibold">{vendor?.company_name ?? '—'}</td>
                      <td className="px-4 py-4 tabular-nums font-semibold">{formatPiasters(p.amount_piasters)}</td>
                      <td className="px-4 py-4 text-muted-foreground">{PAYMENT_METHOD_LABELS[p.payment_method] ?? p.payment_method}</td>
                      <td className="px-4 py-4">
                        <PaymentStatus status={p.status} />
                      </td>
                      <td className="px-6 py-4 text-muted-foreground">{formatDate(p.paid_at)}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

function PaymentStatus({ status }: { status: PaymentLog['status'] }) {
  const map = {
    completed: { label: 'مكتمل', cls: 'bg-success-soft text-success-strong' },
    failed: { label: 'فشل', cls: 'bg-danger-soft text-danger-strong' },
    pending: { label: 'معلّق', cls: 'bg-warning-soft text-warning-strong' },
  } as const;
  const m = map[status];
  return <span className={cn('inline-flex h-7 items-center rounded-full px-3 text-caption', m.cls)}>{m.label}</span>;
}

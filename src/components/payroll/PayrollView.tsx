'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Download, Pencil, Plus, Search, Send, Users, Wallet } from 'lucide-react';
import type { DashboardApplicant, Payslip, PayslipStatus } from '@/types';
import type { WeekData } from '@/lib/payroll/service';
import { cn, isolateLtr } from '@/lib/utils';
import { formatPiasters, formatPiastersFigure } from '@/lib/money';
import { addDays, weekDatesLabel, weekLabel } from '@/lib/payroll/engine';
import { branchFullName, EXCEPTION_LABELS, PAYSLIP_STATUS_META } from '@/lib/payroll/format';
import { PAYOUT_METHOD_META } from '@/lib/payroll/rules';
import { Avatar, EmptyState, PageHeader, SegmentedControl, Skeleton } from '@/components/ui/Primitives';
import { KpiCard, KpiGrid } from '@/components/ui/KpiCard';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Chip } from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { WeekEntrySheet } from './WeekEntrySheet';

const jsonHeaders = { 'Content-Type': 'application/json' };
const WEEKS_IN_PICKER = 16;

type RowFilter = 'all' | 'missing' | PayslipStatus;

interface Row {
  courier: DashboardApplicant;
  branchName: string;
  payslip: Payslip | null;
}

const egp = (piasters: number) => formatPiastersFigure(piasters);

/**
 * The weekly payroll: a week browser (no future weeks), the week's totals, and one row per activated
 * courier. Entry happens in the WeekEntrySheet; publishing and paying can be done per courier there
 * or for the whole week from the header.
 */
export function PayrollView({
  currentWeek,
  initialData,
  openApplicantId,
  canWrite = true,
}: {
  /** Sunday of the week containing today (Cairo). The browser never goes past it. */
  currentWeek: string;
  initialData: WeekData;
  /** Deep link from a courier's file: opens their sheet for the initial week. */
  openApplicantId?: string;
  /** payroll.write: shows the publish/pay actions. The API refuses writes without it regardless. */
  canWrite?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [data, setData] = useState<WeekData>(initialData);
  const [weekStart, setWeekStart] = useState(initialData.week_start);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<RowFilter>('all');
  const [openId, setOpenId] = useState<string | null>(() =>
    openApplicantId && initialData.couriers.some((c) => c.id === openApplicantId) ? openApplicantId : null
  );
  const [confirm, setConfirm] = useState<'publish' | 'pay' | null>(null);
  const [busy, setBusy] = useState<'publish' | 'pay' | null>(null);

  const isCurrent = weekStart >= currentWeek;

  const weekOptions = useMemo(() => {
    const weeks = Array.from({ length: WEEKS_IN_PICKER }, (_, index) => addDays(currentWeek, -7 * index));
    if (!weeks.includes(weekStart)) weeks.push(weekStart);
    return weeks.sort((a, b) => (a < b ? 1 : -1));
  }, [currentWeek, weekStart]);

  const rows = useMemo<Row[]>(() => {
    const byApplicant = new Map(data.payslips.map((p) => [p.applicant_id, p]));
    return data.couriers
      .map((courier) => {
        const branch = data.branches.find((b) => b.id === courier.branch_id) ?? null;
        const project = branch ? data.projects.find((p) => p.id === branch.project_id) ?? null : null;
        return { courier, branchName: branchFullName(branch, project), payslip: byApplicant.get(courier.id) ?? null };
      })
      .sort((a, b) => a.courier.full_name.localeCompare(b.courier.full_name, 'ar'));
  }, [data]);

  const counts = useMemo(() => {
    const c: Record<RowFilter, number> = { all: rows.length, missing: 0, draft: 0, published: 0, paid: 0 };
    for (const row of rows) c[row.payslip?.status ?? 'missing'] += 1;
    return c;
  }, [rows]);

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter !== 'all' && (row.payslip?.status ?? 'missing') !== filter) return false;
      if (!q) return true;
      return [row.courier.full_name, row.courier.application_code, row.courier.phone, row.branchName].some((v) => v.toLowerCase().includes(q));
    });
  }, [rows, query, filter]);

  const totals = useMemo(() => {
    const sum = (status?: PayslipStatus) => data.payslips.filter((p) => !status || p.status === status).reduce((acc, p) => acc + p.result.net_piasters, 0);
    return { net: sum(), published: sum('published'), paid: sum('paid') };
  }, [data.payslips]);

  // Bulk candidates: drafts that have terms, and published payslips whose courier has a payout method.
  const publishable = useMemo(() => data.payslips.filter((p) => p.status === 'draft' && !p.result.exceptions.includes('MISSING_TERMS')), [data.payslips]);
  const payable = useMemo(
    () =>
      data.payslips.filter((p) => {
        if (p.status !== 'published') return false;
        const courier = data.couriers.find((c) => c.id === p.applicant_id);
        return Boolean(p.payout.method ?? courier?.payout_method);
      }),
    [data.payslips, data.couriers]
  );
  const unpayable = counts.published - payable.length;

  const openRow = openId ? rows.find((r) => r.courier.id === openId) ?? null : null;
  const csvHref = `/api/payroll/weeks/${weekStart}/payout-sheet`;

  async function changeWeek(next: string) {
    if (next > currentWeek || next === weekStart || loading) return;
    setWeekStart(next);
    setOpenId(null);
    setLoading(true);
    router.replace(`/dashboard/payroll?week=${next}`, { scroll: false });
    try {
      const res = await fetch(`/api/payroll/weeks/${next}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      setData((await res.json()) as WeekData);
    } catch {
      toast.error('تعذر تحميل الأسبوع', 'حاول مرة أخرى.');
      setWeekStart(data.week_start);
    } finally {
      setLoading(false);
    }
  }

  function mergePayslip(payslip: Payslip) {
    setData((d) => {
      const exists = d.payslips.some((p) => p.id === payslip.id);
      return { ...d, payslips: exists ? d.payslips.map((p) => (p.id === payslip.id ? payslip : p)) : [...d.payslips, payslip] };
    });
  }

  function removePayslip(id: string) {
    setData((d) => ({ ...d, payslips: d.payslips.filter((p) => p.id !== id) }));
  }

  async function runBulk(kind: 'publish' | 'pay') {
    const targets = kind === 'publish' ? publishable : payable;
    setBusy(kind);
    const updated = new Map<string, Payslip>();
    const failures: string[] = [];
    for (const target of targets) {
      const res = await fetch(`/api/payroll/payslips/${target.id}/status`, { method: 'PATCH', headers: jsonHeaders, body: JSON.stringify({ action: kind }) });
      const body = (await res.json().catch(() => ({}))) as { payslip?: Payslip; error?: string };
      if (res.ok && body.payslip) {
        updated.set(target.id, body.payslip);
      } else {
        const name = data.couriers.find((c) => c.id === target.applicant_id)?.full_name ?? target.applicant_id;
        failures.push(`${name}: ${body.error ?? 'تعذر التنفيذ'}`);
      }
    }
    if (updated.size) setData((d) => ({ ...d, payslips: d.payslips.map((p) => updated.get(p.id) ?? p) }));
    setBusy(null);
    setConfirm(null);
    const noun = kind === 'publish' ? 'نشر' : 'تسجيل دفع';
    if (failures.length === 0) toast.success(`تم ${noun} ${updated.size} تقفيلة`);
    else toast.error(`تم ${noun} ${updated.size} وتعذر ${failures.length}`, failures.slice(0, 3).join(' · '));
  }

  const filterOptions: { value: RowFilter; label: string; count: number }[] = [
    { value: 'all', label: 'الكل', count: counts.all },
    { value: 'missing', label: 'لم تُدخل', count: counts.missing },
    { value: 'draft', label: PAYSLIP_STATUS_META.draft.label, count: counts.draft },
    { value: 'published', label: PAYSLIP_STATUS_META.published.label, count: counts.published },
    { value: 'paid', label: PAYSLIP_STATUS_META.paid.label, count: counts.paid },
  ];

  return (
    <div className="p-5 lg:p-8 max-w-screen-xl mx-auto">
      <PageHeader
        eyebrow={isolateLtr(weekDatesLabel(weekStart))}
        title={`المرتبات · ${weekLabel(weekStart)}`}
        description="أدخل أسبوع كل مندوب، راجع الصافي، ثم انشر التقفيلات ليراها المناديب في البورتال وسجّل الدفع."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <a href={csvHref} download>
                <Download size={16} /> كشف الدفع (CSV)
              </a>
            </Button>
            {canWrite && (
              <>
                <Button variant="secondary" size="sm" disabled={publishable.length === 0 || busy !== null} onClick={() => setConfirm('publish')}>
                  <Send size={16} /> نشر المسودات {publishable.length > 0 && <span className="tabular-nums">({publishable.length})</span>}
                </Button>
                <Button size="sm" disabled={payable.length === 0 || busy !== null} onClick={() => setConfirm('pay')}>
                  <Wallet size={16} /> تسجيل دفع المنشورة {payable.length > 0 && <span className="tabular-nums">({payable.length})</span>}
                </Button>
              </>
            )}
          </>
        }
      />

      <KpiGrid className="mb-6">
        <KpiCard label="مناديب مفعّلون" value={counts.all} hint={`${counts.all - counts.missing} لديهم تقفيلة هذا الأسبوع`} icon={<Users size={20} />} tone="navy" />
        <KpiCard label="صافي الأسبوع" value={totals.net} format={egp} suffix="ج.م" hint={`${data.payslips.length} تقفيلة`} icon={<Wallet size={20} />} tone="brand" />
        <KpiCard label="قيد الدفع" value={totals.published} format={egp} suffix="ج.م" hint={`${counts.published} تقفيلة منشورة`} icon={<Send size={20} />} tone="warning" />
        <KpiCard label="تم الدفع" value={totals.paid} format={egp} suffix="ج.م" hint={`${counts.paid} تقفيلة`} icon={<CheckCircle2 size={20} />} tone="success" />
      </KpiGrid>

      <section className="rounded-md border bg-card shadow-sm" aria-busy={loading}>
        <div className="p-4 border-b flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" aria-label="الأسبوع السابق" disabled={loading} onClick={() => changeWeek(addDays(weekStart, -7))}>
              <ChevronRight size={18} />
            </Button>
            <Select aria-label="اختر الأسبوع" value={weekStart} disabled={loading} onChange={(e) => changeWeek(e.target.value)} wrapperClassName="flex-1 min-w-0 lg:flex-none lg:w-80" className="min-w-0">
              {weekOptions.map((week) => (
                <option key={week} value={week}>
                  {weekLabel(week)} · <bdi>{weekDatesLabel(week)}</bdi>
                  {week === currentWeek ? ' (الحالي)' : ''}
                </option>
              ))}
            </Select>
            <Button variant="outline" size="icon" aria-label="الأسبوع التالي" disabled={isCurrent || loading} onClick={() => changeWeek(addDays(weekStart, 7))}>
              <ChevronLeft size={18} />
            </Button>
            {!isCurrent && (
              <Button variant="ghost" size="sm" className="hidden sm:inline-flex" disabled={loading} onClick={() => changeWeek(currentWeek)}>
                هذا الأسبوع
              </Button>
            )}
          </div>
          <div className="relative lg:ms-auto lg:w-72">
            <Search size={16} aria-hidden className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="ابحث عن مندوب" placeholder="ابحث بالاسم أو الكود أو الفرع" value={query} onChange={(e) => setQuery(e.target.value)} className="ps-10" />
          </div>
        </div>

        <div className="px-4 py-3 border-b">
          <SegmentedControl ariaLabel="تصفية حسب حالة التقفيلة" size="sm" value={filter} onChange={setFilter} options={filterOptions} className="flex-wrap" />
        </div>

        {/* Column headings (desktop only; the mobile rows carry their own labels). */}
        <div className="hidden lg:grid grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_5rem_5rem_7.5rem_8rem_7rem] items-center gap-3 px-4 py-2 text-caption text-muted-foreground border-b bg-subtle">
          <span>المندوب</span>
          <span>الفرع</span>
          <span className="text-center">أيام</span>
          <span className="text-center">طلبات</span>
          <span>الصافي</span>
          <span>الحالة</span>
          <span className="sr-only">إجراء</span>
        </div>

        {loading ? (
          <ul className="divide-y" aria-label="جارٍ التحميل">
            {Array.from({ length: 5 }).map((_, index) => (
              <li key={index} className="flex items-center gap-3 px-4 py-3">
                <Skeleton className="size-10 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-24" />
                </div>
                <Skeleton className="h-6 w-20" />
              </li>
            ))}
          </ul>
        ) : rows.length === 0 ? (
          <EmptyState
            pattern="parcel"
            compact
            className="m-4"
            icon={<Users size={24} />}
            title="لا يوجد مناديب مفعّلون بعد"
            description="تظهر هنا التقفيلات الأسبوعية للمناديب الذين وصلوا إلى مرحلة «مفعّل» في لوحة المتقدمين."
          />
        ) : visibleRows.length === 0 ? (
          <EmptyState pattern="parcel" compact className="m-4" title="لا نتائج" description="غيّر البحث أو التصفية." />
        ) : (
          <ul className="divide-y">
            {visibleRows.map((row) => (
              <PayrollRow key={row.courier.id} row={row} onOpen={() => setOpenId(row.courier.id)} />
            ))}
          </ul>
        )}
      </section>

      <WeekEntrySheet
        open={openRow !== null}
        onClose={() => setOpenId(null)}
        weekStart={weekStart}
        courier={openRow?.courier ?? null}
        payslip={openRow?.payslip ?? null}
        projects={data.projects}
        branches={data.branches}
        serviceFees={openRow ? data.service_fees[openRow.courier.id] ?? [] : []}
        onSaved={mergePayslip}
        onDeleted={removePayslip}
      />

      <ConfirmDialog
        tone="primary"
        open={confirm === 'publish'}
        onClose={() => setConfirm(null)}
        onConfirm={() => runBulk('publish')}
        loading={busy === 'publish'}
        title={`نشر ${publishable.length} مسودة؟`}
        description={`سيرى المناديب تقفيلات ${weekLabel(weekStart)} في البورتال بحالة «قيد الدفع». يمكنك التعديل بعد النشر، وسيظهر للمندوب أن التقفيلة تم تحديثها.`}
        confirmLabel="نشر الآن"
      />
      <ConfirmDialog
        tone="primary"
        open={confirm === 'pay'}
        onClose={() => setConfirm(null)}
        onConfirm={() => runBulk('pay')}
        loading={busy === 'pay'}
        title={`تسجيل دفع ${payable.length} تقفيلة؟`}
        description={[
          `إجمالي ${formatPiasters(payable.reduce((acc, p) => acc + p.result.net_piasters, 0))} بطريقة القبض المسجّلة لكل مندوب.`,
          unpayable > 0 ? `${unpayable} تقفيلة منشورة بدون طريقة قبض لن تُسجَّل؛ حدّدها من ملف المندوب أو من التقفيلة نفسها.` : '',
        ]
          .filter(Boolean)
          .join(' ')}
        confirmLabel="تسجيل الدفع"
      />
    </div>
  );
}

function PayrollRow({ row, onOpen }: { row: Row; onOpen: () => void }) {
  const { courier, payslip, branchName } = row;
  const method = payslip?.payout.method ?? courier.payout_method;
  const exceptions = payslip?.result.exceptions ?? [];
  const noBranch = !courier.branch_id;

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto_auto] lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_5rem_5rem_7.5rem_8rem_7rem] items-center gap-3 px-4 py-3 hover:bg-accent/60 transition-colors duration-150">
      <div className="flex items-center gap-3 min-w-0">
        <Avatar name={courier.full_name} size="md" />
        <div className="min-w-0">
          <p className="text-small font-bold truncate">{courier.full_name}</p>
          <p className="text-caption font-normal text-muted-foreground truncate">
            {/* The branch has its own column from lg up; below that it replaces the code here. */}
            <span className="hidden lg:inline" dir="ltr">
              {courier.application_code}
            </span>
            <span className={cn('lg:hidden', noBranch && 'text-warning-strong')}>{branchName}</span>
          </p>
        </div>
      </div>

      <div className="hidden lg:block min-w-0">
        {noBranch ? (
          <Chip tone="outline" className="text-warning-strong border-warning/60">
            بدون فرع
          </Chip>
        ) : (
          <>
            <p className="text-small truncate">{branchName}</p>
            {method && <p className="text-caption font-normal text-muted-foreground truncate">{PAYOUT_METHOD_META[method].label}</p>}
          </>
        )}
      </div>

      <p className="hidden lg:block text-center text-small tabular-nums">{payslip ? payslip.result.worked_days : '—'}</p>
      <p className="hidden lg:block text-center text-small tabular-nums">{payslip ? payslip.result.total_orders : '—'}</p>

      <div className="text-end lg:text-start">
        <p className={cn('text-small font-bold tabular-nums', payslip && payslip.result.net_piasters < 0 && 'text-danger-strong')}>
          {payslip ? formatPiasters(payslip.result.net_piasters) : <span className="text-muted-foreground font-normal">—</span>}
        </p>
        <div className="lg:hidden mt-1 flex justify-end">
          <StatusChip payslip={payslip} exceptions={exceptions} />
        </div>
      </div>

      <div className="hidden lg:flex items-center gap-2">
        <StatusChip payslip={payslip} exceptions={exceptions} />
      </div>

      <div className="flex justify-end">
        <Button variant={payslip ? 'outline' : 'secondary'} size="sm" onClick={onOpen} aria-label={`${payslip ? 'فتح' : 'إدخال'} أسبوع ${courier.full_name}`}>
          {payslip ? <Pencil size={14} /> : <Plus size={14} />}
          <span className="hidden sm:inline">{payslip ? (payslip.status === 'paid' ? 'عرض' : 'تعديل') : 'إدخال'}</span>
        </Button>
      </div>
    </li>
  );
}

function StatusChip({ payslip, exceptions }: { payslip: Payslip | null; exceptions: Payslip['result']['exceptions'] }) {
  if (!payslip) {
    return <span className="inline-flex items-center h-6 rounded-xs px-2 text-caption font-medium whitespace-nowrap border border-dashed border-border-strong text-muted-foreground">لم تُدخل</span>;
  }
  const meta = PAYSLIP_STATUS_META[payslip.status];
  const warning = exceptions.map((code) => EXCEPTION_LABELS[code]).join('، ');
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('inline-flex items-center gap-1.5 h-6 rounded-xs px-2 text-caption font-medium whitespace-nowrap', meta.soft, meta.text)}>
        <span className={cn('size-1.5 rounded-full', meta.dot)} aria-hidden />
        {meta.label}
      </span>
      {payslip.updated_after_publish_at && (
        <span className="text-caption text-info-strong whitespace-nowrap" title="عُدّلت بعد النشر">
          معدّلة
        </span>
      )}
      {warning && (
        <span title={warning} className="inline-flex text-warning-strong shrink-0">
          <AlertTriangle size={14} aria-hidden />
          <span className="sr-only">{warning}</span>
        </span>
      )}
    </span>
  );
}

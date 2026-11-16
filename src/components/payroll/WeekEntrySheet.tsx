'use client';

import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Download, Eye, EyeOff, Lock, Moon, Plus, RefreshCw, Trash2, TriangleAlert, Unlock, Wallet } from 'lucide-react';
import type { Branch, DashboardApplicant, PayTerms, Payslip, PayoutMethod, Project, ServiceFee } from '@/types';
import { cn } from '@/lib/utils';
import { formatPiasters, piastersToInput } from '@/lib/money';
import { calculatePayslip, EMPTY_EXTRAS, weekDatesLabel, weekLabel, weekRange, type DayInput, type WeeklyExtras } from '@/lib/payroll/engine';
import { classifyDayOrders, SALARY_COPY, salaryDaysHeading } from '@/lib/payroll/presentation';
import { readPayslipWeekInput, PAYOUT_METHODS, PAYOUT_METHOD_META } from '@/lib/payroll/rules';
import { branchFullName, describeTerms, effectiveTermsOf, EXCEPTION_LABELS, PAYSLIP_STATUS_META, shortDayMonth, weekdayName } from '@/lib/payroll/format';
import { DURATION, EASE_OUT } from '@/lib/motion';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Input';
import { Alert } from '@/components/ui/Alert';
import { Avatar } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { AmountInput } from './PayTermsEditor';
import { PayslipLines } from './PayslipLines';
import { DayOrderStateBadge, SalaryBreakdownSummary } from './SalaryBreakdown';

const jsonHeaders = { 'Content-Type': 'application/json' };

interface DayRow {
  date: string;
  day: string;
  night: string;
}

interface DeductionRow {
  label: string;
  amount: string;
  reason: string;
}

interface FormState {
  days: DayRow[];
  tips: string;
  distance: string;
  clientBonus: string;
  companyBonus: string;
  other: string;
  otherNote: string;
  deductions: DeductionRow[];
}

function formFromPayslip(weekStart: string, payslip: Payslip | null): FormState {
  const range = weekRange(weekStart);
  const byDate = new Map((payslip?.days ?? []).map((d) => [d.date, d]));
  const extras = payslip?.extras ?? EMPTY_EXTRAS;
  const text = (n: number) => (n === 0 ? '' : String(n));
  return {
    days: range.dates.map((date) => {
      const day = byDate.get(date);
      return { date, day: text(day?.day_orders ?? 0), night: text(day?.night_orders ?? 0) };
    }),
    tips: piastersToInput(extras.tips_piasters),
    distance: piastersToInput(extras.distance_piasters),
    clientBonus: piastersToInput(extras.client_bonus_piasters),
    companyBonus: piastersToInput(extras.company_bonus_piasters),
    other: piastersToInput(extras.other_earning_piasters),
    otherNote: extras.other_earning_note,
    deductions: extras.deductions.map((d) => ({ label: d.label, amount: piastersToInput(d.amount_piasters), reason: d.reason })),
  };
}

function bodyFromForm(applicantId: string, weekStart: string, form: FormState) {
  return {
    applicant_id: applicantId,
    week_start: weekStart,
    days: form.days.filter((d) => d.day.trim() || d.night.trim()).map((d) => ({ date: d.date, day_orders: d.day.trim() || 0, night_orders: d.night.trim() || 0 })),
    extras: {
      tips_piasters: form.tips,
      distance_piasters: form.distance,
      client_bonus_piasters: form.clientBonus,
      company_bonus_piasters: form.companyBonus,
      other_earning_piasters: form.other,
      other_earning_note: form.otherNote,
      deductions: form.deductions.map((d) => ({ label: d.label, amount_piasters: d.amount, reason: d.reason })),
    },
  };
}

/**
 * The weekly entry sheet for one courier: a 7-day grid, the weekly amounts, deductions, and the
 * live total computed by the same engine the server runs. Saving creates or updates the payslip.
 */
export function WeekEntrySheet({
  open,
  onClose,
  weekStart,
  courier,
  payslip,
  projects,
  branches,
  serviceFees,
  onSaved,
  onDeleted,
}: {
  open: boolean;
  onClose: () => void;
  weekStart: string;
  courier: DashboardApplicant | null;
  payslip: Payslip | null;
  projects: Project[];
  branches: Branch[];
  /** Fees of the courier's active subscriptions for this week (for the live preview). */
  serviceFees: ServiceFee[];
  onSaved: (payslip: Payslip) => void;
  onDeleted: (payslipId: string) => void;
}) {
  return (
    <Sheet
      open={open && Boolean(courier)}
      onClose={onClose}
      className="max-w-2xl"
      header={
        courier ? (
          <div className="flex items-center gap-4 min-w-0">
            <Avatar name={courier.full_name} size="lg" />
            <div className="min-w-0">
              <h2 className="text-h3 font-bold truncate">{courier.full_name}</h2>
              <p className="text-caption font-normal text-muted-foreground">
                {weekLabel(weekStart)} · <bdi>{weekDatesLabel(weekStart)}</bdi>
              </p>
            </div>
          </div>
        ) : null
      }
    >
      {courier && (
        <WeekEntryBody
          key={`${courier.id}-${weekStart}-${payslip?.updated_at ?? 'new'}`}
          weekStart={weekStart}
          courier={courier}
          payslip={payslip}
          projects={projects}
          branches={branches}
          serviceFees={serviceFees}
          onSaved={onSaved}
          onDeleted={onDeleted}
        />
      )}
    </Sheet>
  );
}

function WeekEntryBody({
  weekStart,
  courier,
  payslip,
  projects,
  branches,
  serviceFees,
  onSaved,
  onDeleted,
}: {
  weekStart: string;
  courier: DashboardApplicant;
  payslip: Payslip | null;
  projects: Project[];
  branches: Branch[];
  serviceFees: ServiceFee[];
  onSaved: (payslip: Payslip) => void;
  onDeleted: (payslipId: string) => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<FormState>(() => formFromPayslip(weekStart, payslip));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [payDialog, setPayDialog] = useState(false);
  const [reopenDialog, setReopenDialog] = useState(false);

  const branch = branches.find((b) => b.id === courier.branch_id) ?? null;
  const project = branch ? projects.find((p) => p.id === branch.project_id) ?? null : null;
  const currentTerms = effectiveTermsOf(branch, project);
  // A saved payslip keeps its own terms; a new one uses the branch's current terms.
  const terms: PayTerms | null = payslip?.terms_snapshot ?? currentTerms;
  const termsOutdated = Boolean(payslip && currentTerms && JSON.stringify(payslip.terms_snapshot) !== JSON.stringify(currentTerms));
  const locked = payslip?.status === 'paid';
  const status = payslip?.status ?? null;
  const fees = payslip?.service_fees ?? serviceFees;

  // Live total: the same engine as the server, so what the team sees is what gets saved.
  const preview = useMemo(() => {
    const read = readPayslipWeekInput(bodyFromForm(courier.id, weekStart, form));
    if (!read.ok) return { result: null, extras: null, error: read.error };
    try {
      return {
        result: calculatePayslip({ terms, week_start: weekStart, days: read.value.days, extras: read.value.extras, service_fees: fees }),
        extras: read.value.extras,
        error: null,
      };
    } catch {
      return { result: null, extras: null, error: null };
    }
  }, [form, terms, weekStart, fees, courier.id]);
  const classifiedDays = preview.result ? classifyDayOrders(preview.result.days) : [];

  const setDay = (index: number, key: 'day' | 'night', value: string) =>
    setForm((f) => ({ ...f, days: f.days.map((d, i) => (i === index ? { ...d, [key]: value.replace(/[^\d٠-٩]/g, '') } : d)) }));
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function save(refreshTerms = false) {
    const read = readPayslipWeekInput(bodyFromForm(courier.id, weekStart, form));
    if (!read.ok) {
      setErrors({ [read.error.field]: read.error.message });
      toast.error(read.error.message);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const res = await fetch('/api/payroll/payslips', { method: 'PUT', headers: jsonHeaders, body: JSON.stringify({ ...bodyFromForm(courier.id, weekStart, form), refresh_terms: refreshTerms }) });
      const data = (await res.json().catch(() => ({}))) as { payslip?: Payslip; error?: string; field?: string };
      if (!res.ok || !data.payslip) {
        if (data.field) setErrors({ [data.field]: data.error ?? 'قيمة غير صالحة' });
        toast.error(data.error ?? 'تعذر الحفظ');
        return;
      }
      onSaved(data.payslip);
      toast.success(payslip ? 'تم تحديث التقفيلة' : 'تم حفظ التقفيلة كمسودة', data.payslip.status === 'published' ? 'المندوب سيرى علامة «تم التحديث».' : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function act(action: 'publish' | 'unpublish' | 'pay' | 'reopen', extra: Record<string, unknown> = {}) {
    if (!payslip) return;
    setActing(action);
    try {
      const res = await fetch(`/api/payroll/payslips/${payslip.id}/status`, { method: 'PATCH', headers: jsonHeaders, body: JSON.stringify({ action, ...extra }) });
      const data = (await res.json().catch(() => ({}))) as { payslip?: Payslip; error?: string };
      if (!res.ok || !data.payslip) {
        toast.error(data.error ?? 'تعذر تنفيذ الإجراء');
        return false;
      }
      onSaved(data.payslip);
      const messages = { publish: 'تم نشر التقفيلة للمندوب', unpublish: 'رجعت التقفيلة مسودة', pay: 'تم تسجيل الدفع', reopen: 'تمت إعادة فتح التقفيلة' };
      toast.success(messages[action]);
      return true;
    } finally {
      setActing(null);
    }
  }

  async function remove() {
    if (!payslip) return;
    setActing('delete');
    try {
      const res = await fetch(`/api/payroll/payslips/${payslip.id}/status`, { method: 'DELETE' });
      if (!res.ok) return toast.error('تعذر حذف المسودة');
      onDeleted(payslip.id);
      toast.success('تم حذف المسودة');
    } finally {
      setActing(null);
    }
  }

  const dirty = payslip ? JSON.stringify(formFromPayslip(weekStart, payslip)) !== JSON.stringify(form) : true;

  if (!branch || !project || !terms) {
    return <Alert tone="warning" title="المندوب غير معيّن على فرع">عيّن المندوب على مشروع وفرع من ملفه (قسم «العمل») قبل إدخال أسبوعه.</Alert>;
  }

  return (
    <div className="space-y-6">
      {/* Context */}
      <div className="flex flex-wrap items-center gap-2">
        {status && (
          <span className={cn('inline-flex h-7 items-center gap-1 rounded-full px-3 text-caption', PAYSLIP_STATUS_META[status].soft, PAYSLIP_STATUS_META[status].text)}>
            <span className={cn('size-1.5 rounded-full', PAYSLIP_STATUS_META[status].dot)} /> {PAYSLIP_STATUS_META[status].label}
          </span>
        )}
        {payslip?.updated_after_publish_at && <span className="inline-flex h-7 items-center rounded-full bg-info-soft px-3 text-caption text-info-strong">عُدّلت بعد النشر</span>}
        <span className="text-caption font-normal text-muted-foreground">
          {branchFullName(branch, project)} · {describeTerms(terms)}
        </span>
      </div>

      {termsOutdated && !locked && (
        <Alert
          tone="info"
          compact
          action={
            <Button size="sm" variant="outline" onClick={() => save(true)} loading={saving}>
              <RefreshCw size={16} /> تحديث الشروط من الفرع وإعادة الحساب
            </Button>
          }
        >
          شروط الفرع تغيّرت بعد إنشاء هذه التقفيلة. التقفيلة ما زالت على الشروط القديمة.
        </Alert>
      )}

      {locked && (
        <Alert tone="success" icon={<Lock size={18} />} title="التقفيلة مدفوعة ومقفولة" action={<Button size="sm" variant="outline" onClick={() => setReopenDialog(true)}><Unlock size={16} /> إعادة فتح</Button>}>
          دُفعت {payslip?.payout.paid_at ? new Date(payslip.payout.paid_at).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' }) : ''} عبر {payslip?.payout.method ? PAYOUT_METHOD_META[payslip.payout.method].label : '—'}
          {payslip?.payout.reference ? ` · مرجع ${payslip.payout.reference}` : ''}. لتعديلها أعد فتحها بسبب.
        </Alert>
      )}

      {/* Days grid */}
      <section aria-labelledby="staff-days-heading">
        <h3 id="staff-days-heading" className="text-caption text-muted-foreground mb-3">
          {salaryDaysHeading(weekStart)}
        </h3>
        <div className="rounded-md border overflow-hidden">
          <div className={cn('grid bg-subtle text-caption text-muted-foreground px-3 py-2', terms.night_enabled ? 'grid-cols-[1fr_88px_88px]' : 'grid-cols-[1fr_120px]')}>
            <span>اليوم</span>
            <span className="text-center">{terms.night_enabled ? 'نهاري' : 'الطلبات'}</span>
            {terms.night_enabled && (
              <span className="text-center inline-flex items-center justify-center gap-1">
                <Moon size={12} /> ليلي
              </span>
            )}
          </div>
          {form.days.map((row, index) => {
            const day = preview.result?.days[index];
            const orderState = classifiedDays[index];
            return (
              <div
                key={row.date}
                className={cn(
                  'grid items-center gap-2 border-t px-3 py-2',
                  terms.night_enabled ? 'grid-cols-[1fr_88px_88px]' : 'grid-cols-[1fr_120px]',
                  orderState?.state === 'zero' && 'bg-danger-soft/20',
                  orderState?.state === 'low' && 'bg-warning-soft/20',
                  orderState?.state === 'normal' && 'bg-success-soft/20'
                )}
              >
                <div className="min-w-0">
                  <p className="text-small font-semibold">
                    {weekdayName(row.date)} <span className="text-caption font-normal text-muted-foreground tabular-nums">{shortDayMonth(row.date)}</span>
                  </p>
                  <p className="text-caption font-normal text-muted-foreground tabular-nums">{day ? formatPiasters(day.total_piasters) : '—'}</p>
                  {orderState && (
                    <DayOrderStateBadge state={orderState.state} orders={orderState.orders} className="mt-1" />
                  )}
                </div>
                <Input aria-label={`طلبات ${weekdayName(row.date)} النهارية`} inputMode="numeric" dir="ltr" value={row.day} onChange={(e) => setDay(index, 'day', e.target.value)} disabled={locked} className="h-10 text-center tabular-nums px-2" placeholder="0" />
                {terms.night_enabled && (
                  <Input aria-label={`طلبات ${weekdayName(row.date)} الليلية`} inputMode="numeric" dir="ltr" value={row.night} onChange={(e) => setDay(index, 'night', e.target.value)} disabled={locked} className="h-10 text-center tabular-nums px-2" placeholder="0" />
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-caption font-normal leading-relaxed text-muted-foreground">
          {SALARY_COPY.dayAmountExplanation}
        </p>
        {errors && Object.keys(errors).some((k) => k.startsWith('days')) && <p className="mt-2 text-caption text-danger-strong">{Object.entries(errors).find(([k]) => k.startsWith('days'))?.[1]}</p>}
      </section>

      {/* Weekly amounts */}
      <section>
        <h3 className="text-caption text-muted-foreground mb-3">مبالغ الأسبوع</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="إكراميات" error={errors['extras.tips_piasters']}>
            {(a11y) => <AmountInput {...a11y} value={form.tips} onChange={(v) => set('tips', v)} disabled={locked} />}
          </Field>
          <Field label="بدل مسافات" error={errors['extras.distance_piasters']}>
            {(a11y) => <AmountInput {...a11y} value={form.distance} onChange={(v) => set('distance', v)} disabled={locked} />}
          </Field>
          <Field label={`بونص ${project.client_name}`} error={errors['extras.client_bonus_piasters']}>
            {(a11y) => <AmountInput {...a11y} value={form.clientBonus} onChange={(v) => set('clientBonus', v)} disabled={locked} />}
          </Field>
          <Field label="بونص الشركة" error={errors['extras.company_bonus_piasters']}>
            {(a11y) => <AmountInput {...a11y} value={form.companyBonus} onChange={(v) => set('companyBonus', v)} disabled={locked} />}
          </Field>
          <Field label="إضافة أخرى" error={errors['extras.other_earning_piasters']}>
            {(a11y) => <AmountInput {...a11y} value={form.other} onChange={(v) => set('other', v)} disabled={locked} />}
          </Field>
          <Field label="وصف الإضافة" error={errors['extras.other_earning_note']} required={Boolean(form.other.trim())}>
            {(a11y) => <Input {...a11y} value={form.otherNote} onChange={(e) => set('otherNote', e.target.value)} disabled={locked} placeholder="مثل: مكافأة حضور شهر رمضان" />}
          </Field>
        </div>
      </section>

      {/* Deductions */}
      <section>
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-caption text-muted-foreground">الخصومات</h3>
          {!locked && (
            <Button size="sm" variant="ghost" onClick={() => set('deductions', [...form.deductions, { label: '', amount: '', reason: '' }])}>
              <Plus size={16} /> خصم
            </Button>
          )}
        </div>
        {fees.length > 0 && (
          <ul className="mb-2 space-y-1">
            {fees.map((fee) => (
              <li key={fee.service_id} className="flex items-center justify-between rounded-sm bg-teal-soft/60 px-3 py-2 text-caption text-teal-strong">
                <span>اشتراك {fee.label} (من البورتال)</span>
                <span className="tabular-nums font-bold">{formatPiasters(fee.fee_piasters)}</span>
              </li>
            ))}
          </ul>
        )}
        {form.deductions.length === 0 && fees.length === 0 && <p className="text-caption font-normal text-muted-foreground">لا خصومات هذا الأسبوع.</p>}
        <AnimatePresence initial={false}>
          {form.deductions.map((row, index) => (
            <motion.div key={index} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: DURATION.base, ease: EASE_OUT }} className="overflow-hidden">
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px_1fr_auto] gap-2 items-start mb-2 rounded-md border p-3">
                <Field label="العنوان" required error={errors[`extras.deductions.${index}.label`]}>
                  {(a11y) => <Input {...a11y} value={row.label} onChange={(e) => set('deductions', form.deductions.map((d, i) => (i === index ? { ...d, label: e.target.value } : d)))} disabled={locked} placeholder="مثل: جزاء تأخير" />}
                </Field>
                <Field label="المبلغ" required error={errors[`extras.deductions.${index}.amount_piasters`]}>
                  {(a11y) => <AmountInput {...a11y} value={row.amount} onChange={(v) => set('deductions', form.deductions.map((d, i) => (i === index ? { ...d, amount: v } : d)))} disabled={locked} />}
                </Field>
                <Field label="السبب (يراه المندوب)" required error={errors[`extras.deductions.${index}.reason`]}>
                  {(a11y) => <Input {...a11y} value={row.reason} onChange={(e) => set('deductions', form.deductions.map((d, i) => (i === index ? { ...d, reason: e.target.value } : d)))} disabled={locked} />}
                </Field>
                {!locked && (
                  <Button variant="ghost" size="icon" className="sm:mt-7" aria-label="حذف الخصم" onClick={() => set('deductions', form.deductions.filter((_, i) => i !== index))}>
                    <Trash2 size={16} />
                  </Button>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </section>

      {/* Live result */}
      <section className="rounded-lg bg-navy text-on-navy p-5">
        <p className="text-caption text-on-navy-muted">صافي الأسبوع</p>
        <p className="text-display font-extrabold tabular-nums">{preview.result ? formatPiasters(preview.result.net_piasters) : '—'}</p>
        {preview.result && (
          <>
            <p className="text-caption font-normal text-on-navy-muted mt-1">
              {preview.result.worked_days} أيام عمل · {preview.result.total_orders} طلب{preview.result.total_night_orders > 0 ? ` (${preview.result.total_night_orders} ليلي)` : ''}
            </p>
            {preview.extras && (
              <SalaryBreakdownSummary
                extras={preview.extras}
                result={preview.result}
                surface="dark"
                className="mt-4"
              />
            )}
            <div className="mt-4">
              <PayslipLines lines={preview.result.lines} gross={preview.result.gross_piasters} deductions={preview.result.deductions_piasters} net={preview.result.net_piasters} dark />
            </div>
            {preview.result.exceptions.length > 0 && (
              <ul className="mt-3 space-y-1">
                {preview.result.exceptions.map((code) => (
                  <li key={code} className="flex items-start gap-1 text-caption text-warning-bright">
                    <TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" />
                    <span>{EXCEPTION_LABELS[code]}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {preview.error && <p className="text-caption text-warning-bright mt-2">{preview.error.message}</p>}
      </section>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <div className="flex flex-wrap gap-2">
          {payslip?.status === 'draft' && (
            <Button variant="ghost" size="sm" onClick={remove} loading={acting === 'delete'}>
              <Trash2 size={16} /> حذف المسودة
            </Button>
          )}
          {payslip?.status === 'published' && (
            <Button variant="ghost" size="sm" onClick={() => act('unpublish')} loading={acting === 'unpublish'}>
              <EyeOff size={16} /> إخفاء عن المندوب
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {!locked && (
            <Button variant={payslip && !dirty ? 'outline' : 'primary'} onClick={() => save(false)} loading={saving} disabled={payslip ? !dirty : false}>
              <Check size={16} /> {payslip ? 'حفظ التعديلات' : 'حفظ كمسودة'}
            </Button>
          )}
          {payslip?.status === 'draft' && !dirty && (
            <Button onClick={() => act('publish')} loading={acting === 'publish'} disabled={payslip.result.exceptions.includes('MISSING_TERMS')}>
              <Eye size={16} /> نشر للمندوب
            </Button>
          )}
          {payslip?.status === 'published' && !dirty && (
            <Button onClick={() => setPayDialog(true)} variant="secondary">
              <Wallet size={16} /> تسجيل الدفع
            </Button>
          )}
        </div>
      </div>

      <PayDialog
        open={payDialog}
        onClose={() => setPayDialog(false)}
        payslip={payslip}
        courier={courier}
        loading={acting === 'pay'}
        onConfirm={async (method, account, reference) => {
          const ok = await act('pay', { method, account, reference });
          if (ok) setPayDialog(false);
        }}
      />
      <ReopenDialog open={reopenDialog} onClose={() => setReopenDialog(false)} loading={acting === 'reopen'} onConfirm={async (reason) => { const ok = await act('reopen', { reason }); if (ok) setReopenDialog(false); }} />
    </div>
  );
}

function PayDialog({
  open,
  onClose,
  payslip,
  courier,
  loading,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  payslip: Payslip | null;
  courier: DashboardApplicant;
  loading: boolean;
  onConfirm: (method: PayoutMethod, account: string, reference: string) => void;
}) {
  const [method, setMethod] = useState<PayoutMethod | ''>(payslip?.payout.method ?? courier.payout_method ?? '');
  const [account, setAccount] = useState(payslip?.payout.account ?? courier.payout_account ?? '');
  const [reference, setReference] = useState('');
  const meta = method ? PAYOUT_METHOD_META[method] : null;
  const canConfirm = method && (!meta?.accountLabel || account.trim());

  return (
    <Modal open={open} onClose={onClose} title="تسجيل الدفع" description={payslip ? `صافي ${formatPiasters(payslip.result.net_piasters)} لـ ${courier.full_name}` : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>إلغاء</Button>
          <Button onClick={() => method && onConfirm(method, account, reference)} loading={loading} disabled={!canConfirm}>
            <Check size={16} /> تأكيد الدفع
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="طريقة القبض" required>
          {(a11y) => (
            <Select {...a11y} value={method} onChange={(e) => setMethod(e.target.value as PayoutMethod | '')}>
              <option value="">اختر…</option>
              {PAYOUT_METHODS.map((m) => (
                <option key={m} value={m}>{PAYOUT_METHOD_META[m].label}</option>
              ))}
            </Select>
          )}
        </Field>
        {meta?.accountLabel && (
          <Field label={meta.accountLabel} required>
            {(a11y) => <Input {...a11y} dir="ltr" value={account} onChange={(e) => setAccount(e.target.value)} className="tabular-nums" />}
          </Field>
        )}
        <Field label="مرجع التحويل" hint="رقم العملية أو أي مرجع يساعد على المراجعة">
          {(a11y) => <Input {...a11y} dir="ltr" value={reference} onChange={(e) => setReference(e.target.value)} className="tabular-nums" />}
        </Field>
        {!courier.payout_method && method && <Alert tone="info" compact>طريقة القبض ستُحفظ على هذه التقفيلة فقط. لحفظها على المندوب عدّلها من ملفه.</Alert>}
      </div>
    </Modal>
  );
}

function ReopenDialog({ open, onClose, loading, onConfirm }: { open: boolean; onClose: () => void; loading: boolean; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  return (
    <Modal open={open} onClose={onClose} title="إعادة فتح تقفيلة مدفوعة" description="ترجع «منشورة» ويمكن تعديلها. السبب يُسجَّل كملاحظة داخلية."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>إلغاء</Button>
          <Button variant="destructive" onClick={() => onConfirm(reason)} loading={loading} disabled={reason.trim().length < 3}>
            <Unlock size={16} /> إعادة فتح
          </Button>
        </>
      }
    >
      <Field label="سبب إعادة الفتح" required>
        {(a11y) => <Input {...a11y} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثل: خطأ في عدد الطلبات يوم الخميس" />}
      </Field>
    </Modal>
  );
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarClock, CalendarPlus, CircleSlash, CreditCard, Layers, SlidersHorizontal, TicketPercent } from 'lucide-react';
import type { BillingInterval, PaymentLog, Plan, Vendor, VendorSubscription } from '@/types';
import { cn, formatDate } from '@/lib/utils';
import { formatPiasters, parseEgpToPiasters, piastersToInput } from '@/lib/money';
import { PAYMENT_METHOD_LABELS } from '@/lib/constants';
import { annualSavingsPercent, currentEndOf, daysLeft, listPriceFor } from '@/lib/platform/billing';
import { PLATFORM_PAYMENT_METHODS } from '@/lib/platform/rules';
import { adminFetch } from '@/lib/platform/client';
import { Card, SectionHeading } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Input';
import { ConfirmDialog } from '@/components/ui/Modal';
import { Switch } from '@/components/ui/Switch';
import { EmptyState } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/Toast';
import { ReasonDialog } from '../ReasonDialog';
import { DaysLeft, TD, TH, THEAD_ROW, TR } from '../kit';

type Dialog = 'plan' | 'extend' | 'end' | 'period' | 'payment' | 'failure' | null;
const today = () => new Date().toISOString().slice(0, 10);

export const PAYMENT_STATUS_META: Record<PaymentLog['status'], { label: string; cls: string }> = {
  completed: { label: 'مكتمل', cls: 'bg-success-soft text-success-strong' },
  failed: { label: 'فشل', cls: 'bg-danger-soft text-danger-strong' },
  pending: { label: 'معلّق', cls: 'bg-warning-soft text-warning-strong' },
};

export function PaymentStatusPill({ status }: { status: PaymentLog['status'] }) {
  const meta = PAYMENT_STATUS_META[status];
  return <span className={cn('inline-flex h-6 items-center rounded-full px-2 text-caption', meta.cls)}>{meta.label}</span>;
}

/** Plan & billing block and billing operations for one tenant (screens.md §3b, §7). */
export function TenantBilling({
  vendor,
  subscription,
  plan,
  plans,
  couponCode,
  payments,
  overrideCount,
  canBill,
  now,
}: {
  vendor: Vendor;
  subscription: VendorSubscription | null;
  plan: Plan | null;
  plans: Plan[];
  couponCode: string | null;
  payments: PaymentLog[];
  overrideCount: number;
  canBill: boolean;
  now: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  // Change-plan dialog state.
  const [planId, setPlanId] = useState(plan?.id ?? plans[0]?.id ?? '');
  const [interval, setBillingInterval] = useState<BillingInterval>(subscription?.billing_interval ?? 'monthly');
  const [coupon, setCoupon] = useState('');
  const [preview, setPreview] = useState<{ ok: boolean; error?: string; net_piasters?: number; discount_piasters?: number } | null>(null);
  // Trial / period / payment state.
  const [days, setDays] = useState(7);
  const [convert, setConvert] = useState(true);
  const [endsOn, setEndsOn] = useState(vendor.subscription_ends_at?.slice(0, 10) ?? today());
  const [payment, setPayment] = useState({ amount: piastersToInput(subscription?.price_piasters ?? 0), method: 'vodafone_cash', paid_on: today(), reference: '', note: '', extend: true });
  const [paymentError, setPaymentError] = useState('');

  const end = currentEndOf(vendor);
  const left = daysLeft(end, now);
  const stored = vendor.subscription_status;
  const selectedPlan = plans.find((p) => p.id === planId) ?? null;

  async function call(url: string, body: unknown, success: string) {
    setBusy(true);
    const result = await adminFetch(url, { method: 'POST', body });
    setBusy(false);
    if (!result.ok) {
      if (result.error) toast.error(result.error);
      return false;
    }
    toast.success(success);
    setDialog(null);
    router.refresh();
    return true;
  }

  async function previewCoupon() {
    if (!coupon.trim() || !planId) return setPreview(null);
    const result = await adminFetch<{ ok: boolean; error?: string; net_piasters?: number; discount_piasters?: number }>('/api/admin/coupons/preview', { method: 'POST', body: { code: coupon, plan_id: planId, interval, vendor_id: vendor.id } });
    setPreview(result.ok ? result.data : { ok: false, error: result.error ?? 'تعذر التحقق' });
  }

  async function submitPayment(kind: 'payment' | 'failure') {
    const amount = parseEgpToPiasters(payment.amount);
    if (!amount) return setPaymentError('اكتب المبلغ بالجنيه');
    setPaymentError('');
    await call(`/api/admin/tenants/${vendor.id}/payments`, { kind, amount_piasters: amount, payment_method: payment.method, paid_on: payment.paid_on, reference: payment.reference, note: payment.note, extend: payment.extend }, kind === 'payment' ? 'تم تسجيل الدفعة' : 'تم تسجيل الإخفاق');
  }

  const paymentFields = (kind: 'payment' | 'failure') => (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="المبلغ (ج.م)" required>{(a) => <Input {...a} dir="ltr" inputMode="decimal" value={payment.amount} onChange={(e) => setPayment({ ...payment, amount: e.target.value })} />}</Field>
        <Field label="التاريخ" required>{(a) => <Input {...a} type="date" dir="ltr" max={today()} value={payment.paid_on} onChange={(e) => setPayment({ ...payment, paid_on: e.target.value })} />}</Field>
      </div>
      <Field label="طريقة الدفع" required>
        {(a) => (
          <Select {...a} value={payment.method} onChange={(e) => setPayment({ ...payment, method: e.target.value })}>
            {PLATFORM_PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m] ?? m}</option>)}
          </Select>
        )}
      </Field>
      {kind === 'payment' && <Field label="المرجع">{(a) => <Input {...a} dir="ltr" value={payment.reference} onChange={(e) => setPayment({ ...payment, reference: e.target.value })} placeholder="رقم العملية أو التحويل" />}</Field>}
      <Field label={kind === 'failure' ? 'سبب الإخفاق' : 'ملاحظة'} required={kind === 'failure'}>
        {(a) => <Textarea {...a} value={payment.note} onChange={(e) => setPayment({ ...payment, note: e.target.value })} className="min-h-[64px]" />}
      </Field>
      {kind === 'payment' && (
        <Switch checked={payment.extend} onCheckedChange={(v) => setPayment({ ...payment, extend: v })} label={`يمدد الاشتراك فترة واحدة (${subscription?.billing_interval === 'annual' ? 'سنة' : 'شهر'})`} />
      )}
      {paymentError && <p className="text-caption text-danger-strong">{paymentError}</p>}
    </div>
  );

  return (
    <Card id="billing" className="overflow-hidden scroll-mt-24">
      <div className="p-6 pb-4 flex flex-wrap items-start justify-between gap-3">
        <SectionHeading title="الباقة والفوترة" description="الاشتراك الحالي والعمليات اليدوية. لا توجد بوابة دفع مربوطة في هذه النسخة." className="mb-0" />
        <Button asChild size="sm" variant="outline">
          <Link href={`/admin/tenants/${vendor.id}/entitlements`}>
            <SlidersHorizontal size={14} /> المزايا والحدود {overrideCount > 0 && <span className="tabular-nums">({overrideCount} تجاوز)</span>}
          </Link>
        </Button>
      </div>

      <dl className="px-6 grid grid-cols-2 lg:grid-cols-4 gap-4 pb-5">
        <div><dt className="text-caption text-muted-foreground">الباقة</dt><dd className="text-body font-bold">{plan?.name ?? '—'} <span className="text-caption font-normal text-muted-foreground">{subscription ? (subscription.billing_interval === 'monthly' ? 'شهري' : 'سنوي') : ''}</span></dd></div>
        <div>
          <dt className="text-caption text-muted-foreground">السعر لكل فترة</dt>
          <dd className="text-body font-bold tabular-nums">{subscription ? formatPiasters(subscription.price_piasters) : '—'}</dd>
          {subscription && subscription.discount_piasters > 0 && (
            <dd className="text-caption text-muted-foreground"><s className="tabular-nums">{formatPiasters(subscription.list_price_piasters)}</s> · <TicketPercent size={12} className="inline" /> {couponCode ?? 'خصم'}</dd>
          )}
        </div>
        <div><dt className="text-caption text-muted-foreground">{stored === 'trial' ? 'نهاية التجربة' : 'التجديد / الانتهاء'}</dt><dd className="text-body font-bold tabular-nums">{end ? formatDate(end) : '—'}</dd><dd className="text-caption"><DaysLeft days={left} /></dd></div>
        <div><dt className="text-caption text-muted-foreground">آخر دفعة</dt><dd className="text-body font-bold tabular-nums">{payments.find((p) => p.status === 'completed') ? formatPiasters(payments.find((p) => p.status === 'completed')!.amount_piasters) : '—'}</dd></div>
      </dl>

      {canBill && (
        <div className="px-6 pb-5 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setDialog('plan')}><Layers size={14} /> تغيير الباقة</Button>
          {(stored === 'trial' || stored === 'expired') && <Button size="sm" variant="outline" onClick={() => setDialog('extend')}><CalendarPlus size={14} /> تمديد التجربة</Button>}
          {stored === 'trial' && <Button size="sm" variant="outline" onClick={() => setDialog('end')}><CircleSlash size={14} /> إنهاء التجربة</Button>}
          {(stored === 'active' || stored === 'expired') && <Button size="sm" variant="outline" onClick={() => setDialog('period')}><CalendarClock size={14} /> تعديل فترة الاشتراك</Button>}
          <Button size="sm" variant="secondary" onClick={() => setDialog('payment')}><CreditCard size={14} /> تسجيل دفعة</Button>
          <Button size="sm" variant="ghost" onClick={() => setDialog('failure')}>تسجيل إخفاق دفع</Button>
        </div>
      )}

      <div className="border-t">
        <p className="px-6 pt-4 pb-2 text-small font-semibold">سجل المدفوعات</p>
        {payments.length === 0 ? (
          <EmptyState compact className="m-4" title="لا توجد مدفوعات مسجّلة" />
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full text-small min-w-[640px]">
              <thead><tr className={THEAD_ROW}><th className={TH}>التاريخ</th><th className={TH}>المبلغ</th><th className={TH}>الطريقة</th><th className={TH}>الحالة</th><th className={TH}>الفترة</th><th className={TH}>مرجع / ملاحظة</th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className={TR}>
                    <td className={cn(TD, 'tabular-nums')}>{formatDate(p.paid_at)}</td>
                    <td className={cn(TD, 'tabular-nums font-semibold')}>{formatPiasters(p.amount_piasters)}</td>
                    <td className={TD}>{PAYMENT_METHOD_LABELS[p.payment_method] ?? p.payment_method}</td>
                    <td className={TD}><PaymentStatusPill status={p.status} /></td>
                    <td className={cn(TD, 'text-caption tabular-nums')}>{p.period_end ? `حتى ${formatDate(p.period_end)}` : '—'}</td>
                    <td className={cn(TD, 'text-caption text-muted-foreground')}>{[p.reference, p.note].filter(Boolean).join(' · ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ReasonDialog
        open={dialog === 'plan'}
        onClose={() => setDialog(null)}
        loading={busy}
        title={`تغيير باقة ${vendor.company_name}`}
        description="السعر يُثبَّت على الاشتراك من الآن. لا يتغير تاريخ التجربة أو التجديد."
        confirmLabel="تغيير الباقة"
        onConfirm={(reason) => call(`/api/admin/tenants/${vendor.id}/subscription`, { action: 'change_plan', plan_id: planId, interval, coupon_code: coupon.trim() || null, reason }, 'تم تغيير الباقة')}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {plans.filter((p) => !p.is_archived || p.id === plan?.id).map((p) => (
              <button key={p.id} type="button" onClick={() => { setPlanId(p.id); setPreview(null); }} aria-pressed={planId === p.id}
                className={cn('rounded-md border p-3 text-start transition-colors', planId === p.id ? 'border-primary bg-primary-soft' : 'hover:bg-accent')}>
                <p className="font-bold">{p.name}</p>
                <p className="text-caption text-muted-foreground tabular-nums">{formatPiasters(p.monthly_price_piasters)} شهريًا · {formatPiasters(p.annual_price_piasters)} سنويًا</p>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            {(['monthly', 'annual'] as const).map((i) => (
              <Button key={i} type="button" size="sm" variant={interval === i ? 'primary' : 'outline'} onClick={() => { setBillingInterval(i); setPreview(null); }}>
                {i === 'monthly' ? 'شهري' : `سنوي${selectedPlan && annualSavingsPercent(selectedPlan) > 0 ? ` (وفّر ${annualSavingsPercent(selectedPlan)}%)` : ''}`}
              </Button>
            ))}
          </div>
          {selectedPlan && <p className="text-small">السعر: <b className="tabular-nums">{formatPiasters(listPriceFor(selectedPlan, interval))}</b></p>}
          <div className="flex gap-2 items-end">
            <Field label="كوبون (اختياري)" className="flex-1">{(a) => <Input {...a} dir="ltr" value={coupon} onChange={(e) => { setCoupon(e.target.value.toUpperCase()); setPreview(null); }} />}</Field>
            <Button type="button" size="sm" variant="outline" onClick={previewCoupon}>تحقق</Button>
          </div>
          {preview && (preview.ok ? <p className="text-small text-success-strong">خصم {formatPiasters(preview.discount_piasters ?? 0)} · الصافي {formatPiasters(preview.net_piasters ?? 0)}</p> : <p className="text-small text-danger-strong">{preview.error}</p>)}
        </div>
      </ReasonDialog>

      <ReasonDialog open={dialog === 'extend'} onClose={() => setDialog(null)} loading={busy} title="تمديد الفترة التجريبية" confirmLabel="تمديد" onConfirm={(reason) => call(`/api/admin/tenants/${vendor.id}/subscription`, { action: 'extend_trial', days, reason }, `تم تمديد التجربة ${days} يومًا`)}>
        <Field label="عدد الأيام">{(a) => <Input {...a} type="number" lang="en" min={1} max={90} dir="ltr" value={days} onChange={(e) => setDays(Number(e.target.value))} />}</Field>
      </ReasonDialog>

      <ReasonDialog open={dialog === 'end'} onClose={() => setDialog(null)} loading={busy} title="إنهاء الفترة التجريبية" tone={convert ? 'primary' : 'destructive'} confirmLabel="إنهاء التجربة" onConfirm={(reason) => call(`/api/admin/tenants/${vendor.id}/subscription`, { action: 'end_trial', convert, reason }, 'تم إنهاء التجربة')}>
        <Switch checked={convert} onCheckedChange={setConvert} label={convert ? 'تحويل لاشتراك مدفوع يبدأ اليوم' : 'إنهاء بدون تحويل (يصبح منتهيًا)'} />
      </ReasonDialog>

      <ReasonDialog open={dialog === 'period'} onClose={() => setDialog(null)} loading={busy} title="تعديل نهاية فترة الاشتراك" description="تمديد أو تقصير. لا يغيّر الحالة؛ تاريخ في الماضي يجعلها «منتهية غير محدَّثة»." confirmLabel="حفظ التاريخ" onConfirm={(reason) => call(`/api/admin/tenants/${vendor.id}/subscription`, { action: 'adjust_period', ends_on: endsOn, reason }, 'تم تعديل الفترة')}>
        <Field label="ينتهي في">{(a) => <Input {...a} type="date" dir="ltr" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />}</Field>
      </ReasonDialog>

      <ConfirmDialog open={dialog === 'payment'} onClose={() => setDialog(null)} loading={busy} tone="primary" title="تسجيل دفعة مستلمة" confirmLabel="تسجيل الدفعة" onConfirm={() => submitPayment('payment')}>
        {paymentFields('payment')}
      </ConfirmDialog>
      <ConfirmDialog open={dialog === 'failure'} onClose={() => setDialog(null)} loading={busy} tone="primary" title="تسجيل إخفاق دفع" confirmLabel="تسجيل الإخفاق" onConfirm={() => submitPayment('failure')}>
        {paymentFields('failure')}
      </ConfirmDialog>
    </Card>
  );
}

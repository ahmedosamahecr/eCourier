'use client';

import { Fragment, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, Copy, Plus, PowerOff } from 'lucide-react';
import type { Coupon, CouponRedemption } from '@/types';
import { cn, formatDate } from '@/lib/utils';
import { formatPiasters, parseEgpToPiasters } from '@/lib/money';
import { COUPON_STATE_LABELS, couponState } from '@/lib/platform/coupons';
import { adminFetch } from '@/lib/platform/client';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Input';
import { Alert } from '@/components/ui/Alert';
import { Sheet } from '@/components/ui/Sheet';
import { Switch } from '@/components/ui/Switch';
import { ConfirmDialog } from '@/components/ui/Modal';
import { EmptyState, ProgressBar } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/Toast';
import { TD, TH, THEAD_ROW, TR } from './kit';

const STATE_TONE: Record<string, string> = {
  active: 'bg-success-soft text-success-strong',
  inactive: 'bg-muted text-muted-foreground',
  not_started: 'bg-info-soft text-info-strong',
  ended: 'bg-danger-soft text-danger-strong',
  exhausted: 'bg-warning-soft text-warning-strong',
};

/** Coupons (screens.md §8): codes, discounts, plans, validity, live usage with the tenants who used each. */
export function CouponsManager({
  coupons,
  redemptions,
  plans,
  companyNames,
  canEdit,
  now,
}: {
  coupons: Coupon[];
  redemptions: CouponRedemption[];
  plans: { id: string; name: string }[];
  companyNames: Record<string, string>;
  canEdit: boolean;
  now: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [deactivating, setDeactivating] = useState<Coupon | null>(null);
  const [busy, setBusy] = useState(false);
  const planName = (id: string) => plans.find((p) => p.id === id)?.name ?? id;

  async function deactivate() {
    if (!deactivating) return;
    setBusy(true);
    const result = await adminFetch(`/api/admin/coupons/${deactivating.id}`, { method: 'PATCH', body: { is_active: false } });
    setBusy(false);
    setDeactivating(null);
    if (!result.ok) return result.error && toast.error(result.error);
    toast.success('تم إيقاف الكوبون');
    router.refresh();
  }

  return (
    <Card className="overflow-hidden">
      {canEdit && (
        <div className="p-4 flex justify-end border-b">
          <Button onClick={() => setCreating(true)}>
            <Plus size={16} /> كوبون جديد
          </Button>
        </div>
      )}
      {coupons.length === 0 ? (
        <EmptyState pattern="parcel" compact className="m-6" title="لا توجد كوبونات" />
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full text-small min-w-[920px]">
            <thead>
              <tr className={THEAD_ROW}>
                <th className={TH}>الكود</th>
                <th className={TH}>الخصم</th>
                <th className={TH}>الباقات</th>
                <th className={TH}>الفترة</th>
                <th className={TH}>الصلاحية</th>
                <th className={TH}>الاستخدام</th>
                <th className={TH}>الحالة</th>
                {canEdit && <th className={TH}><span className="sr-only">إجراءات</span></th>}
              </tr>
            </thead>
            <tbody>
              {coupons.map((c) => {
                const used = redemptions.filter((r) => r.coupon_id === c.id);
                const state = couponState(c, used.length, now);
                const expanded = open === c.id;
                return (
                  <Fragment key={c.id}>
                    <tr className={TR}>
                      <td className={TD}>
                        <span className="inline-flex items-center gap-1">
                          <code dir="ltr" className="font-mono font-bold">{c.code}</code>
                          <button type="button" aria-label={`نسخ ${c.code}`} className="size-7 inline-flex items-center justify-center rounded-xs text-muted-foreground hover:bg-accent" onClick={() => navigator.clipboard.writeText(c.code).then(() => toast.success('تم النسخ'))}>
                            <Copy size={12} />
                          </button>
                        </span>
                        {c.description && <p className="text-caption text-muted-foreground">{c.description}</p>}
                      </td>
                      <td className={cn(TD, 'font-semibold tabular-nums')}>{c.discount.type === 'percent' ? `${c.discount.percent}%` : formatPiasters(c.discount.amount_piasters)}</td>
                      <td className={TD}>{c.plan_ids ? c.plan_ids.map(planName).join('، ') : 'كل الباقات'}</td>
                      <td className={TD}>{c.interval === 'annual' ? 'السنوي فقط' : c.interval === 'monthly' ? 'الشهري فقط' : 'أي فترة'}</td>
                      <td className={cn(TD, 'text-caption tabular-nums')}>
                        {formatDate(c.starts_at)} إلى {c.ends_at ? formatDate(new Date(Date.parse(c.ends_at) - 1).toISOString()) : 'بلا نهاية'}
                      </td>
                      <td className={TD}>
                        <button type="button" onClick={() => setOpen(expanded ? null : c.id)} aria-expanded={expanded} className="inline-flex items-center gap-1 tabular-nums hover:underline">
                          {used.length} / {c.max_redemptions ?? '∞'} <ChevronDown size={12} className={cn('transition-transform', expanded && 'rotate-180')} />
                        </button>
                        {c.max_redemptions && <ProgressBar value={Math.min(100, (used.length * 100) / c.max_redemptions)} className="mt-1 w-24" />}
                        {c.once_per_tenant && <span className="block text-caption text-muted-foreground">مرة لكل شركة</span>}
                      </td>
                      <td className={TD}><span className={cn('inline-flex h-6 items-center rounded-full px-2 text-caption', STATE_TONE[state])}>{COUPON_STATE_LABELS[state]}</span></td>
                      {canEdit && (
                        <td className={TD}>
                          {c.is_active && (
                            <Button size="sm" variant="ghost" title="إيقاف" aria-label={`إيقاف ${c.code}`} onClick={() => setDeactivating(c)}>
                              <PowerOff size={16} />
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                    {expanded && (
                      <tr className="bg-subtle">
                        <td colSpan={canEdit ? 8 : 7} className="px-6 py-3">
                          {used.length === 0 ? (
                            <p className="text-caption text-muted-foreground">لم يُستخدم بعد.</p>
                          ) : (
                            <ul className="space-y-1 text-caption">
                              {used.map((r) => (
                                <li key={r.id} className="flex flex-wrap gap-x-3">
                                  <a href={`/admin/tenants/${r.vendor_id}`} className="font-semibold text-primary-strong hover:underline">{companyNames[r.vendor_id] ?? r.vendor_id}</a>
                                  <span>{planName(r.plan_id)} · {r.billing_interval === 'annual' ? 'سنوي' : 'شهري'}</span>
                                  <span className="tabular-nums">خصم {formatPiasters(r.discount_piasters)}</span>
                                  <span className="text-muted-foreground tabular-nums">{formatDate(r.redeemed_at)}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {creating && <CouponForm plans={plans} onClose={() => setCreating(false)} />}
      <ConfirmDialog open={deactivating !== null} onClose={() => setDeactivating(null)} onConfirm={deactivate} loading={busy} title={`إيقاف الكوبون ${deactivating?.code ?? ''}؟`} description="لن يُقبل في أي اشتراك جديد. الشركات التي استخدمته تحتفظ بخصمها." confirmLabel="إيقاف" />
    </Card>
  );
}

function CouponForm({ plans, onClose }: { plans: { id: string; name: string }[]; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({ code: '', description: '', type: 'percent' as 'percent' | 'fixed', value: '', allPlans: true, planIds: [] as string[], interval: '' as '' | 'monthly' | 'annual', starts_on: today, ends_on: '', max: '', once: true });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function save() {
    let discount: Record<string, unknown>;
    if (form.type === 'percent') discount = { discount_type: 'percent', percent: Number(form.value) };
    else {
      const amount = parseEgpToPiasters(form.value);
      if (!amount) return setErrors({ amount_piasters: 'اكتب مبلغ الخصم بالجنيه' });
      discount = { discount_type: 'fixed', amount_piasters: amount };
    }
    setSaving(true);
    const result = await adminFetch('/api/admin/coupons', {
      method: 'POST',
      body: {
        code: form.code, description: form.description, ...discount, plan_ids: form.allPlans ? null : form.planIds, interval: form.interval || null,
        starts_on: form.starts_on, ends_on: form.ends_on || null, max_redemptions: form.max ? Number(form.max) : null, once_per_tenant: form.once,
      },
    });
    setSaving(false);
    if (!result.ok) return result.error && setErrors(result.field ? { [result.field]: result.error } : { form: result.error });
    toast.success('تم إنشاء الكوبون');
    onClose();
    router.refresh();
  }

  return (
    <Sheet open onClose={onClose} title="كوبون جديد" description="الخصم يسري طوال اشتراك الشركة على الباقة والفترة اللتين استخدمته عليهما."
      footer={<div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose} disabled={saving}>إلغاء</Button><Button onClick={save} loading={saving}>إنشاء</Button></div>}>
      <div className="space-y-4">
        <Field label="الكود" required error={errors.code} hint="حروف لاتينية وأرقام وشرطة، مثل WELCOME20">{(a) => <Input {...a} dir="ltr" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />}</Field>
        <Field label="الوصف" error={errors.description}>{(a) => <Textarea {...a} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="min-h-[56px]" />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="نوع الخصم">{(a) => <Select {...a} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as 'percent' | 'fixed' })}><option value="percent">نسبة مئوية</option><option value="fixed">مبلغ ثابت</option></Select>}</Field>
          <Field label={form.type === 'percent' ? 'النسبة %' : 'المبلغ (ج.م)'} required error={errors.percent ?? errors.amount_piasters ?? errors.discount_type}>{(a) => <Input {...a} dir="ltr" inputMode="decimal" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />}</Field>
        </div>
        <section>
          <Switch checked={form.allPlans} onCheckedChange={(v) => setForm({ ...form, allPlans: v })} label="كل الباقات" />
          {!form.allPlans && (
            <div className="mt-2 flex flex-wrap gap-2">
              {plans.map((p) => (
                <label key={p.id} className="inline-flex items-center gap-1 text-small">
                  <input type="checkbox" className="accent-primary" checked={form.planIds.includes(p.id)} onChange={(e) => setForm({ ...form, planIds: e.target.checked ? [...form.planIds, p.id] : form.planIds.filter((id) => id !== p.id) })} /> {p.name}
                </label>
              ))}
            </div>
          )}
          {errors.plan_ids && <p className="mt-1 text-caption text-danger-strong">{errors.plan_ids}</p>}
        </section>
        <Field label="فترة الدفع" hint="«السنوي فقط» لحملات خصم الاشتراك السنوي">{(a) => <Select {...a} value={form.interval} onChange={(e) => setForm({ ...form, interval: e.target.value as '' | 'monthly' | 'annual' })}><option value="">أي فترة</option><option value="annual">السنوي فقط</option><option value="monthly">الشهري فقط</option></Select>}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="يبدأ في" required error={errors.starts_on}>{(a) => <Input {...a} type="date" dir="ltr" value={form.starts_on} onChange={(e) => setForm({ ...form, starts_on: e.target.value })} />}</Field>
          <Field label="ينتهي في" error={errors.ends_on} hint="فارغ = بلا نهاية">{(a) => <Input {...a} type="date" dir="ltr" value={form.ends_on} onChange={(e) => setForm({ ...form, ends_on: e.target.value })} />}</Field>
        </div>
        <Field label="حد الاستخدام الكلي" error={errors.max_redemptions} hint="فارغ = بلا حد">{(a) => <Input {...a} type="number" lang="en" min={1} dir="ltr" value={form.max} onChange={(e) => setForm({ ...form, max: e.target.value })} />}</Field>
        <Switch checked={form.once} onCheckedChange={(v) => setForm({ ...form, once: v })} label="مرة واحدة لكل شركة" />
        {errors.form && <Alert tone="danger" compact role="alert">{errors.form}</Alert>}
      </div>
    </Sheet>
  );
}

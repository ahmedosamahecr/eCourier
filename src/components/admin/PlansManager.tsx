'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { EntitlementValues, Plan } from '@/types';
import { cn } from '@/lib/utils';
import { formatPiasters, parseEgpToPiasters, piastersToInput } from '@/lib/money';
import { annualSavingsPercent } from '@/lib/platform/billing';
import { ENTITLEMENTS, ENTITLEMENT_GROUP_LABELS } from '@/lib/platform/entitlements';
import { adminFetch } from '@/lib/platform/client';
import { REASON_MIN } from '@/lib/platform/rules';
import { Card, SectionHeading } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Input';
import { Alert } from '@/components/ui/Alert';
import { Sheet } from '@/components/ui/Sheet';
import { Switch } from '@/components/ui/Switch';
import { useToast } from '@/components/ui/Toast';
import { ReasonDialog } from './ReasonDialog';
import { TD, TH, THEAD_ROW, TR } from './kit';

export type PlanWithUsage = Plan & { tenant_count: number };

function cell(kind: 'feature' | 'limit', value: unknown) {
  if (kind === 'feature') return value === false ? <X size={16} className="mx-auto text-danger-strong" aria-label="لا" /> : <Check size={16} className="mx-auto text-success-strong" aria-label="نعم" />;
  return <span className="tabular-nums">{value === null || value === undefined ? '∞' : String(value)}</span>;
}

/** Plans (screens.md §5): rows with prices, the one-screen entitlement matrix, editor, archive and delete. */
export function PlansManager({ plans, canEdit }: { plans: PlanWithUsage[]; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<PlanWithUsage | 'new' | null>(null);
  const [pending, setPending] = useState<{ kind: 'archive' | 'unarchive' | 'delete'; plan: PlanWithUsage } | null>(null);
  const [busy, setBusy] = useState(false);
  const visible = plans.filter((p) => showArchived || !p.is_archived);

  async function confirm(reason: string) {
    if (!pending) return;
    setBusy(true);
    const result =
      pending.kind === 'delete'
        ? await adminFetch(`/api/admin/plans/${pending.plan.id}`, { method: 'DELETE', body: { reason } })
        : await adminFetch(`/api/admin/plans/${pending.plan.id}`, { method: 'PATCH', body: { is_archived: pending.kind === 'archive', reason } });
    setBusy(false);
    setPending(null);
    if (!result.ok) return result.error && toast.error(result.error);
    toast.success(pending.kind === 'delete' ? 'تم حذف الباقة' : pending.kind === 'archive' ? 'تمت الأرشفة' : 'تم إلغاء الأرشفة');
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <div className="p-4 flex flex-wrap items-center gap-3 border-b">
          <Switch checked={showArchived} onCheckedChange={setShowArchived} label="عرض المؤرشفة" />
          {canEdit && (
            <Button className="ms-auto" onClick={() => setEditing('new')}>
              <Plus size={16} /> باقة جديدة
            </Button>
          )}
        </div>
        <div className="relative overflow-x-auto">
          <table className="w-full text-small min-w-[820px]">
            <thead>
              <tr className={THEAD_ROW}>
                <th className={TH}>الباقة</th>
                <th className={TH}>شهري</th>
                <th className={TH}>سنوي</th>
                <th className={TH}>التجربة</th>
                <th className={TH}>الشركات</th>
                <th className={TH}>الحالة</th>
                {canEdit && <th className={TH}><span className="sr-only">إجراءات</span></th>}
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => (
                <tr key={p.id} className={cn(TR, p.is_archived && 'opacity-60')}>
                  <td className={TD}>
                    <p className="font-bold">{p.name} <bdi dir="ltr" className="text-caption font-normal text-muted-foreground">{p.code}</bdi></p>
                    <p className="text-caption text-muted-foreground">{p.description}</p>
                  </td>
                  <td className={cn(TD, 'tabular-nums')}>{formatPiasters(p.monthly_price_piasters)}</td>
                  <td className={cn(TD, 'tabular-nums')}>
                    {formatPiasters(p.annual_price_piasters)}
                    {annualSavingsPercent(p) > 0 && <span className="ms-1 inline-flex h-5 items-center rounded-full bg-success-soft px-2 text-caption text-success-strong">وفّر {annualSavingsPercent(p)}%</span>}
                  </td>
                  <td className={cn(TD, 'tabular-nums')}>{p.trial_days} يوم</td>
                  <td className={cn(TD, 'tabular-nums font-semibold')}>{p.tenant_count}</td>
                  <td className={TD}>{p.is_archived ? 'مؤرشفة' : 'متاحة'}</td>
                  {canEdit && (
                    <td className={TD}>
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" title="تعديل" aria-label={`تعديل ${p.name}`} onClick={() => setEditing(p)}><Pencil size={16} /></Button>
                        <Button size="sm" variant="ghost" title={p.is_archived ? 'إلغاء الأرشفة' : 'أرشفة'} onClick={() => setPending({ kind: p.is_archived ? 'unarchive' : 'archive', plan: p })}>
                          {p.is_archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
                        </Button>
                        {p.tenant_count === 0 && <Button size="sm" variant="ghost" title="حذف" aria-label={`حذف ${p.name}`} onClick={() => setPending({ kind: 'delete', plan: p })}><Trash2 size={16} /></Button>}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="p-6 pb-4">
          <SectionHeading title="ما تفتحه كل باقة" description="المصدر الوحيد لما تحصل عليه الشركات افتراضيًا. التجاوزات لكل شركة من ملفها." className="mb-0" />
        </div>
        <div className="relative overflow-x-auto">
          <table className="w-full text-small">
            <thead>
              <tr className={THEAD_ROW}>
                <th className={TH}>الميزة / الحد</th>
                {visible.map((p) => <th key={p.id} className={cn(TH, 'text-center')}>{p.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {ENTITLEMENTS.map((def) => (
                <tr key={def.key} className={TR}>
                  <td className={TD}>
                    {def.label} <span className="text-caption text-muted-foreground">· {ENTITLEMENT_GROUP_LABELS[def.group]}</span>
                  </td>
                  {visible.map((p) => <td key={p.id} className={cn(TD, 'text-center')}>{cell(def.kind, def.key in p.entitlements ? p.entitlements[def.key] : def.default)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {editing && <PlanEditor plan={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ReasonDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        onConfirm={confirm}
        loading={busy}
        tone={pending?.kind === 'delete' ? 'destructive' : 'primary'}
        title={!pending ? '' : pending.kind === 'delete' ? `حذف باقة ${pending.plan.name} نهائيًا؟` : pending.kind === 'archive' ? `أرشفة باقة ${pending.plan.name}؟` : `إلغاء أرشفة ${pending.plan.name}؟`}
        description={pending?.kind === 'archive' ? `تختفي من معالج إنشاء الشركات، وتبقى ${pending.plan.tenant_count} شركة عليها كما هي.` : pending?.kind === 'delete' ? 'مسموح فقط لباقة لم تستخدمها أي شركة أو دفعة أو كوبون.' : 'تعود متاحة في معالج إنشاء الشركات.'}
        confirmLabel={pending?.kind === 'delete' ? 'حذف' : 'تأكيد'}
      />
    </div>
  );
}

function PlanEditor({ plan, onClose }: { plan: PlanWithUsage | null; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState({
    code: plan?.code ?? '',
    name: plan?.name ?? '',
    description: plan?.description ?? '',
    monthly: plan ? piastersToInput(plan.monthly_price_piasters) : '',
    annual: plan ? piastersToInput(plan.annual_price_piasters) : '',
    trial_days: String(plan?.trial_days ?? 14),
    sort_order: String(plan?.sort_order ?? 0),
  });
  const [values, setValues] = useState<EntitlementValues>(() => Object.fromEntries(ENTITLEMENTS.map((d) => [d.key, plan && d.key in plan.entitlements ? plan.entitlements[d.key] : d.default])));
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const entitlementsChanged = plan !== null && JSON.stringify(values) !== JSON.stringify(Object.fromEntries(ENTITLEMENTS.map((d) => [d.key, d.key in plan.entitlements ? plan.entitlements[d.key] : d.default])));

  async function save() {
    const monthly = form.monthly.trim() === '0' ? 0 : parseEgpToPiasters(form.monthly);
    const annual = form.annual.trim() === '0' ? 0 : parseEgpToPiasters(form.annual);
    if (monthly === null) return setErrors({ monthly_price_piasters: 'اكتب السعر الشهري بالجنيه' });
    if (annual === null) return setErrors({ annual_price_piasters: 'اكتب السعر السنوي بالجنيه' });
    if (entitlementsChanged && plan && plan.tenant_count > 0 && reason.trim().length < REASON_MIN) return setErrors({ reason: `تغيير المزايا يؤثر فورًا على ${plan.tenant_count} شركة؛ اكتب السبب` });
    const body: Record<string, unknown> = {
      name: form.name, description: form.description, monthly_price_piasters: monthly, annual_price_piasters: annual,
      trial_days: Number(form.trial_days), sort_order: Number(form.sort_order), entitlements: values,
    };
    if (!plan) body.code = form.code;
    if (reason.trim()) body.reason = reason;
    setSaving(true);
    const result = await adminFetch(plan ? `/api/admin/plans/${plan.id}` : '/api/admin/plans', { method: plan ? 'PATCH' : 'POST', body });
    setSaving(false);
    if (!result.ok) return result.error && setErrors(result.field ? { [result.field]: result.error } : { form: result.error });
    toast.success(plan ? 'تم حفظ الباقة' : 'تم إنشاء الباقة');
    onClose();
    router.refresh();
  }

  const input = (key: keyof typeof form, label: string, errorKey: string = key, extra: { dir?: 'ltr'; hint?: string; type?: string } = {}) => (
    <Field label={label} hint={extra.hint} error={errors[errorKey]}>
      {/* lang="en" keeps Western digits in number inputs on the Arabic page. */}
      {(a) => <Input {...a} dir={extra.dir} type={extra.type} lang={extra.type === 'number' ? 'en' : undefined} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />}
    </Field>
  );

  return (
    <Sheet
      open
      onClose={onClose}
      title={plan ? `تعديل باقة ${plan.name}` : 'باقة جديدة'}
      description="الأسعار بالجنيه المصري. السعر الجديد يسري على الاشتراكات الجديدة فقط."
      footer={<div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose} disabled={saving}>إلغاء</Button><Button onClick={save} loading={saving}>حفظ</Button></div>}
    >
      <div className="space-y-4">
        {!plan && input('code', 'الكود', 'code', { dir: 'ltr', hint: 'لا يتغير بعد الإنشاء، مثل growth' })}
        {input('name', 'الاسم')}
        <Field label="الوصف" error={errors.description}>{(a) => <Textarea {...a} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="min-h-[64px]" />}</Field>
        <div className="grid grid-cols-2 gap-3">
          {input('monthly', 'السعر الشهري (ج.م)', 'monthly_price_piasters', { dir: 'ltr' })}
          {input('annual', 'السعر السنوي (ج.م)', 'annual_price_piasters', { dir: 'ltr' })}
          {input('trial_days', 'أيام التجربة', 'trial_days', { dir: 'ltr', type: 'number' })}
          {input('sort_order', 'الترتيب', 'sort_order', { dir: 'ltr', type: 'number' })}
        </div>
        <section>
          <p className="text-small font-semibold mb-2">المزايا والحدود</p>
          <ul className="divide-y rounded-md border">
            {ENTITLEMENTS.map((def) => (
              <li key={def.key} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-small">{def.label}</span>
                {def.kind === 'feature' ? (
                  <Switch checked={values[def.key] !== false} onCheckedChange={(v) => setValues({ ...values, [def.key]: v })} label={values[def.key] !== false ? 'مفعّل' : 'معطّل'} />
                ) : (
                  <div className="flex items-center gap-2">
                    <Input aria-label={def.label} type="number" lang="en" min={0} dir="ltr" className="w-24 h-9" disabled={values[def.key] === null} value={values[def.key] === null ? '' : String(values[def.key] ?? '')} onChange={(e) => setValues({ ...values, [def.key]: e.target.value === '' ? 0 : Math.max(0, Math.trunc(Number(e.target.value))) })} />
                    <label className="inline-flex items-center gap-1 text-caption">
                      <input type="checkbox" className="accent-primary" checked={values[def.key] === null} onChange={(e) => setValues({ ...values, [def.key]: e.target.checked ? null : 10 })} /> بلا حد
                    </label>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {errors.entitlements && <p className="mt-1 text-caption text-danger-strong">{errors.entitlements}</p>}
        </section>
        {plan && (
          <Field label="سبب التعديل" required={entitlementsChanged && plan.tenant_count > 0} error={errors.reason} hint={entitlementsChanged && plan.tenant_count > 0 ? `سيتغير ما تملكه ${plan.tenant_count} شركة فورًا` : 'اختياري لتعديل الأسعار والوصف'}>
            {(a) => <Textarea {...a} value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-[64px]" />}
          </Field>
        )}
        {errors.form && <Alert tone="danger" compact role="alert">{errors.form}</Alert>}
      </div>
    </Sheet>
  );
}

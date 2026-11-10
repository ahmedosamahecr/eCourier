'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { EntitlementValue } from '@/types';
import { cn, formatDate } from '@/lib/utils';
import { ENTITLEMENTS, ENTITLEMENT_GROUP_LABELS, type EntitlementKey, type ResolvedEntitlement } from '@/lib/platform/entitlements';
import { adminFetch } from '@/lib/platform/client';
import { Card } from '@/components/ui/Card';
import { Field, Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { ReasonDialog } from './ReasonDialog';
import { TD, TH, THEAD_ROW, TR } from './kit';

type Choice = 'inherit' | 'on' | 'off' | 'custom' | 'unlimited';

export function describeEntitlement(kind: 'feature' | 'limit', value: EntitlementValue | undefined): string {
  if (value === undefined) return '—';
  if (kind === 'feature') return value ? 'مفعّل' : 'غير مفعّل';
  return value === null ? 'بلا حد' : String(value);
}

/**
 * Per-tenant overrides (screens.md §6): every catalogue row with three states, and always the
 * resolved value and why (plan default or manual override), computed by resolveEntitlements.
 */
export function EntitlementsEditor({ vendorId, resolved, canEdit }: { vendorId: string; resolved: ResolvedEntitlement[]; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState<{ row: ResolvedEntitlement; choice: Choice } | null>(null);
  const [custom, setCustom] = useState('');
  const [expires, setExpires] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function open(row: ResolvedEntitlement, choice: Choice) {
    setPending({ row, choice });
    setCustom(row.kind === 'limit' && typeof row.value === 'number' ? String(row.value) : '');
    setExpires(row.override?.expires_at ? row.override.expires_at.slice(0, 10) : '');
    setError('');
  }

  async function apply(reason: string) {
    if (!pending) return;
    const { row, choice } = pending;
    let value: EntitlementValue = null;
    if (choice === 'on') value = true;
    else if (choice === 'off') value = false;
    else if (choice === 'custom') {
      const n = Number(custom);
      if (!Number.isInteger(n) || n < 0) return setError('اكتب رقمًا صحيحًا من 0');
      value = n;
    }
    setBusy(true);
    const result =
      choice === 'inherit'
        ? await adminFetch(`/api/admin/tenants/${vendorId}/entitlements/${row.key}`, { method: 'DELETE', body: { reason } })
        : await adminFetch(`/api/admin/tenants/${vendorId}/entitlements/${row.key}`, { method: 'PUT', body: { value, reason, expires_on: expires || null } });
    setBusy(false);
    if (!result.ok) return result.error && setError(result.error);
    setPending(null);
    toast.success('تم حفظ التجاوز');
    router.refresh();
  }

  const groups = [...new Set(ENTITLEMENTS.map((d) => d.group))];
  const byKey = new Map(resolved.map((r) => [r.key, r]));

  return (
    <Card className="overflow-hidden">
      <div className="relative overflow-x-auto">
        <table className="w-full text-small min-w-[820px]">
          <thead>
            <tr className={THEAD_ROW}>
              <th className={TH}>الميزة / الحد</th>
              <th className={TH}>قيمة الباقة</th>
              <th className={TH}>الحالة</th>
              <th className={TH}>القيمة الفعلية</th>
              <th className={TH}>السبب</th>
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group}>
              <tr className="bg-muted/40">
                <td colSpan={5} className="px-4 py-2 text-caption font-bold">{ENTITLEMENT_GROUP_LABELS[group]}</td>
              </tr>
              {ENTITLEMENTS.filter((d) => d.group === group).map((def) => {
                const row = byKey.get(def.key as EntitlementKey) as ResolvedEntitlement;
                const overridden = row.source === 'override';
                const state: Choice = !overridden ? 'inherit' : def.kind === 'feature' ? (row.value ? 'on' : 'off') : row.value === null ? 'unlimited' : 'custom';
                const choices: { value: Choice; label: string }[] =
                  def.kind === 'feature'
                    ? [{ value: 'inherit', label: 'من الباقة' }, { value: 'on', label: 'مفعّل' }, { value: 'off', label: 'معطّل' }]
                    : [{ value: 'inherit', label: 'من الباقة' }, { value: 'custom', label: 'رقم مخصص' }, { value: 'unlimited', label: 'بلا حد' }];
                const tone = !overridden ? '' : def.kind === 'feature' ? (row.value ? 'bg-success-soft/50' : 'bg-danger-soft/50') : 'bg-info-soft/50';
                return (
                  <tr key={def.key} className={cn(TR, tone)}>
                    <td className={TD}>
                      <p className="font-semibold">{def.label}</p>
                      <p className="text-caption text-muted-foreground">{def.description}</p>
                    </td>
                    <td className={cn(TD, 'text-muted-foreground')}>
                      {/* `null` is a real plan value (unlimited), so test for undefined rather than using ??. */}
                      {describeEntitlement(def.kind, row.plan_value !== undefined ? row.plan_value : def.default)}
                      {row.plan_value === undefined && <span className="block text-caption">افتراضي</span>}
                    </td>
                    <td className={TD}>
                      <div role="radiogroup" aria-label={def.label} className="inline-flex rounded-sm border border-control overflow-hidden">
                        {choices.map((c) => {
                          const active = state === c.value;
                          const color = active && c.value === 'on' ? 'bg-success-soft text-success-strong' : active && c.value === 'off' ? 'bg-danger-soft text-danger-strong' : active && c.value !== 'inherit' ? 'bg-info-soft text-info-strong' : active ? 'bg-muted font-semibold' : 'hover:bg-accent';
                          return (
                            <button
                              key={c.value}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              disabled={!canEdit}
                              onClick={() => (active && c.value === 'inherit' ? undefined : open(row, c.value))}
                              className={cn('h-8 px-3 text-caption border-e last:border-e-0 disabled:cursor-not-allowed', color)}
                            >
                              {c.label}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className={cn(TD, 'font-bold')}>{describeEntitlement(def.kind, row.value)}</td>
                    <td className={cn(TD, 'text-caption text-muted-foreground')}>
                      {overridden ? (
                        <>
                          تجاوز يدوي: {row.override?.reason}
                          {row.override?.expires_at && <span className="block">حتى {formatDate(row.override.expires_at)}</span>}
                        </>
                      ) : row.source === 'plan' ? (
                        'من الباقة'
                      ) : (
                        'افتراضي (الباقة لا تحدده)'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
      <ReasonDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        onConfirm={apply}
        loading={busy}
        tone={pending?.choice === 'off' ? 'destructive' : 'primary'}
        title={pending ? `${pending.row && ENTITLEMENTS.find((d) => d.key === pending.row.key)?.label}: ${pending.choice === 'inherit' ? 'العودة لقيمة الباقة' : 'تجاوز يدوي'}` : ''}
        description="يُسجَّل في سجل الشركة. القيمة الفعلية هي ما ستلتزم به لوحة الشركة عند ربط الاستحقاقات."
        confirmLabel="حفظ"
      >
        <div className="space-y-3">
          {pending?.choice === 'custom' && <Field label="الحد الجديد">{(a) => <Input {...a} type="number" lang="en" min={0} dir="ltr" value={custom} onChange={(e) => setCustom(e.target.value)} />}</Field>}
          {pending && pending.choice !== 'inherit' && (
            <Field label="ينتهي التجاوز في (اختياري)" hint="بعده تعود القيمة للباقة تلقائيًا">
              {(a) => <Input {...a} type="date" dir="ltr" value={expires} onChange={(e) => setExpires(e.target.value)} />}
            </Field>
          )}
          {error && <p className="text-caption text-danger-strong">{error}</p>}
        </div>
      </ReasonDialog>
    </Card>
  );
}

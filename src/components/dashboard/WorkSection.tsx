'use client';

import { useMemo, useState } from 'react';
import { Check, Store, Wallet } from 'lucide-react';
import type { Branch, DashboardApplicant, PayoutMethod, Project, ServiceZone } from '@/types';
import { PAYOUT_METHODS, PAYOUT_METHOD_META, readPayoutInput } from '@/lib/payroll/rules';
import { describeTerms, effectiveTermsOf } from '@/lib/payroll/format';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Input';
import { Alert } from '@/components/ui/Alert';
import { useToast } from '@/components/ui/Toast';

const jsonHeaders = { 'Content-Type': 'application/json' };

/**
 * The "work" part of a courier's file: zone, project + branch (with the branch's pay terms), and
 * payout details. Saves through PATCH /api/applicants/[id]/work, which notes every change.
 */
export function WorkSection({
  applicant,
  zones,
  projects,
  branches,
  onUpdated,
}: {
  applicant: DashboardApplicant;
  zones: ServiceZone[];
  projects: Project[];
  branches: Branch[];
  onUpdated: (applicant: DashboardApplicant) => void;
}) {
  const toast = useToast();
  const [zoneId, setZoneId] = useState(applicant.zone_id ?? '');
  const [branchId, setBranchId] = useState(applicant.branch_id ?? '');
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod | ''>(applicant.payout_method ?? '');
  const [payoutAccount, setPayoutAccount] = useState(applicant.payout_account ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const activeProjects = projects.filter((p) => p.is_active);
  const branchOptions = useMemo(
    () =>
      branches
        .filter((b) => b.is_active && activeProjects.some((p) => p.id === b.project_id))
        .map((b) => ({ branch: b, project: activeProjects.find((p) => p.id === b.project_id)! })),
    [branches, activeProjects]
  );
  // A branch serving the courier's zone is suggested first.
  const suggested = branchOptions.find((o) => o.branch.zone_id === zoneId && o.branch.id !== branchId);
  const chosen = branchOptions.find((o) => o.branch.id === branchId) ?? null;
  const terms = chosen ? effectiveTermsOf(chosen.branch, chosen.project) : null;
  const methodMeta = payoutMethod ? PAYOUT_METHOD_META[payoutMethod] : null;

  const dirty =
    zoneId !== (applicant.zone_id ?? '') ||
    branchId !== (applicant.branch_id ?? '') ||
    payoutMethod !== (applicant.payout_method ?? '') ||
    (methodMeta?.accountLabel ? payoutAccount !== (applicant.payout_account ?? '') : false);

  async function save() {
    const payout = readPayoutInput({ payout_method: payoutMethod || null, payout_account: payoutAccount });
    if (!payout.ok) {
      setErrors({ [payout.error.field]: payout.error.message });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const res = await fetch(`/api/applicants/${applicant.id}/work`, {
        method: 'PATCH',
        headers: jsonHeaders,
        body: JSON.stringify({ zone_id: zoneId || null, branch_id: branchId || null, payout_method: payoutMethod || null, payout_account: payoutAccount }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
        if (data.field) setErrors({ [data.field]: data.error ?? 'قيمة غير صالحة' });
        else toast.error(data.error ?? 'تعذر الحفظ');
        return;
      }
      const updated: DashboardApplicant = await res.json();
      onUpdated(updated);
      toast.success('تم حفظ بيانات العمل', 'التغييرات مسجّلة كملاحظات داخلية في ملف المندوب.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="منطقة العمل" error={errors.zone_id}>
          {(a11y) => (
            <Select {...a11y} value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
              <option value="">بدون منطقة</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.zone_name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="المشروع والفرع" error={errors.branch_id} hint={activeProjects.length === 0 ? 'أضف مشروعًا وفرعًا من الإعدادات أولًا' : undefined}>
          {(a11y) => (
            <Select {...a11y} value={branchId} onChange={(e) => setBranchId(e.target.value)} disabled={branchOptions.length === 0}>
              <option value="">غير معيّن</option>
              {activeProjects.map((project) => (
                <optgroup key={project.id} label={project.name}>
                  {branchOptions
                    .filter((o) => o.project.id === project.id)
                    .map((o) => (
                      <option key={o.branch.id} value={o.branch.id}>
                        {o.branch.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </Select>
          )}
        </Field>
      </div>

      {suggested && (
        <Alert
          tone="info"
          compact
          icon={<Store size={16} />}
          action={
            <Button size="sm" variant="outline" onClick={() => setBranchId(suggested.branch.id)}>
              تعيين على {suggested.project.name} · {suggested.branch.name}
            </Button>
          }
        >
          فرع {suggested.branch.name} يخدم منطقة المندوب.
        </Alert>
      )}

      {chosen && terms && (
        <div className="rounded-sm border bg-subtle px-4 py-3 text-caption font-normal text-muted-foreground">
          <span className="font-semibold text-foreground">
            {chosen.project.name} · {chosen.branch.name}
          </span>
          <span className="mx-1">·</span>
          {describeTerms(terms)}
          {chosen.branch.terms_override ? ' (شروط خاصة بالفرع)' : ''}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="طريقة القبض" error={errors.payout_method}>
          {(a11y) => (
            <Select
              {...a11y}
              value={payoutMethod}
              onChange={(e) => {
                setPayoutMethod(e.target.value as PayoutMethod | '');
                setErrors({});
              }}
            >
              <option value="">غير محددة</option>
              {PAYOUT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {PAYOUT_METHOD_META[method].label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {methodMeta?.accountLabel && (
          <Field label={methodMeta.accountLabel} required hint={methodMeta.accountHint ?? undefined} error={errors.payout_account}>
            {(a11y) => <Input {...a11y} dir="ltr" value={payoutAccount} onChange={(e) => setPayoutAccount(e.target.value)} className="tabular-nums" />}
          </Field>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-caption font-normal text-muted-foreground inline-flex items-center gap-1">
          <Wallet size={14} /> المندوب يمكنه تغيير طريقة القبض من بورتاله.
        </p>
        <Button size="sm" onClick={save} loading={saving} disabled={!dirty}>
          <Check size={16} /> حفظ
        </Button>
      </div>
    </div>
  );
}

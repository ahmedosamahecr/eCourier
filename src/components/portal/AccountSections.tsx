'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import type { DocumentTypeCode, DocumentView, PayoutMethod, PortalApplicant, VehicleType } from '@/types';
import { PAYOUT_METHODS, PAYOUT_METHOD_META } from '@/lib/payroll/rules';
import { portalPaths } from '@/lib/portal/paths';
import { postFormWithProgress } from '@/lib/uploads/client';
import { UPLOAD_ERROR_MESSAGES } from '@/lib/uploads/limits';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Input';
import { Alert } from '@/components/ui/Alert';
import { useToast } from '@/components/ui/Toast';
import { DocumentList, type UploadDocumentFn } from '@/components/documents/DocumentList';

const jsonHeaders = { 'Content-Type': 'application/json' };

/** How the courier wants to receive the weekly payout. */
export function PayoutMethodForm({ slug, applicant }: { slug: string; applicant: PortalApplicant }) {
  const router = useRouter();
  const toast = useToast();
  const [method, setMethod] = useState<PayoutMethod | ''>(applicant.payout_method ?? '');
  const [account, setAccount] = useState(applicant.payout_account ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const meta = method ? PAYOUT_METHOD_META[method] : null;
  const dirty = method !== (applicant.payout_method ?? '') || (meta?.accountLabel ? account.trim() !== (applicant.payout_account ?? '') : false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!method) {
      setErrors({ payout_method: 'اختر طريقة القبض' });
      return;
    }
    if (meta?.accountLabel && !account.trim()) {
      setErrors({ payout_account: `اكتب ${meta.accountLabel}` });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const res = await fetch('/api/portal/payout-method', { method: 'PATCH', headers: jsonHeaders, body: JSON.stringify({ payout_method: method, payout_account: meta?.accountLabel ? account.trim() : null }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; field?: string; code?: string };
      if (res.status === 401 && data.code === 'session') {
        router.replace(`${portalPaths.login(slug)}?reason=expired`);
        return;
      }
      if (!res.ok) {
        if (data.field) setErrors({ [data.field]: data.error ?? 'قيمة غير صالحة' });
        else toast.error(data.error ?? 'تعذر الحفظ');
        return;
      }
      toast.success('تم حفظ طريقة القبض');
      router.refresh();
    } catch {
      toast.error('تعذر الاتصال بالخادم');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4" noValidate>
      <Field label="طريقة القبض" required error={errors.payout_method}>
        {(a11y) => (
          <Select
            {...a11y}
            value={method}
            onChange={(e) => {
              const next = e.target.value as PayoutMethod | '';
              setMethod(next);
              if (next !== method) setAccount(next === applicant.payout_method ? applicant.payout_account ?? '' : '');
            }}
          >
            <option value="">اختر…</option>
            {PAYOUT_METHODS.map((value) => (
              <option key={value} value={value}>
                {PAYOUT_METHOD_META[value].label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {meta?.accountLabel && (
        <Field label={meta.accountLabel} required hint={meta.accountHint ?? undefined} error={errors.payout_account}>
          {(a11y) => <Input {...a11y} dir="ltr" value={account} onChange={(e) => setAccount(e.target.value)} inputMode={method === 'vodafone_cash' ? 'tel' : 'text'} autoComplete="off" />}
        </Field>
      )}
      {method === 'cash' && (
        <Alert tone="neutral" compact>
          تستلم مرتبك نقدًا من مشرفك بعد نشر التقفيلة.
        </Alert>
      )}
      <Button type="submit" disabled={!dirty} loading={saving} className="w-full sm:w-auto">
        حفظ
      </Button>
    </form>
  );
}

/** The courier's documents, with upload through the portal session (cookie) instead of a tracking token. */
export function PortalDocuments({ slug, vehicle, documents, canUpload }: { slug: string; vehicle: VehicleType; documents: DocumentView[]; canUpload: boolean }) {
  const router = useRouter();
  const [views, setViews] = useState<Partial<Record<DocumentTypeCode, DocumentView>>>(() => Object.fromEntries(documents.map((d) => [d.type, d])));
  const upload: UploadDocumentFn = async (type, file, date, onProgress) => {
    const body = new FormData();
    body.append('type', type);
    body.append('date', date);
    body.append('file', file, file.name);
    const response = await postFormWithProgress<{ document?: DocumentView; error?: string }>('/api/track/documents', body, onProgress);
    if (response.ok && response.data?.document) {
      const view = response.data.document;
      setViews((prev) => ({ ...prev, [type]: view }));
      return { ok: true, view };
    }
    if (response.status === 401) {
      router.replace(`${portalPaths.login(slug)}?reason=expired`);
      return { ok: false, error: 'انتهت جلستك. سجّل الدخول مرة أخرى.' };
    }
    return { ok: false, error: response.data?.error ?? UPLOAD_ERROR_MESSAGES.failed };
  };
  return <DocumentList vehicle={vehicle} documents={views} audience="applicant" canUpload={canUpload} onUpload={upload} />;
}

export function LogoutButton({ slug }: { slug: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  async function logout() {
    setLoading(true);
    try {
      await fetch('/api/portal/logout', { method: 'POST' });
    } finally {
      router.replace(`${portalPaths.login(slug)}?reason=logged-out`);
      router.refresh();
    }
  }
  return (
    <Button variant="outline" className="w-full" onClick={logout} loading={loading}>
      <LogOut size={16} /> تسجيل الخروج
    </Button>
  );
}

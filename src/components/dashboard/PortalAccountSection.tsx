'use client';

import { useState } from 'react';
import { Copy, ExternalLink, KeyRound, MessageCircle, RefreshCw, Smartphone, UserPlus } from 'lucide-react';
import type { DashboardApplicant } from '@/types';
import { timeAgo } from '@/lib/utils';
import { whatsappLink } from '@/lib/egypt/mobile';
import { suggestUsername, usernameError } from '@/lib/security/password-rules';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { Alert } from '@/components/ui/Alert';
import { TrustBadge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';

/**
 * Creates the courier's portal login from their file, or resets the password. The one-time
 * password is shown once with copy and WhatsApp buttons, then gone.
 */
export function PortalAccountSection({
  applicant,
  portalUrl,
  onUpdated,
}: {
  applicant: DashboardApplicant;
  /** Absolute path of the portal login, e.g. /v/fast-delivery/portal/login */
  portalUrl: string;
  onUpdated: (applicant: DashboardApplicant) => void;
}) {
  const toast = useToast();
  const [username, setUsername] = useState(applicant.portal_username ?? suggestUsername(applicant.application_code));
  const [editing, setEditing] = useState(!applicant.portal_username);
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [issued, setIssued] = useState<{ username: string; password: string; reset: boolean } | null>(null);

  const hasAccount = Boolean(applicant.portal_username);
  const fullPortalUrl = typeof window !== 'undefined' ? `${window.location.origin}${portalUrl}` : portalUrl;

  async function submit() {
    const problem = usernameError(username);
    if (problem) return setError(problem);
    setError(undefined);
    setSaving(true);
    try {
      const res = await fetch(`/api/applicants/${applicant.id}/portal-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      });
      const data = (await res.json().catch(() => ({}))) as { applicant?: DashboardApplicant; password?: string; reset?: boolean; error?: string; field?: string };
      if (!res.ok || !data.applicant || !data.password) {
        if (data.field) setError(data.error);
        else toast.error(data.error ?? 'تعذر إنشاء الحساب');
        return;
      }
      onUpdated(data.applicant);
      setIssued({ username: data.applicant.portal_username ?? username, password: data.password, reset: Boolean(data.reset) });
      setEditing(false);
      toast.success(data.reset ? 'تمت إعادة تعيين كلمة المرور' : 'تم إنشاء حساب البورتال', 'انسخ كلمة المرور الآن، لن تظهر مرة أخرى.');
    } finally {
      setSaving(false);
    }
  }

  const credentialsText = issued
    ? `بيانات الدخول لبورتال المندوب:\nالرابط: ${fullPortalUrl}\nاسم المستخدم: ${issued.username}\nكلمة المرور: ${issued.password}\nستُطلب منك كلمة مرور جديدة عند أول دخول.`
    : '';

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`تم نسخ ${what}`);
    } catch {
      toast.error('تعذر النسخ');
    }
  }

  return (
    <div className="space-y-3">
      {hasAccount && !editing && (
        <div className="flex flex-wrap items-center gap-2 rounded-sm border bg-subtle px-4 py-3">
          <Smartphone size={16} className="text-teal-strong" />
          <span className="text-small">
            اسم المستخدم: <bdi className="font-bold tabular-nums">{applicant.portal_username}</bdi>
          </span>
          {applicant.portal_must_change_password ? (
            <TrustBadge tone="neutral">لم يدخل بعد</TrustBadge>
          ) : (
            <TrustBadge>فعّال{applicant.portal_last_login_at ? ` · آخر دخول ${timeAgo(applicant.portal_last_login_at)}` : ''}</TrustBadge>
          )}
          <span className="ms-auto flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
              <RefreshCw size={16} /> إعادة تعيين كلمة المرور
            </Button>
          </span>
        </div>
      )}

      {hasAccount && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-caption text-muted-foreground">
            رابط البورتال: <bdi className="tabular-nums">{portalUrl}</bdi>
          </span>
          <span className="ms-auto flex gap-1">
            <Button size="sm" variant="ghost" asChild>
              <a href={portalUrl} target="_blank" rel="noreferrer">
                <ExternalLink size={16} /> فتح
              </a>
            </Button>
            <Button size="sm" variant="ghost" onClick={() => copy(`${window.location.origin}${portalUrl}`, 'رابط البورتال')}>
              <Copy size={16} /> نسخ الرابط
            </Button>
          </span>
        </div>
      )}

      {editing && (
        <div className="rounded-md border p-4 space-y-3">
          <Field label="اسم المستخدم" required error={error} hint="حروف لاتينية وأرقام ونقطة وشرطة سفلية، من 4 إلى 24 حرفًا">
            {(a11y) => <Input {...a11y} dir="ltr" value={username} onChange={(e) => setUsername(e.target.value)} className="tabular-nums" autoComplete="off" />}
          </Field>
          <div className="flex justify-end gap-2">
            {hasAccount && (
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)} disabled={saving}>
                إلغاء
              </Button>
            )}
            <Button size="sm" onClick={submit} loading={saving}>
              {hasAccount ? (
                <>
                  <KeyRound size={16} /> إنشاء كلمة مرور جديدة
                </>
              ) : (
                <>
                  <UserPlus size={16} /> إنشاء الحساب
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {issued && (
        <Alert tone="teal" title={issued.reset ? 'كلمة مرور جديدة، تظهر مرة واحدة' : 'تم إنشاء الحساب، البيانات تظهر مرة واحدة'}>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-small">
            <dt className="text-teal-strong/80">اسم المستخدم</dt>
            <dd>
              <bdi className="font-bold tabular-nums">{issued.username}</bdi>
            </dd>
            <dt className="text-teal-strong/80">كلمة المرور</dt>
            <dd>
              <bdi className="font-bold tabular-nums tracking-wider">{issued.password}</bdi>
            </dd>
          </dl>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => copy(credentialsText, 'بيانات الدخول')}>
              <Copy size={16} /> نسخ البيانات
            </Button>
            <Button size="sm" variant="outline" asChild>
              <a href={`${whatsappLink(applicant.phone)}?text=${encodeURIComponent(credentialsText)}`} target="_blank" rel="noreferrer">
                <MessageCircle size={16} /> إرسال على واتساب
              </a>
            </Button>
          </div>
        </Alert>
      )}

      {!hasAccount && !issued && (
        <p className="text-caption font-normal text-muted-foreground">
          بالحساب يدخل المندوب بورتاله من موبايله ليرى تقفيلاته الأسبوعية ومستنداته ويشترك في الخدمات. رابط البورتال: <bdi className="tabular-nums">{portalUrl}</bdi>
        </p>
      )}
    </div>
  );
}

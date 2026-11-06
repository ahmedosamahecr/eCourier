'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { PORTAL_PASSWORD_MIN_LENGTH, portalPasswordError } from '@/lib/security/password-rules';
import { portalPaths } from '@/lib/portal/paths';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';

/**
 * Change the portal password. On first login (`firstTime`) the current password is the one-time
 * password the team handed over, and finishing takes the courier to the home tab.
 */
export function ChangePasswordForm({ slug, firstTime, onDone }: { slug: string; firstTime: boolean; onDone?: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!current) local.current_password = firstTime ? 'اكتب كلمة المرور التي استلمتها' : 'اكتب كلمة المرور الحالية';
    const problem = portalPasswordError(next);
    if (problem) local.new_password = problem;
    else if (next !== confirm) local.confirm = 'كلمتا المرور غير متطابقتين';
    setErrors(local);
    setFormError('');
    if (Object.keys(local).length) return;

    setLoading(true);
    try {
      const res = await fetch('/api/portal/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current_password: current, new_password: next }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; field?: string; code?: string };
      if (!res.ok) {
        if (data.code === 'session') {
          router.replace(`${portalPaths.login(slug)}?reason=expired`);
          return;
        }
        if (data.field) setErrors({ [data.field]: data.error ?? 'قيمة غير صالحة' });
        else setFormError(data.error ?? 'تعذر تغيير كلمة المرور');
        return;
      }
      toast.success('تم تغيير كلمة المرور');
      setCurrent('');
      setNext('');
      setConfirm('');
      if (onDone) onDone();
      if (firstTime) {
        router.replace(portalPaths.home(slug));
        router.refresh();
      }
    } catch {
      setFormError('تعذر الاتصال بالخادم. حاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }

  const passwordInput = (a11y: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }, value: string, set: (v: string) => void, autoComplete: string) => (
    <Input {...a11y} dir="ltr" type={show ? 'text' : 'password'} value={value} onChange={(e) => set(e.target.value)} autoComplete={autoComplete} />
  );

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label={firstTime ? 'كلمة المرور التي استلمتها' : 'كلمة المرور الحالية'} required error={errors.current_password}>
        {(a11y) => passwordInput(a11y, current, setCurrent, 'current-password')}
      </Field>
      <Field label="كلمة المرور الجديدة" required hint={`${PORTAL_PASSWORD_MIN_LENGTH} أحرف على الأقل، يفضّل مزيج من حروف وأرقام`} error={errors.new_password}>
        {(a11y) => passwordInput(a11y, next, setNext, 'new-password')}
      </Field>
      <Field label="تأكيد كلمة المرور الجديدة" required error={errors.confirm}>
        {(a11y) => passwordInput(a11y, confirm, setConfirm, 'new-password')}
      </Field>
      <button type="button" onClick={() => setShow((s) => !s)} className="inline-flex min-h-11 items-center gap-2 text-small text-muted-foreground hover:text-foreground rounded-sm">
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
        {show ? 'إخفاء كلمات المرور' : 'إظهار كلمات المرور'}
      </button>
      {formError && (
        <Alert tone="danger" compact role="alert">
          {formError}
        </Alert>
      )}
      <Button type="submit" size="lg" className="w-full" loading={loading}>
        {firstTime ? 'حفظ والدخول' : 'تغيير كلمة المرور'}
      </Button>
    </form>
  );
}

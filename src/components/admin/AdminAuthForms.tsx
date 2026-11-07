'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { ADMIN_PASSWORD_MIN_LENGTH, adminPasswordProblem } from '@/lib/platform/rules';
import { ADMIN_LOGIN_PATH } from '@/lib/platform/client';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';

const CHANGE_PASSWORD_PATH = '/admin/change-password';

type A11y = { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string };

function PasswordInput({ a11y, value, onChange, autoComplete, show, autoFocus }: { a11y: A11y; value: string; onChange: (v: string) => void; autoComplete: string; show: boolean; autoFocus?: boolean }) {
  return <Input {...a11y} dir="ltr" type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} autoFocus={autoFocus} />;
}

function ShowToggle({ show, onToggle }: { show: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} className="inline-flex min-h-11 items-center gap-2 text-small text-muted-foreground hover:text-foreground rounded-sm">
      {show ? <EyeOff size={16} /> : <Eye size={16} />}
      {show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
    </button>
  );
}

/** Email + password sign-in for platform operators. `next` is validated by the page. */
export function AdminLoginForm({ next, disabled }: { next: string; disabled?: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) return setError('اكتب البريد الإلكتروني وكلمة المرور');
    setLoading(true);
    try {
      const res = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; must_change_password?: boolean };
      if (!res.ok) return setError(data.error ?? 'تعذر الدخول');
      router.replace(data.must_change_password ? CHANGE_PASSWORD_PATH : next);
      router.refresh();
    } catch {
      setError('تعذر الاتصال بالخادم. تأكد من اتصالك وحاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="البريد الإلكتروني" required>
        {(a11y) => (
          <Input {...a11y} dir="ltr" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus disabled={disabled} />
        )}
      </Field>
      <Field label="كلمة المرور" required>
        {(a11y) => <PasswordInput a11y={a11y} value={password} onChange={setPassword} autoComplete="current-password" show={show} />}
      </Field>
      <ShowToggle show={show} onToggle={() => setShow((s) => !s)} />
      {error && (
        <Alert tone="danger" compact role="alert">
          {error}
        </Alert>
      )}
      <Button type="submit" size="lg" className="w-full" loading={loading} disabled={disabled}>
        دخول
      </Button>
    </form>
  );
}

/** The signed-in operator's own password: required after a one-time password, optional later. */
export function AdminChangePasswordForm({ firstTime }: { firstTime: boolean }) {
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
    const problem = adminPasswordProblem(next);
    if (problem) local.new_password = problem;
    else if (next !== confirm) local.confirm = 'كلمتا المرور غير متطابقتين';
    setErrors(local);
    setFormError('');
    if (Object.keys(local).length) return;

    setLoading(true);
    try {
      const res = await fetch('/api/admin/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current_password: current, new_password: next }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
      if (res.status === 401) return router.replace(ADMIN_LOGIN_PATH);
      if (!res.ok) {
        if (data.field) setErrors({ [data.field]: data.error ?? 'قيمة غير صالحة' });
        else setFormError(data.error ?? 'تعذر تغيير كلمة المرور');
        return;
      }
      toast.success('تم تغيير كلمة المرور');
      router.replace('/admin');
      router.refresh();
    } catch {
      setFormError('تعذر الاتصال بالخادم. حاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label={firstTime ? 'كلمة المرور التي استلمتها' : 'كلمة المرور الحالية'} required error={errors.current_password}>
        {(a11y) => <PasswordInput a11y={a11y} value={current} onChange={setCurrent} autoComplete="current-password" show={show} autoFocus />}
      </Field>
      <Field label="كلمة المرور الجديدة" required hint={`${ADMIN_PASSWORD_MIN_LENGTH} حرفًا على الأقل، حروف وأرقام`} error={errors.new_password}>
        {(a11y) => <PasswordInput a11y={a11y} value={next} onChange={setNext} autoComplete="new-password" show={show} />}
      </Field>
      <Field label="تأكيد كلمة المرور الجديدة" required error={errors.confirm}>
        {(a11y) => <PasswordInput a11y={a11y} value={confirm} onChange={setConfirm} autoComplete="new-password" show={show} />}
      </Field>
      <ShowToggle show={show} onToggle={() => setShow((s) => !s)} />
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

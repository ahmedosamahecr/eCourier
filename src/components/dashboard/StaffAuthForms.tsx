'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { PORTAL_PASSWORD_MIN_LENGTH, portalPasswordError } from '@/lib/security/password-rules';
import { STAFF_LOGIN_PATH } from '@/lib/staff/client';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { DemoAccounts, type DemoAccount } from './DemoAccounts';

const CHANGE_PASSWORD_PATH = '/dashboard/change-password';

function PasswordInput({
  a11y,
  value,
  onChange,
  autoComplete,
  show,
  onToggle,
  autoFocus,
}: {
  a11y: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string };
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  show: boolean;
  onToggle?: () => void;
  autoFocus?: boolean;
}) {
  return (
    <div className="relative">
      <Input
        {...a11y}
        dir="ltr"
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        className={onToggle ? 'pe-12' : undefined}
      />
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          aria-label={show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
          className="absolute end-1 top-1/2 -translate-y-1/2 size-9 rounded-sm flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors duration-150"
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      )}
    </div>
  );
}

/**
 * Email + password login for the hiring company's team. `next` is already validated by the page.
 * `demo` (mock data only) lists the seeded accounts under the form and fills the email on pick.
 */
export function StaffLoginForm({ next, reason, demo }: { next: string; reason?: 'expired' | 'logged-out'; demo?: { accounts: DemoAccount[]; password: string } | null }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('اكتب البريد الإلكتروني وكلمة المرور');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/staff/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; must_change_password?: boolean };
      if (!res.ok) {
        setError(data.error ?? 'تعذر الدخول');
        return;
      }
      router.replace(data.must_change_password ? CHANGE_PASSWORD_PATH : next);
      router.refresh();
    } catch {
      setError('تعذر الاتصال بالخادم. تأكد من اتصالك وحاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {reason === 'expired' && (
        <Alert tone="info" compact className="mb-4">
          انتهت جلستك. سجّل الدخول مرة أخرى.
        </Alert>
      )}
      {reason === 'logged-out' && (
        <Alert tone="success" compact className="mb-4">
          تم تسجيل الخروج.
        </Alert>
      )}
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="البريد الإلكتروني" required>
          {(a11y) => (
            <Input
              {...a11y}
              dir="ltr"
              type="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="name@company.com"
              autoFocus
            />
          )}
        </Field>
        <Field label="كلمة المرور" required>
          {(a11y) => <PasswordInput a11y={a11y} value={password} onChange={setPassword} autoComplete="current-password" show={show} onToggle={() => setShow((s) => !s)} />}
        </Field>
        {error && (
          <Alert tone="danger" compact role="alert">
            {error}
          </Alert>
        )}
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          دخول
        </Button>
      </form>
      <p className="mt-6 text-caption font-normal text-muted-foreground">نسيت كلمة المرور؟ اطلب من مالك الحساب إعادة تعيينها من إعدادات الفريق.</p>
      {demo && (
        <DemoAccounts
          accounts={demo.accounts}
          password={demo.password}
          onPick={(picked) => {
            setEmail(picked);
            setPassword(demo.password);
            setError('');
          }}
        />
      )}
    </>
  );
}

/**
 * Change the signed-in member's password. On first login (`firstTime`) the current password is the
 * one-time password the owner handed over, and finishing opens the dashboard.
 */
export function StaffChangePasswordForm({ firstTime }: { firstTime: boolean }) {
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
      const res = await fetch('/api/staff/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current_password: current, new_password: next }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
      if (res.status === 401) {
        router.replace(`${STAFF_LOGIN_PATH}?reason=expired`);
        return;
      }
      if (!res.ok) {
        if (data.field) setErrors({ [data.field]: data.error ?? 'قيمة غير صالحة' });
        else setFormError(data.error ?? 'تعذر تغيير كلمة المرور');
        return;
      }
      toast.success('تم تغيير كلمة المرور');
      setCurrent('');
      setNext('');
      setConfirm('');
      router.replace('/dashboard');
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
      <Field label="كلمة المرور الجديدة" required hint={`${PORTAL_PASSWORD_MIN_LENGTH} أحرف على الأقل، حروف وأرقام`} error={errors.new_password}>
        {(a11y) => <PasswordInput a11y={a11y} value={next} onChange={setNext} autoComplete="new-password" show={show} />}
      </Field>
      <Field label="تأكيد كلمة المرور الجديدة" required error={errors.confirm}>
        {(a11y) => <PasswordInput a11y={a11y} value={confirm} onChange={setConfirm} autoComplete="new-password" show={show} />}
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

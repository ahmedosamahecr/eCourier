'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Eye, EyeOff, KeyRound } from 'lucide-react';
import type { Vendor } from '@/types';
import { portalPaths } from '@/lib/portal/paths';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { Pattern } from '@/components/ui/Pattern';
import { TenantBrandMark } from '@/components/brand/TenantBrandMark';
import { Logo } from '@/components/brand/Logo';

/** Username + password login for activated couriers. Runs inside the vendor's theme scope. */
export function PortalLoginForm({ vendor, reason }: { vendor: Vendor; reason?: 'expired' | 'logged-out' }) {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/portal/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: vendor.slug, username, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; must_change_password?: boolean };
      if (!res.ok) {
        setError(data.error ?? 'تعذر الدخول');
        return;
      }
      router.replace(data.must_change_password ? portalPaths.changePassword(vendor.slug) : portalPaths.home(vendor.slug));
      router.refresh();
    } catch {
      setError('تعذر الاتصال بالخادم. تأكد من اتصالك وحاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="relative z-10 h-16 border-b bg-card/85 backdrop-blur">
        <div className="max-w-3xl mx-auto px-5 h-full flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-2">
            <Link href={`/v/${vendor.slug}`} className="flex items-center gap-3 min-w-0 rounded-sm">
              <TenantBrandMark vendor={vendor} size="md" />
              <span className="text-body font-bold truncate">{vendor.company_name}</span>
            </Link>
            <span className="shrink-0 border-s ps-2" aria-label="مدعوم من eCourier">
              <Logo variant="icon" size="md" decorative />
            </span>
          </div>
          <Link
            href={`/v/${vendor.slug}/track`}
            className="inline-flex min-h-11 items-center gap-2 rounded-sm text-small font-medium text-muted-foreground hover:text-foreground transition-colors duration-150"
          >
            <ArrowRight size={16} /> متابعة طلب تقديم
          </Link>
        </div>
      </header>
      <div className="relative flex-1 overflow-hidden">
        <Pattern name="dots" fade="radial" className="text-navy/[0.09]" />
        <div className="relative max-w-md w-full mx-auto px-5 py-10 lg:py-16">
          <div className="rounded-lg border bg-card shadow-lg p-6 sm:p-8">
            <div className="size-12 rounded-md flex items-center justify-center mb-6 bg-primary-soft text-primary-strong">
              <KeyRound size={22} />
            </div>
            <h1 className="text-h2 font-bold mb-2">بورتال المندوب</h1>
            <p className="text-small text-muted-foreground mb-6">
              حساباتك الأسبوعية وخدماتك في مكان واحد. اسم المستخدم وكلمة المرور تحصل عليهما من فريق {vendor.company_name}.
            </p>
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
              <Field label="اسم المستخدم" required>
                {(a11y) => (
                  <Input
                    {...a11y}
                    dir="ltr"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="amz1014"
                    autoFocus
                  />
                )}
              </Field>
              <Field label="كلمة المرور" required>
                {(a11y) => (
                  <div className="relative">
                    <Input
                      {...a11y}
                      dir="ltr"
                      type={show ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      className="pe-12"
                    />
                    <button
                      type="button"
                      onClick={() => setShow((s) => !s)}
                      aria-label={show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      className="absolute end-1 top-1/2 -translate-y-1/2 size-9 rounded-sm flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors duration-150"
                    >
                      {show ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                )}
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
            <p className="mt-6 text-caption font-normal text-muted-foreground">
              نسيت كلمة المرور؟ اطلب من مشرفك إصدار كلمة مرور جديدة من ملفك.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

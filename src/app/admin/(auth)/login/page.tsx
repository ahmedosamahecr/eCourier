import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { getAdminSession, safeAdminNextPath } from '@/lib/platform/session';
import { BOOTSTRAP_EMAIL_VAR, BOOTSTRAP_PASSWORD_VAR, bootstrapState } from '@/lib/platform/bootstrap';
import { Alert } from '@/components/ui/Alert';
import { AdminLoginForm } from '@/components/admin/AdminAuthForms';
import { Logo } from '@/components/brand/Logo';

export const metadata: Metadata = { title: 'دخول إدارة المنصة' };
export const dynamic = 'force-dynamic';

export default async function AdminLoginPage({ searchParams }: { searchParams: { next?: string } }) {
  const next = safeAdminNextPath(searchParams.next);
  const session = await getAdminSession();
  if (session) redirect(session.admin.must_change_password ? '/admin/change-password' : next);

  // Names the variables only, never their values.
  const state = await bootstrapState();
  const notConfigured = state.kind === 'missing' || state.kind === 'invalid';

  return (
    <div className="rounded-lg border bg-card shadow-lg p-6 sm:p-8">
      <div className="flex items-center justify-between gap-3 mb-8">
        <Logo variant="stacked" size="sm" />
        <span className="inline-flex items-center gap-1 h-7 px-3 rounded-full bg-navy text-on-navy text-caption">
          <ShieldCheck size={14} aria-hidden /> إدارة المنصة
        </span>
      </div>
      <h1 className="text-h2 font-bold mb-2">دخول فريق المنصة</h1>
      <p className="text-small text-muted-foreground mb-6">لفريق تشغيل eCourier فقط. فرق شركات التوصيل تدخل من لوحة الشركة.</p>
      {state.kind === 'missing' && (
        <Alert tone="warning" title="لم يُعَدّ حساب المشغّل الأول بعد" className="mb-6">
          أضف المتغيرين <bdi dir="ltr" className="font-bold">{BOOTSTRAP_EMAIL_VAR}</bdi> و<bdi dir="ltr" className="font-bold">{BOOTSTRAP_PASSWORD_VAR}</bdi> إلى ملف
          <bdi dir="ltr"> .env </bdi>
          (كلمة المرور 12 حرفًا على الأقل بحروف وأرقام)، ثم أعد تشغيل السيرفر.
        </Alert>
      )}
      {state.kind === 'invalid' && (
        <Alert tone="danger" title="إعداد حساب المشغّل الأول غير صالح" className="mb-6">
          قيمة <bdi dir="ltr" className="font-bold">{state.variable}</bdi> في ملف <bdi dir="ltr">.env</bdi> غير مقبولة. البريد يجب أن يكون صحيحًا، وكلمة المرور 12 حرفًا على الأقل بحروف وأرقام.
        </Alert>
      )}
      <AdminLoginForm next={next} disabled={notConfigured} />
    </div>
  );
}

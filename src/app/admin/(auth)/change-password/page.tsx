import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { requireAdminPage } from '@/lib/platform/session';
import { AdminChangePasswordForm } from '@/components/admin/AdminAuthForms';
import { Logo } from '@/components/brand/Logo';

export const metadata: Metadata = { title: 'تغيير كلمة المرور | إدارة المنصة' };
export const dynamic = 'force-dynamic';

export default async function AdminChangePasswordPage() {
  const session = await requireAdminPage('/admin/change-password', { allowPendingPassword: true });
  const firstTime = session.admin.must_change_password;

  return (
    <div className="rounded-lg border bg-card shadow-lg p-6 sm:p-8">
      <div className="mb-5 flex justify-center">
        <Logo variant="stacked" size="sm" />
      </div>
      <div className="size-12 rounded-md flex items-center justify-center mb-6 bg-navy text-on-navy">
        <LockKeyhole size={22} />
      </div>
      <h1 className="text-h2 font-bold mb-2">{firstTime ? 'اختر كلمة مرورك' : 'تغيير كلمة المرور'}</h1>
      <p className="text-small text-muted-foreground mb-6">
        {firstTime
          ? `مرحبًا ${session.admin.name}. كلمة المرور التي استلمتها مؤقتة؛ اختر كلمة مرور خاصة بك قبل المتابعة.`
          : 'بعد التغيير ستُسجَّل خارجًا من أي جهاز آخر، وتنتهي أي جلسة دعم مفتوحة.'}
      </p>
      <AdminChangePasswordForm firstTime={firstTime} />
      {!firstTime && (
        <Link href="/admin" className="mt-6 inline-flex min-h-11 items-center gap-2 text-small font-medium text-muted-foreground hover:text-foreground rounded-sm">
          <ArrowRight size={16} /> العودة إلى لوحة المنصة
        </Link>
      )}
    </div>
  );
}

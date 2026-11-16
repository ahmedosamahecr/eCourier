import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { requireStaffPage } from '@/lib/staff/session';
import { StaffChangePasswordForm } from '@/components/dashboard/StaffAuthForms';
import { Logo } from '@/components/brand/Logo';

export const metadata: Metadata = { title: 'تغيير كلمة المرور' };
export const dynamic = 'force-dynamic';

/** First-login password change (one-time password from the owner) and the member's own later changes. */
export default async function StaffChangePasswordPage() {
  const session = await requireStaffPage('/dashboard/change-password', { allowPendingPassword: true });
  const firstTime = session.supervisor.must_change_password;

  return (
    <div className="rounded-lg border bg-card shadow-lg p-6 sm:p-8">
      <div className="mb-5 flex justify-center">
        <Logo variant="stacked" size="sm" />
      </div>
      <div className="size-12 rounded-md flex items-center justify-center mb-6 bg-primary-soft text-primary-strong">
        <LockKeyhole size={22} />
      </div>
      <h1 className="text-h2 font-bold mb-2">{firstTime ? 'اختر كلمة مرورك' : 'تغيير كلمة المرور'}</h1>
      <p className="text-small text-muted-foreground mb-6">
        {firstTime
          ? `مرحبًا ${session.supervisor.name}. كلمة المرور التي استلمتها مؤقتة؛ اختر كلمة مرور خاصة بك قبل المتابعة.`
          : 'بعد التغيير ستُسجَّل خارجًا من أي جهاز آخر تلقائيًا.'}
      </p>
      <StaffChangePasswordForm firstTime={firstTime} />
      {!firstTime && (
        <Link href="/dashboard" className="mt-6 inline-flex min-h-11 items-center gap-2 text-small font-medium text-muted-foreground hover:text-foreground rounded-sm">
          <ArrowRight size={16} /> العودة إلى اللوحة
        </Link>
      )}
    </div>
  );
}
